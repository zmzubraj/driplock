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
    realm: "gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4",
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
  var SHAPES = ["linear", "ease-in", "ease-out", "tranches"];
  var MAX_TRANCHES = 24; // the schedule package's limit

  // "30, 25" per line: after 30 days, 25% unlocks. The days rise, the last day
  // is the duration, and the percentages add up to 100 (at most 2 decimals).
  function parseTranches(text) {
    var offsets = [], shares = [], errors = [];
    String(text || "").split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.trim();
      if (!line || line.charAt(0) === "#") return;
      var parts = line.split(/[\s,;=]+/).filter(Boolean);
      var n = i + 1;
      if (parts.length !== 2) { errors.push("Tranche line " + n + ": write the day and the percent, for example 30, 25"); return; }
      var secs = daysToSeconds(parts[0]);
      var pm = /^(\d{1,3})(?:\.(\d{1,2}))?%?$/.exec(parts[1]);
      if (!(secs >= 1)) { errors.push("Tranche line " + n + ": the day must be a positive number."); return; }
      if (!pm) { errors.push("Tranche line " + n + ": the percent must be a number with at most 2 decimals."); return; }
      var bps = Number(pm[1]) * 100 + Number((pm[2] || "").padEnd(2, "0"));
      if (!(bps >= 1)) { errors.push("Tranche line " + n + ": the percent must be above 0."); return; }
      offsets.push(secs);
      shares.push(bps);
    });
    if (errors.length === 0) {
      if (offsets.length === 0) errors.push("Add at least one tranche line: a day and a percent.");
      if (offsets.length > MAX_TRANCHES) errors.push("At most " + MAX_TRANCHES + " tranches.");
      for (var i = 1; i < offsets.length; i++) if (offsets[i] <= offsets[i - 1]) { errors.push("The tranche days must rise from line to line."); break; }
      var sum = shares.reduce(function (a, b) { return a + b; }, 0);
      if (offsets.length && sum !== 10000) errors.push("The percentages add up to " + (sum / 100) + ", not 100.");
    }
    return { offsets: offsets, shares: shares, errors: errors };
  }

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
    var sc = validateSchedule(p);
    errors = errors.concat(sc.errors);
    return {
      ok: errors.length === 0,
      errors: errors,
      value: Object.assign({ recipient: recipient, ugnot: ugnot }, sc.value),
    };
  }

  // The schedule part shared by single and batch creation.
  function validateSchedule(p) {
    var errors = [];
    var shape = p.shape === undefined || p.shape === "" ? "linear" : p.shape;
    if (SHAPES.indexOf(shape) < 0) errors.push("Choose a curve: linear, ease-in, ease-out or tranches.");
    var tr = { offsets: [], shares: [] };
    var duration = daysToSeconds(p.durationDays);
    if (shape === "tranches") {
      // The last tranche day is the duration, so the field is not used.
      tr = parseTranches(p.tranches);
      errors = errors.concat(tr.errors);
      duration = tr.offsets.length ? tr.offsets[tr.offsets.length - 1] : NaN;
    }
    var cliff = daysToSeconds(p.cliffDays);
    var cancel = daysToSeconds(p.cancelDays);
    if (!(duration >= 1 && duration <= MAX_DURATION)) {
      if (shape !== "tranches") errors.push("The duration must be between 1 second and 50 years.");
      else if (!tr.errors.length) errors.push("The last tranche day must be within 50 years.");
    }
    if (!(cliff >= 0) || (duration >= 1 && cliff > duration)) errors.push("The cliff must be between 0 and the duration.");
    if (!(cancel >= 0) || (duration >= 1 && cancel > duration)) errors.push("The cancel window must be between 0 and the duration.");
    var period = 0;
    if (shape !== "tranches") {
      period = Object.prototype.hasOwnProperty.call(STEPS, p.steps) ? STEPS[p.steps] : NaN;
      if (isNaN(period)) errors.push("Choose how the stream unlocks.");
      else if (duration >= 1 && period > duration) errors.push("A step cannot be longer than the whole duration.");
    }
    return {
      errors: errors,
      value: { cliff: cliff, duration: duration, period: period, cancel: cancel, shape: shape, offsets: tr.offsets, shares: tr.shares },
    };
  }

  var MAX_BATCH = 50; // the realm's MaxBatch

  // Reads a payroll list: one "address, amount" per line. Commas, tabs,
  // spaces or = may separate the two. Blank lines and lines starting with #
  // are skipped, and so is a header line such as "address,amount".
  function parseBatch(text) {
    var rows = [], errors = [];
    String(text || "").split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.trim();
      if (!line || line.charAt(0) === "#") return;
      var parts = line.split(/[\s,;=]+/).filter(Boolean);
      if (rows.length === 0 && errors.length === 0 && parts.length === 2 && /^address$/i.test(parts[0])) return;
      var n = i + 1;
      if (parts.length !== 2) { errors.push("Line " + n + ": write an address and an amount, for example g1..., 12.5"); return; }
      var ugnot = parseGnot(parts[1]);
      if (!ADDRESS_RE.test(parts[0])) errors.push("Line " + n + ": " + parts[0].slice(0, 12) + "... is not a valid g1... address.");
      else if (ugnot < 0) errors.push("Line " + n + ": " + parts[1].slice(0, 14) + " is not a positive amount with at most 6 decimals.");
      else rows.push({ line: n, recipient: parts[0], ugnot: ugnot });
    });
    if (rows.length === 0 && errors.length === 0) errors.push("Add at least one line: an address and an amount.");
    if (rows.length > MAX_BATCH) errors.push("A batch holds at most " + MAX_BATCH + " recipients; this one has " + rows.length + ".");
    return { rows: rows, errors: errors };
  }

  // One payment for the whole team: every recipient gets the same schedule.
  function validateBatch(p) {
    var list = parseBatch(p.list);
    var sc = validateSchedule(p);
    var errors = list.errors.concat(sc.errors);
    var total = 0;
    list.rows.forEach(function (r) { total += r.ugnot; });
    if (!Number.isSafeInteger(total)) errors.push("The total is too large.");
    return {
      ok: errors.length === 0,
      errors: errors,
      rows: list.rows,
      value: { rows: list.rows, total: total, cliff: sc.value.cliff, duration: sc.value.duration, period: sc.value.period, cancel: sc.value.cancel },
    };
  }

  function batchMessage(caller, v) {
    return callMessage(caller, "CreateCoinStreamBatch", [
      v.rows.map(function (r) { return r.recipient; }).join(","),
      v.rows.map(function (r) { return r.ugnot; }).join(","),
      v.cliff, v.duration, v.period, v.cancel,
    ], v.total);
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

  // The call that matches the chosen curve: plain, shaped or tranches.
  function createCall(v, token) {
    var head = token ? [v.recipient, token.key, token.amount] : [v.recipient];
    if (v.shape === "tranches") {
      return { fn: token ? "CreateGRC20StreamTranches" : "CreateCoinStreamTranches",
        args: head.concat([v.offsets.join(","), v.shares.join(","), v.cliff, v.cancel]) };
    }
    if (v.shape && v.shape !== "linear") {
      return { fn: token ? "CreateGRC20StreamShaped" : "CreateCoinStreamShaped",
        args: head.concat([v.shape, v.cliff, v.duration, v.period, v.cancel]) };
    }
    return { fn: token ? "CreateGRC20StreamFor" : "CreateCoinStreamFor", args: head.concat([v.cliff, v.duration, v.period, v.cancel]) };
  }

  function createMessage(caller, v) {
    var c = createCall(v, null);
    return callMessage(caller, c.fn, c.args, v.ugnot);
  }
  // A DRIP stream is two calls in one transaction: let the realm pull the
  // tokens, then open the stream. If the second fails, the first is undone.
  function createGrc20Messages(caller, v, realmAddress) {
    if (!ADDRESS_RE.test(realmAddress || "")) throw new Error("The realm address is not known yet.");
    var c = createCall(v, { key: CONFIG.drip.key, amount: v.ugnot });
    return [
      callMessage(caller, "Approve", [realmAddress, v.ugnot], 0, CONFIG.drip.realm),
      callMessage(caller, c.fn, c.args, 0),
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

  // Quiet reconnect on page load: only reads the account Adena already shares
  // with this site. It never opens a popup, and gives null when there is
  // nothing to reuse (not connected, locked, or on another network).
  async function reconnect(provider) {
    if (!provider) return null;
    try {
      var acc = unwrap(await provider.GetAccount());
      if (acc.chainId !== CONFIG.chainId || !ADDRESS_RE.test(acc.address || "")) return null;
      return { address: acc.address };
    } catch (e) { return null; }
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

  // ---- dashboard: reads that need no wallet signature ----

  // A qeval answer such as ("text" string) carries a Go-quoted string.
  function goUnquote(quoted) {
    var body = quoted.slice(1, -1);
    var simple = { a: "\u0007", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", '"': '"', "'": "'" };
    return body.replace(/\\(U[0-9a-fA-F]{8}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[abfnrtv\\"'])/g, function (_, e) {
      if (simple.hasOwnProperty(e)) return simple[e];
      return String.fromCodePoint(parseInt(e.slice(1), 16));
    });
  }

  async function qeval(expr, fetchImpl) {
    var hex = Array.from(new TextEncoder().encode(expr)).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    var res = await (fetchImpl || fetch)(CONFIG.rpc + '/abci_query?path="vm/qeval"&data=0x' + hex);
    var body = await res.json();
    var base = body && body.result && body.result.response && body.result.response.ResponseBase;
    if (!base || !base.Data) throw new Error((base && base.Log) || "The chain returned no data.");
    return typeof atob === "function" ? new TextDecoder().decode(Uint8Array.from(atob(base.Data), function (c) { return c.charCodeAt(0); }))
      : Buffer.from(base.Data, "base64").toString("utf8");
  }

  // Everything an address sends and receives, from the realm's DashboardJSON.
  async function readDashboard(addr, fetchImpl) {
    if (!ADDRESS_RE.test(addr)) throw new Error("That is not a valid address.");
    var out = await qeval(CONFIG.realm + '.DashboardJSON("' + addr + '")', fetchImpl);
    var m = /^\(("[\s\S]*")\s+string\)$/.exec(out);
    if (!m) throw new Error("Unexpected answer from the chain.");
    var doc = JSON.parse(goUnquote(m[1]));
    if (doc.error) throw new Error(doc.error);
    return doc;
  }

  // GNOT and DRIP balances in base units (strings of digits, "0" if none).
  async function readBalances(addr, fetchImpl) {
    var f = fetchImpl || fetch;
    var bank = await (await f(CONFIG.rpc + '/abci_query?path="bank/balances/' + addr + '"')).json();
    var data = bank && bank.result && bank.result.response && bank.result.response.ResponseBase && bank.result.response.ResponseBase.Data;
    var text = data ? (typeof atob === "function" ? atob(data) : Buffer.from(data, "base64").toString("utf8")) : '""';
    var gnot = /(\d+)ugnot/.exec(text);
    var drip = "0";
    try {
      var d = /^\((\d+) int64\)/.exec(await qeval(CONFIG.drip.realm + '.BalanceOf("' + addr + '")', f));
      if (d) drip = d[1];
    } catch (e) { /* the demo token may be unreachable; show 0 */ }
    return { gnot: gnot ? gnot[1] : "0", drip: drip };
  }

  // 12500000, 6 -> "12.5". String math, so no float surprises.
  function formatUnits(amount, decimals) {
    var raw = String(amount).replace(/^-/, "");
    if (!/^\d+$/.test(raw)) return "0";
    if (decimals > 0) {
      while (raw.length <= decimals) raw = "0" + raw;
      var whole = raw.slice(0, raw.length - decimals);
      var frac = raw.slice(raw.length - decimals).replace(/0+$/, "");
      raw = frac ? whole + "." + frac : whole;
    }
    return (String(amount).charAt(0) === "-" ? "-" : "") + raw.replace(/^0+(?=\d)/, "");
  }

  // Totals per asset across the streams a dashboard lists.
  function summarize(doc) {
    var by = {};
    function row(s) {
      if (!by[s.assetKey]) by[s.assetKey] = { symbol: s.symbol, decimals: s.decimals, kind: s.kind, assetKey: s.assetKey,
        incomingLocked: 0, incomingWithdrawable: 0, incomingWithdrawn: 0, outgoingLocked: 0, outgoingRefundable: 0 };
      return by[s.assetKey];
    }
    (doc.receiving || []).forEach(function (s) {
      var r = row(s);
      r.incomingWithdrawable += s.withdrawable;
      r.incomingWithdrawn += s.withdrawn;
      if (!s.canceled) r.incomingLocked += s.total - s.vested;
    });
    (doc.sending || []).forEach(function (s) {
      var r = row(s);
      if (!s.canceled) r.outgoingLocked += s.total - s.vested;
      if (s.cancelOpen) r.outgoingRefundable += s.total - s.vested;
    });
    return Object.keys(by).sort().map(function (k) { return by[k]; });
  }

  // How far a stream has vested, 0 to 100 with one decimal, integer math.
  function percent(part, total) {
    if (!(total > 0)) return "0";
    var tenths = Math.floor((part * 1000) / total);
    return (tenths / 10).toFixed(1).replace(/\.0$/, "");
  }

  return {
    CONFIG: CONFIG,
    goUnquote: goUnquote,
    readDashboard: readDashboard,
    readBalances: readBalances,
    formatUnits: formatUnits,
    summarize: summarize,
    percent: percent,
    createGrc20Messages: createGrc20Messages,
    faucetMessage: faucetMessage,
    readRealmAddress: readRealmAddress,
    parseGnot: parseGnot,
    daysToSeconds: daysToSeconds,
    parseBatch: parseBatch,
    parseTranches: parseTranches,
    validateBatch: validateBatch,
    batchMessage: batchMessage,
    MAX_BATCH: MAX_BATCH,
    validateCreate: validateCreate,
    validateId: validateId,
    createMessage: createMessage,
    withdrawMessage: withdrawMessage,
    cancelMessage: cancelMessage,
    gnokeyCommand: gnokeyCommand,
    connect: connect,
    reconnect: reconnect,
    sendTx: sendTx,
    txUrl: txUrl,
    streamUrl: streamUrl,
    addressUrl: addressUrl,
    realmUrl: realmUrl,
    readStreamCount: readStreamCount,
  };
});
