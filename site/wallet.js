// Driplock wallet helpers: input validation, Adena call messages and a few
// reads from the Onyx RPC. No DOM here, so it runs the same in the browser and
// under `node --test` (see site/test/wallet.test.js).
//
// The page never sees a key. It builds a call message and asks the user's
// Adena wallet to sign it; Adena shows the call and the user approves it.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DriplockWallet = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CONFIG = {
    chainId: "onyx-1",
    chainName: "Gno.land Onyx testnet",
    rpc: "https://rpc.onyx.testnets.gno.land:443",
    web: "https://onyx.testnets.gno.land",
    realm: "gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v3",
    // The free demo GRC20 token (6 decimals) and the key it is registered under.
    drip: {
      realm: "gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/dripdemo",
      key: "gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/dripdemo.DRIP",
    },
    gasFee: 1000000, // ugnot
    gasWanted: 50000000,
  };

  var DAY = 86400;
  var MAX_DURATION = 50 * 365 * DAY; // the schedule package's limit
  var ADDRESS_RE = /^g1[02-9ac-hj-np-z]{38}$/;
  var STEPS = { continuous: 0, monthly: 30 * DAY, quarterly: 90 * DAY };

  // "12.5" -> 12500000 base units (GNOT and DRIP both have 6 decimals), with
  // integer math only. Returns -1 if invalid.
  function parseGnot(text) {
    var m = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(String(text).trim());
    if (!m) return -1;
    var micro = Number(m[1]) * 1e6 + Number((m[2] || "").padEnd(6, "0"));
    return Number.isSafeInteger(micro) && micro > 0 ? micro : -1;
  }

  function daysToSeconds(days) {
    var d = Number(days);
    if (!isFinite(d) || d < 0) return NaN;
    return Math.round(d * DAY);
  }

  // Mirrors the realm's checks so the page can explain a problem before the
  // wallet is opened. The realm still enforces every rule on chain.
  function validateCreate(p) {
    var errors = [];
    var unit = p.unit || "GNOT";
    var recipient = String(p.recipient || "").trim();
    if (!ADDRESS_RE.test(recipient)) errors.push("The recipient must be a valid g1... address.");
    var ugnot = parseGnot(p.amount);
    if (ugnot < 0) errors.push("The amount must be a positive number of " + unit + " with at most 6 decimals.");
    var duration = daysToSeconds(p.durationDays);
    var cliff = daysToSeconds(p.cliffDays);
    var cancel = daysToSeconds(p.cancelDays);
    if (!(duration >= 1 && duration <= MAX_DURATION)) errors.push("The duration must be between 1 second and 50 years.");
    if (!(cliff >= 0) || (duration >= 1 && cliff > duration)) errors.push("The cliff must be between 0 and the duration.");
    if (!(cancel >= 0) || (duration >= 1 && cancel > duration)) errors.push("The cancel window must be between 0 and the duration.");
    var period = Object.prototype.hasOwnProperty.call(STEPS, p.steps) ? STEPS[p.steps] : NaN;
    if (isNaN(period)) errors.push("Choose how the stream unlocks.");
    else if (duration >= 1 && period > duration) errors.push("A step cannot be longer than the whole duration.");
    return {
      ok: errors.length === 0,
      errors: errors,
      value: { recipient: recipient, ugnot: ugnot, cliff: cliff, duration: duration, period: period, cancel: cancel },
    };
  }

  function validateId(text) {
    var s = String(text).trim();
    if (!/^[1-9]\d{0,8}$/.test(s)) return { ok: false, errors: ["The stream id must be a whole number, 1 or more."], value: 0 };
    return { ok: true, errors: [], value: Number(s) };
  }

  function callMessage(caller, fn, args, sendUgnot, pkgPath) {
    return {
      type: "/vm.m_call",
      value: {
        caller: caller,
        send: sendUgnot ? sendUgnot + "ugnot" : "",
        pkg_path: pkgPath || CONFIG.realm,
        func: fn,
        args: args.map(String),
      },
    };
  }

  function createMessage(caller, v) {
    return callMessage(caller, "CreateCoinStreamFor", [v.recipient, v.cliff, v.duration, v.period, v.cancel], v.ugnot);
  }
  // A DRIP stream is two calls in one transaction: let the realm pull the
  // tokens, then open the stream. If the second fails, the first is undone.
  function createGrc20Messages(caller, v, realmAddress) {
    if (!ADDRESS_RE.test(realmAddress || "")) throw new Error("The realm address is not known yet.");
    return [
      callMessage(caller, "Approve", [realmAddress, v.ugnot], 0, CONFIG.drip.realm),
      callMessage(caller, "CreateGRC20StreamFor",
        [v.recipient, CONFIG.drip.key, v.ugnot, v.cliff, v.duration, v.period, v.cancel], 0),
    ];
  }
  function faucetMessage(caller) { return callMessage(caller, "Faucet", [], 0, CONFIG.drip.realm); }
  function withdrawMessage(caller, id) { return callMessage(caller, "Withdraw", [id], 0); }
  function cancelMessage(caller, id) { return callMessage(caller, "Cancel", [id], 0); }

  // The same call as a gnokey command, for people without a wallet extension.
  function gnokeyCommand(msg) {
    if (Array.isArray(msg)) return msg.map(gnokeyCommand).join("\n\n");
    var v = msg.value;
    var parts = ["gnokey maketx call", "-pkgpath " + v.pkg_path, "-func " + v.func];
    v.args.forEach(function (a) { parts.push("-args " + a); });
    if (v.send) parts.push("-send " + v.send);
    parts.push("-gas-fee " + CONFIG.gasFee + "ugnot", "-gas-wanted " + CONFIG.gasWanted, "-broadcast",
      "-chainid " + CONFIG.chainId, "-remote " + CONFIG.rpc, "<your-key-name>");
    return parts.join(" \\\n  ");
  }

  // ---- Adena ----

  function WalletError(code, message) {
    var e = new Error(message);
    e.name = "WalletError";
    e.code = code;
    return e;
  }

  // Adena answers with { status: "success" | "failure", code, message, data }.
  function unwrap(res) {
    if (!res || res.status === "failure" || (typeof res.code === "number" && res.code !== 0)) {
      throw WalletError("wallet", (res && res.message) || "The wallet did not accept the request.");
    }
    return res.data || {};
  }

  async function connect(provider) {
    if (!provider) throw WalletError("not-installed", "Adena was not found in this browser.");
    try { unwrap(await provider.AddEstablish("Driplock")); } catch (e) { /* already connected is fine */ }
    var acc = unwrap(await provider.GetAccount());
    if (acc.chainId !== CONFIG.chainId) {
      try {
        unwrap(await provider.SwitchNetwork(CONFIG.chainId));
      } catch (e) {
        unwrap(await provider.AddNetwork({ chainId: CONFIG.chainId, chainName: CONFIG.chainName, rpcUrl: CONFIG.rpc }));
        unwrap(await provider.SwitchNetwork(CONFIG.chainId));
      }
      acc = unwrap(await provider.GetAccount());
      if (acc.chainId !== CONFIG.chainId) throw WalletError("network", "Switch Adena to the " + CONFIG.chainId + " network and try again.");
    }
    if (!ADDRESS_RE.test(acc.address || "")) throw WalletError("wallet", "Adena did not return an account address.");
    return { address: acc.address };
  }

  async function sendTx(provider, msg) {
    if (!provider) throw WalletError("not-installed", "Adena was not found in this browser.");
    var messages = Array.isArray(msg) ? msg : [msg];
    var data = unwrap(await provider.DoContract({ messages: messages, gasFee: CONFIG.gasFee, gasWanted: CONFIG.gasWanted }));
    return { hash: data.hash || "" };
  }

  // ---- chain reads and links ----

  function b64ToHex(b64) {
    var bytes;
    if (typeof atob === "function") {
      var bin = atob(b64);
      bytes = [];
      for (var i = 0; i < bin.length; i++) bytes.push(bin.charCodeAt(i));
    } else {
      bytes = Array.from(Buffer.from(b64, "base64"));
    }
    return bytes.map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  // Adena reports hashes as base64; the RPC wants 0x and hex.
  function txUrl(hash) {
    var h = String(hash || "");
    if (!h) return "";
    var hex = /^(0x)?[0-9a-fA-F]{64}$/.test(h) ? h.replace(/^0x/, "").toLowerCase() : b64ToHex(h);
    return CONFIG.rpc + "/tx?hash=0x" + hex;
  }

  function streamUrl(id) { return CONFIG.web + "/" + CONFIG.realm.replace(/^gno\.land\//, "") + ":" + id; }
  function addressUrl(addr) { return CONFIG.web + "/" + CONFIG.realm.replace(/^gno\.land\//, "") + ":addr/" + addr; }
  function realmUrl() { return CONFIG.web + "/" + CONFIG.realm.replace(/^gno\.land\//, ""); }

  // Reads how many streams exist right now, straight from the chain.
  async function readStreamCount(fetchImpl) {
    var expr = CONFIG.realm + ".StreamCount()";
    var hex = Array.from(new TextEncoder().encode(expr)).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    var res = await (fetchImpl || fetch)(CONFIG.rpc + '/abci_query?path="vm/qeval"&data=0x' + hex);
    var body = await res.json();
    var data = body && body.result && body.result.response && body.result.response.ResponseBase && body.result.response.ResponseBase.Data;
    if (!data) throw new Error("The chain returned no data.");
    var m = /^\((\d+) int\)/.exec(typeof atob === "function" ? atob(data) : Buffer.from(data, "base64").toString("utf8"));
    if (!m) throw new Error("Unexpected answer from the chain.");
    return Number(m[1]);
  }

  // Reads the realm's own address, which the DRIP approval needs. Cached.
  var realmAddress = "";
  async function readRealmAddress(fetchImpl) {
    if (realmAddress) return realmAddress;
    var expr = CONFIG.realm + ".Address()";
    var hex = Array.from(new TextEncoder().encode(expr)).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    var res = await (fetchImpl || fetch)(CONFIG.rpc + '/abci_query?path="vm/qeval"&data=0x' + hex);
    var body = await res.json();
    var data = body && body.result && body.result.response && body.result.response.ResponseBase && body.result.response.ResponseBase.Data;
    if (!data) throw new Error("The realm is not on the chain yet.");
    var m = /^\("(g1[0-9a-z]{38})"/.exec(typeof atob === "function" ? atob(data) : Buffer.from(data, "base64").toString("utf8"));
    if (!m) throw new Error("Unexpected answer from the chain.");
    realmAddress = m[1];
    return realmAddress;
  }

  return {
    CONFIG: CONFIG,
    createGrc20Messages: createGrc20Messages,
    faucetMessage: faucetMessage,
    readRealmAddress: readRealmAddress,
    parseGnot: parseGnot,
    daysToSeconds: daysToSeconds,
    validateCreate: validateCreate,
    validateId: validateId,
    createMessage: createMessage,
    withdrawMessage: withdrawMessage,
    cancelMessage: cancelMessage,
    gnokeyCommand: gnokeyCommand,
    connect: connect,
    sendTx: sendTx,
    txUrl: txUrl,
    streamUrl: streamUrl,
    addressUrl: addressUrl,
    realmUrl: realmUrl,
    readStreamCount: readStreamCount,
  };
});
