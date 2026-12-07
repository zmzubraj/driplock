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

test("links point at the v4 realm", () => {
  assert.equal(W.realmUrl(), "https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4");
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

// ---- dashboard reads ----

const goQuote = (json) => "(" + JSON.stringify(json).replace(/^"|"$/g, '"') + " string)";

test("goUnquote reads a Go-quoted string", () => {
  assert.equal(W.goUnquote('"a\\"b\\\\c\\n"'), 'a"b\\c\n');
  assert.equal(W.goUnquote('"\\u00e9\\x41\\U0001F600"'), "éA😀");
});

test("formatUnits shows base units with string math", () => {
  assert.equal(W.formatUnits("12500000", 6), "12.5");
  assert.equal(W.formatUnits(1, 6), "0.000001");
  assert.equal(W.formatUnits(0, 6), "0");
  assert.equal(W.formatUnits(1000000, 6), "1");
  assert.equal(W.formatUnits("9223372036854775807", 6), "9223372036854.775807");
  assert.equal(W.formatUnits(7, 0), "7");
  assert.equal(W.formatUnits("x", 6), "0");
});

test("percent rounds down to one decimal", () => {
  assert.equal(W.percent(147916, 200000), "73.9");
  assert.equal(W.percent(0, 100), "0");
  assert.equal(W.percent(100, 100), "100");
  assert.equal(W.percent(1, 0), "0");
});

const stream = (over) => ({ id: 1, sender: OTHER, recipient: ME, kind: "coin", asset: "ugnot", assetKey: "coin:ugnot", symbol: "GNOT", decimals: 6,
  total: 1000, vested: 400, withdrawn: 100, withdrawable: 300, refunded: 0, start: 1, cliff: 1, end: 9, period: 0, cancelUntil: 0, canceledAt: 0,
  canceled: false, cancelOpen: false, status: "streaming", ...over });

test("readDashboard parses the realm's JSON through the Go-quoted answer", async () => {
  const doc = { now: 5, count: 2, address: ME, receiving: [stream({})], sending: [], moreReceiving: false, moreSending: false };
  let seen = "";
  const fakeFetch = async (url) => {
    seen = decodeURIComponent(url);
    const data = Buffer.from(goQuote(JSON.stringify(doc))).toString("base64");
    return { json: async () => ({ result: { response: { ResponseBase: { Data: data } } } }) };
  };
  const got = await W.readDashboard(ME, fakeFetch);
  assert.equal(got.receiving[0].withdrawable, 300);
  assert.match(seen, /vm\/qeval/);
  await assert.rejects(() => W.readDashboard("nope", fakeFetch), /valid address/);
});

test("readDashboard reports the realm's error and a missing realm", async () => {
  const err = async () => ({ json: async () => ({ result: { response: { ResponseBase: { Data: Buffer.from(goQuote('{"error":"not a valid address"}')).toString("base64") } } } }) });
  await assert.rejects(() => W.readDashboard(ME, err), /not a valid address/);
  const none = async () => ({ json: async () => ({ result: { response: { ResponseBase: { Log: "package not found" } } } }) });
  await assert.rejects(() => W.readDashboard(ME, none), /package not found/);
});

test("readBalances reads GNOT from the bank and DRIP from the token", async () => {
  const fakeFetch = async (url) => {
    const u = decodeURIComponent(url);
    const data = /bank\/balances/.test(u) ? '"201459369ugnot"' : "(1200000000 int64)";
    return { json: async () => ({ result: { response: { ResponseBase: { Data: Buffer.from(data).toString("base64") } } } }) };
  };
  assert.deepEqual(await W.readBalances(ME, fakeFetch), { gnot: "201459369", drip: "1200000000" });
  const empty = async () => ({ json: async () => ({ result: { response: { ResponseBase: {} } } }) });
  assert.deepEqual(await W.readBalances(ME, empty), { gnot: "0", drip: "0" });
});

test("summarize totals each asset and ignores canceled streams for 'locked'", () => {
  const doc = {
    receiving: [stream({}), stream({ id: 2, total: 500, vested: 100, withdrawn: 0, withdrawable: 100, canceled: true, status: "canceled" })],
    sending: [stream({ id: 3, recipient: OTHER, sender: ME, cancelOpen: true, cancelUntil: 9 }),
      stream({ id: 4, assetKey: "grc20:x", symbol: "DRIP", kind: "grc20", total: 50, vested: 10, withdrawn: 0 })],
  };
  const t = W.summarize(doc);
  assert.deepEqual(t.map((x) => x.symbol), ["GNOT", "DRIP"]); // coins first, then tokens
  const gnot = t.find((x) => x.symbol === "GNOT");
  assert.equal(gnot.incomingWithdrawable, 400);
  assert.equal(gnot.incomingLocked, 600); // the canceled stream holds nothing locked
  assert.equal(gnot.incomingWithdrawn, 100);
  assert.equal(gnot.outgoingLocked, 600);
  assert.equal(gnot.outgoingRefundable, 600);
  assert.equal(t.find((x) => x.symbol === "DRIP").outgoingLocked, 40);
});

test("reconnect only reads the shared account and never prompts", async () => {
  const a = fakeAdena();
  assert.deepEqual(await W.reconnect(a), { address: ME });
  assert.deepEqual(a.calls.map((c) => c[0]), ["GetAccount"]);
  assert.equal(await W.reconnect(fakeAdena({ state: { chainId: "test12" } })), null);
  assert.equal(await W.reconnect(undefined), null);
  const broken = { GetAccount: async () => { throw new Error("locked"); } };
  assert.equal(await W.reconnect(broken), null);
});

// ---- batch payroll ----

const sched = { cliffDays: "90", durationDays: "360", steps: "monthly", cancelDays: "90" };

test("parseBatch reads address and amount lines in common layouts", () => {
  const text = [
    "address,amount", "# the core team", "", `${ME}, 40`, `${OTHER}\t30.5`, `  ${ME} = 0.000001  `, `${OTHER};2`,
  ].join("\n");
  const r = W.parseBatch(text);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.rows.map((x) => x.ugnot), [40000000, 30500000, 1, 2000000]);
  assert.deepEqual(r.rows.map((x) => x.line), [4, 5, 6, 7]);
});

test("parseBatch names the line that is wrong", () => {
  const r = W.parseBatch([`${ME}, 10`, "bob, 5", `${ME}, 0`, `${ME}`, `${ME}, 1, 2`, `${ME}, 1e3`].join("\n"));
  assert.equal(r.rows.length, 1);
  assert.equal(r.errors.length, 5);
  assert.match(r.errors[0], /^Line 2: .*valid g1/);
  assert.match(r.errors[1], /^Line 3: .*positive amount/);
  assert.match(r.errors[2], /^Line 4: write an address and an amount/);
  assert.match(r.errors[3], /^Line 5: write an address and an amount/);
  assert.match(r.errors[4], /^Line 6: .*positive amount/);
});

test("an empty list and an oversize list are rejected", () => {
  assert.match(W.parseBatch("  \n# only a note").errors[0], /at least one line/);
  const big = Array.from({ length: 51 }, () => `${ME}, 1`).join("\n");
  assert.match(W.parseBatch(big).errors.join(" "), /at most 50 recipients; this one has 51/);
  assert.equal(W.parseBatch(Array.from({ length: 50 }, () => `${ME}, 1`).join("\n")).errors.length, 0);
});

test("a team payment becomes one CreateCoinStreamBatch call with the exact sum", () => {
  const r = W.validateBatch({ list: `${ME}, 40\n${OTHER}, 30.5\n${ME}, 0.5`, ...sched });
  assert.ok(r.ok, r.errors.join("; "));
  const msg = W.batchMessage(ME, r.value);
  assert.equal(msg.value.func, "CreateCoinStreamBatch");
  assert.equal(msg.value.send, "71000000ugnot");
  assert.deepEqual(msg.value.args, [`${ME},${OTHER},${ME}`, "40000000,30500000,500000", "7776000", "31104000", "2592000", "7776000"]);
  const sum = msg.value.args[1].split(",").reduce((a, b) => a + Number(b), 0);
  assert.equal(`${sum}ugnot`, msg.value.send);
});

test("a team payment also checks the schedule", () => {
  const r = W.validateBatch({ list: `${ME}, 1`, ...sched, cancelDays: "400" });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /cancel window/);
  assert.match(W.gnokeyCommand(W.batchMessage(ME, W.validateBatch({ list: `${ME}, 1`, ...sched }).value)), /-func CreateCoinStreamBatch/);
});

test("validateCreate still reports the same errors after the schedule split", () => {
  const r = W.validateCreate({ ...base, amount: "x", durationDays: "0" });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 2);
});

// ---- curve shapes (realm v4) ----

test("a curve becomes the realm's CreateCoinStreamShaped call", () => {
  const r = W.validateCreate({ ...base, shape: "ease-in" });
  assert.ok(r.ok, r.errors.join("; "));
  const msg = W.createMessage(ME, r.value);
  assert.equal(msg.value.func, "CreateCoinStreamShaped");
  assert.deepEqual(msg.value.args, [ME, "ease-in", "0", "2592000", "0", "2592000"]);
  const out = W.validateCreate({ ...base, shape: "ease-out", steps: "monthly" });
  assert.deepEqual(W.createMessage(ME, out.value).value.args, [ME, "ease-out", "0", "2592000", "2592000", "2592000"]);
});

test("linear stays on the original call, with or without the shape field", () => {
  for (const shape of [undefined, "", "linear"]) {
    const r = W.validateCreate({ ...base, shape });
    assert.equal(W.createMessage(ME, r.value).value.func, "CreateCoinStreamFor");
  }
});

test("an unknown curve is refused", () => {
  const r = W.validateCreate({ ...base, shape: "zigzag" });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /curve/);
});

test("parseTranches reads day and percent per line", () => {
  const t = W.parseTranches("30, 25\n60 25\n# note\n90; 50%");
  assert.deepEqual(t.errors, []);
  assert.deepEqual(t.offsets, [2592000, 5184000, 7776000]);
  assert.deepEqual(t.shares, [2500, 2500, 5000]);
  assert.deepEqual(W.parseTranches("10, 33.33\n20, 66.67").shares, [3333, 6667]);
});

test("parseTranches names what is wrong", () => {
  assert.match(W.parseTranches("30").errors[0], /line 1/);
  assert.match(W.parseTranches("30, 25\n20, 75").errors.join(" "), /rise/);
  assert.match(W.parseTranches("30, 25\n60, 25").errors.join(" "), /add up to 50/);
  assert.match(W.parseTranches("30, 0").errors[0], /above 0/);
  assert.match(W.parseTranches("").errors[0], /at least one/);
  const many = Array.from({ length: 25 }, (_, i) => `${i + 1}, 4`).join("\n");
  assert.match(W.parseTranches(many).errors.join(" "), /At most 24/);
});

test("tranches become CreateCoinStreamTranches; the last day is the duration", () => {
  const r = W.validateCreate({ ...base, shape: "tranches", tranches: "30, 25\n60, 25\n90, 50", durationDays: "999", steps: "monthly", cliffDays: "30", cancelDays: "30" });
  assert.ok(r.ok, r.errors.join("; "));
  assert.equal(r.value.duration, 7776000);
  assert.equal(r.value.period, 0);
  const msg = W.createMessage(ME, r.value);
  assert.equal(msg.value.func, "CreateCoinStreamTranches");
  assert.deepEqual(msg.value.args, [ME, "2592000,5184000,7776000", "2500,2500,5000", "2592000", "2592000"]);
  const bad = W.validateCreate({ ...base, shape: "tranches", tranches: "30, 25\n60, 25", cliffDays: "0" });
  assert.equal(bad.ok, false);
});

test("a tranche cliff cannot pass the last tranche", () => {
  const r = W.validateCreate({ ...base, shape: "tranches", tranches: "30, 100", cliffDays: "31" });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /cliff/);
});

test("a DRIP stream with a curve or tranches uses the matching GRC20 call", () => {
  const realm = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
  const a = W.createGrc20Messages(ME, W.validateCreate({ ...base, shape: "ease-out", unit: "DRIP" }).value, realm);
  assert.equal(a[0].value.func, "Approve");
  assert.equal(a[1].value.func, "CreateGRC20StreamShaped");
  assert.deepEqual(a[1].value.args, [ME, W.CONFIG.drip.key, "2000000", "ease-out", "0", "2592000", "0", "2592000"]);
  const b = W.createGrc20Messages(ME, W.validateCreate({ ...base, shape: "tranches", tranches: "10, 40\n20, 60", cancelDays: "0" }).value, realm);
  assert.equal(b[1].value.func, "CreateGRC20StreamTranches");
  assert.deepEqual(b[1].value.args, [ME, W.CONFIG.drip.key, "2000000", "864000,1728000", "4000,6000", "0", "0"]);
});

test("a team payment ignores the curve fields and stays linear", () => {
  const b = W.validateBatch({ list: `${ME}, 1\n${OTHER}, 2`, cliffDays: "0", durationDays: "30", steps: "monthly", cancelDays: "0", shape: "ease-in" });
  assert.ok(b.ok, b.errors.join("; "));
  assert.equal(W.batchMessage(ME, b.value).value.func, "CreateCoinStreamBatch");
});
