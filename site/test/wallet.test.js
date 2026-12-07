// Run with: node --test site/test/
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../wallet.js");

const ME = "g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8";
const OTHER = "g1npjuw4a3ugnemqj5mkj9djxgdwuvz72g9gvmzc";

const base = { recipient: ME, amount: "2", cliffDays: "0", durationDays: "30", steps: "continuous", cancelDays: "30" };

test("parseGnot uses integer math", () => {
  assert.equal(W.parseGnot("12.5"), 12500000);
  assert.equal(W.parseGnot("0.000001"), 1);
  assert.equal(W.parseGnot("1"), 1000000);
  assert.equal(W.parseGnot("0"), -1);
  assert.equal(W.parseGnot("-1"), -1);
  assert.equal(W.parseGnot("1.0000001"), -1);
  assert.equal(W.parseGnot("1e3"), -1);
  assert.equal(W.parseGnot(""), -1);
});

test("a valid stream becomes the realm's CreateCoinStreamFor call", () => {
  const r = W.validateCreate(base);
  assert.ok(r.ok, r.errors.join("; "));
  const msg = W.createMessage(ME, r.value);
  assert.equal(msg.type, "/vm.m_call");
  assert.equal(msg.value.func, "CreateCoinStreamFor");
  assert.equal(msg.value.pkg_path, W.CONFIG.realm);
  assert.equal(msg.value.send, "2000000ugnot");
  assert.deepEqual(msg.value.args, [ME, "0", "2592000", "0", "2592000"]);
});

test("monthly steps and a cliff map to seconds", () => {
  const r = W.validateCreate({ ...base, steps: "monthly", cliffDays: "90", durationDays: "360", cancelDays: "90" });
  assert.ok(r.ok);
  assert.deepEqual(W.createMessage(ME, r.value).value.args, [ME, "7776000", "31104000", "2592000", "7776000"]);
});

test("the page rejects what the realm would reject", () => {
  const bad = (over) => W.validateCreate({ ...base, ...over });
  assert.equal(bad({ recipient: "bob" }).ok, false);
  assert.equal(bad({ recipient: "g1" + "b".repeat(38) }).ok, false); // 'b', 'i', 'o' and '1' are not bech32 characters
  assert.equal(bad({ recipient: ME.slice(0, -1) }).ok, false); // too short
  assert.equal(bad({ amount: "0" }).ok, false);
  assert.equal(bad({ durationDays: "0" }).ok, false);
  assert.equal(bad({ durationDays: String(51 * 365) }).ok, false);
  assert.equal(bad({ cliffDays: "31" }).ok, false);
  assert.equal(bad({ cancelDays: "31" }).ok, false);
  assert.equal(bad({ cancelDays: "-1" }).ok, false);
  assert.equal(bad({ steps: "daily" }).ok, false);
  assert.equal(bad({ steps: "quarterly", durationDays: "30", cancelDays: "0" }).ok, false); // step longer than the stream
  assert.equal(bad({ cancelDays: "0" }).ok, true); // 0 means never cancelable
});

test("withdraw and cancel validate the id", () => {
  assert.ok(W.validateId("3").ok);
  for (const s of ["0", "-1", "1.5", "abc", "", "1234567890"]) assert.equal(W.validateId(s).ok, false, s);
  const m = W.withdrawMessage(ME, 3);
  assert.equal(m.value.func, "Withdraw");
  assert.deepEqual(m.value.args, ["3"]);
  assert.equal(m.value.send, "");
  assert.equal(W.cancelMessage(ME, 4).value.func, "Cancel");
});

test("gnokeyCommand repeats the same call", () => {
  const cmd = W.gnokeyCommand(W.createMessage(ME, W.validateCreate(base).value));
  assert.match(cmd, /-func CreateCoinStreamFor/);
  assert.match(cmd, /-send 2000000ugnot/);
  assert.match(cmd, /-chainid onyx-1/);
  assert.equal((cmd.match(/-args /g) || []).length, 5);
  assert.doesNotMatch(W.gnokeyCommand(W.withdrawMessage(ME, 1)), /-send/);
});

test("txUrl turns Adena's base64 hash into the RPC's hex form", () => {
  const url = W.txUrl("yqe6trf0FEaK3gOgQqG8pCVqVIRyGAGqDWT4U3zSIiY=");
  assert.match(url, /^https:\/\/rpc\.onyx\.testnets\.gno\.land:443\/tx\?hash=0x[0-9a-f]{64}$/);
  assert.equal(W.txUrl("0x" + "AB".repeat(32)), W.CONFIG.rpc + "/tx?hash=0x" + "ab".repeat(32));
  assert.equal(W.txUrl(""), "");
});

// ---- a fake Adena ----

function fakeAdena(over = {}) {
  const calls = [];
  const state = { chainId: "onyx-1", ...over.state };
  const ok = (data) => ({ code: 0, status: "success", message: "", data });
  const api = {
    calls,
    AddEstablish: async (n) => { calls.push(["AddEstablish", n]); return over.establish || ok({}); },
    GetAccount: async () => { calls.push(["GetAccount"]); return ok({ address: ME, chainId: state.chainId }); },
    SwitchNetwork: async (id) => {
      calls.push(["SwitchNetwork", id]);
      if (over.switchFails && !state.added) return { code: 4000, status: "failure", message: "unknown network" };
      state.chainId = id; return ok({});
    },
    AddNetwork: async (n) => { calls.push(["AddNetwork", n.chainId]); state.added = true; return ok({}); },
    DoContract: async (req) => { calls.push(["DoContract", req]); return over.contract || ok({ hash: "yqe6trf0FEaK3gOgQqG8pCVqVIRyGAGqDWT4U3zSIiY=" }); },
  };
  return api;
}

test("connect returns the account when Adena is on Onyx", async () => {
  const a = fakeAdena();
  assert.deepEqual(await W.connect(a), { address: ME });
});

test("connect switches network, adding Onyx first if Adena does not know it", async () => {
  const a = fakeAdena({ state: { chainId: "test12" }, switchFails: true });
  assert.deepEqual(await W.connect(a), { address: ME });
  assert.deepEqual(a.calls.filter((c) => c[0] === "AddNetwork" || c[0] === "SwitchNetwork").map((c) => c[0]),
    ["SwitchNetwork", "AddNetwork", "SwitchNetwork"]);
});

test("connect tolerates an already-established site", async () => {
  const a = fakeAdena({ establish: { code: 4001, status: "failure", message: "already connected" } });
  assert.deepEqual(await W.connect(a), { address: ME });
});

test("connect explains a missing wallet", async () => {
  await assert.rejects(() => W.connect(undefined), (e) => e.code === "not-installed");
});

test("sendTx sends one message with the gas settings", async () => {
  const a = fakeAdena();
  const msg = W.withdrawMessage(ME, 3);
  const res = await W.sendTx(a, msg);
  assert.equal(res.hash, "yqe6trf0FEaK3gOgQqG8pCVqVIRyGAGqDWT4U3zSIiY=");
  const req = a.calls.find((c) => c[0] === "DoContract")[1];
  assert.deepEqual(req.messages, [msg]);
  assert.equal(req.gasFee, W.CONFIG.gasFee);
  assert.equal(req.gasWanted, W.CONFIG.gasWanted);
});

test("sendTx surfaces a rejected or failed transaction", async () => {
  const a = fakeAdena({ contract: { code: 4000, status: "failure", message: "User rejected the request" } });
  await assert.rejects(() => W.sendTx(a, W.withdrawMessage(ME, 3)), /User rejected the request/);
});

test("readStreamCount parses the chain's answer", async () => {
  const b64 = Buffer.from("(4 int)").toString("base64");
  const fakeFetch = async (url) => {
    assert.match(url, /abci_query\?path="vm\/qeval"&data=0x/);
    return { json: async () => ({ result: { response: { ResponseBase: { Data: b64 } } } }) };
  };
  assert.equal(await W.readStreamCount(fakeFetch), 4);
  await assert.rejects(() => W.readStreamCount(async () => ({ json: async () => ({ result: {} }) })));
});

test("links point at the v3 realm", () => {
  assert.equal(W.realmUrl(), "https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v3");
  assert.equal(W.streamUrl(3), W.realmUrl() + ":3");
  assert.equal(W.addressUrl(OTHER), W.realmUrl() + ":addr/" + OTHER);
});

// ---- DRIP (GRC20) streams ----

const REALM_ADDR = "g1rv9dkcs7r8x5hpq2jmv8cuq7pmyjeegn5dap27";

test("a DRIP stream is an approval and a create in one transaction", () => {
  const r = W.validateCreate({ ...base, unit: "DRIP", amount: "5" });
  assert.ok(r.ok);
  const [approve, create] = W.createGrc20Messages(ME, r.value, REALM_ADDR);
  assert.equal(approve.value.pkg_path, W.CONFIG.drip.realm);
  assert.equal(approve.value.func, "Approve");
  assert.deepEqual(approve.value.args, [REALM_ADDR, "5000000"]);
  assert.equal(create.value.pkg_path, W.CONFIG.realm);
  assert.equal(create.value.func, "CreateGRC20StreamFor");
  assert.deepEqual(create.value.args, [ME, W.CONFIG.drip.key, "5000000", "0", "2592000", "0", "2592000"]);
  assert.equal(create.value.send, "");
  assert.equal(approve.value.send, "");
});

test("a DRIP stream needs a real realm address for the approval", () => {
  const r = W.validateCreate(base);
  assert.throws(() => W.createGrc20Messages(ME, r.value, ""), /realm address/);
  assert.throws(() => W.createGrc20Messages(ME, r.value, "<driplock-realm-address>"), /realm address/);
});

test("amount errors name the asset", () => {
  assert.match(W.validateCreate({ ...base, unit: "DRIP", amount: "0" }).errors[0], /of DRIP/);
  assert.match(W.validateCreate({ ...base, amount: "0" }).errors[0], /of GNOT/);
});

test("the faucet call has no arguments and no payment", () => {
  const m = W.faucetMessage(ME);
  assert.equal(m.value.pkg_path, W.CONFIG.drip.realm);
  assert.equal(m.value.func, "Faucet");
  assert.deepEqual(m.value.args, []);
  assert.equal(m.value.send, "");
});

test("sendTx signs both messages of a DRIP stream together", async () => {
  const a = fakeAdena();
  const msgs = W.createGrc20Messages(ME, W.validateCreate(base).value, REALM_ADDR);
  await W.sendTx(a, msgs);
  assert.deepEqual(a.calls.find((c) => c[0] === "DoContract")[1].messages, msgs);
});

test("gnokeyCommand prints one command per message", () => {
  const msgs = W.createGrc20Messages(ME, W.validateCreate(base).value, REALM_ADDR);
  const cmd = W.gnokeyCommand(msgs);
  assert.equal((cmd.match(/gnokey maketx call/g) || []).length, 2);
  assert.match(cmd, /-func Approve/);
  assert.match(cmd, /-func CreateGRC20StreamFor/);
});

test("readRealmAddress reads the realm's address once", async () => {
  const b64 = Buffer.from('("' + REALM_ADDR + '" .uverse.address)').toString("base64");
  let hits = 0;
  const fakeFetch = async (url) => {
    hits++;
    assert.match(url, /abci_query/);
    return { json: async () => ({ result: { response: { ResponseBase: { Data: b64 } } } }) };
  };
  assert.equal(await W.readRealmAddress(fakeFetch), REALM_ADDR);
  assert.equal(await W.readRealmAddress(fakeFetch), REALM_ADDR);
  assert.equal(hits, 1);
});
