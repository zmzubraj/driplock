// Driplock testnet panel: connects an Adena wallet and sends calls to the
// realm. All logic lives in wallet.js; this file only reads and writes the page.
(function () {
  "use strict";
  var W = window.DriplockWallet;
  var form = document.getElementById("live");
  if (!W || !form) return;

  function $(id) { return document.getElementById(id); }
  var el = {
    state: $("wallet-state"), connect: $("wallet-connect"), help: $("wallet-help"),
    result: $("live-result"), cmd: $("live-cmd"), count: $("live-count"),
    asset: $("c-asset"), amountLabel: $("c-amount-label"), dripBox: $("c-drip"), faucet: $("f-faucet"),
    batch: $("f-batch"), bList: $("b-list"), bPreview: $("b-preview"), bFile: $("b-file"), bSample: $("b-sample"),
    create: $("f-create"), withdraw: $("f-withdraw"), cancel: $("f-cancel"),
  };
  var account = "";
  var busy = false;
  var realmAddr = "";
  var lastForm = "create";
  var HINT_MS = 20000;
  var STORE_KEY = "driplock.wallet";
  var unit = function () { return el.asset.value === "drip" ? "DRIP" : "GNOT"; };

  function provider() { return window.adena; }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // Writes a message into the result area. links: [{ href, label }].
  function say(kind, text, links) {
    clear(el.result);
    el.result.className = "live-result " + kind;
    el.result.setAttribute("role", kind === "bad" ? "alert" : "status");
    var p = document.createElement("p");
    p.textContent = text;
    el.result.appendChild(p);
    if (links && links.length) {
      var ul = document.createElement("ul");
      links.forEach(function (l) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = l.href;
        a.textContent = l.label;
        a.target = "_blank";
        a.rel = "noopener";
        li.appendChild(a);
        ul.appendChild(li);
      });
      el.result.appendChild(ul);
    }
  }

  function sayErrors(errors) {
    say("bad", errors.length === 1 ? errors[0] : "Please fix these first:");
    if (errors.length > 1) {
      var ul = document.createElement("ul");
      errors.forEach(function (e) { var li = document.createElement("li"); li.textContent = e; ul.appendChild(li); });
      el.result.appendChild(ul);
    }
  }

  function short(addr) { return addr.slice(0, 8) + "..." + addr.slice(-6); }

  function setConnected(addr) {
    account = addr;
    el.state.textContent = "Connected: " + short(addr) + " on " + W.CONFIG.chainId;
    el.state.className = "wallet-state on";
    el.connect.textContent = short(addr);
    el.connect.className = "wallet-btn on";
    el.connect.title = "Connected on " + W.CONFIG.chainId + ". Click to reconnect.";
    var recipient = $("c-recipient");
    if (!recipient.value) recipient.placeholder = addr;
    Array.prototype.forEach.call(document.querySelectorAll("[data-needs-wallet]"), function (b) { b.disabled = false; });
    try { localStorage.setItem(STORE_KEY, addr); } catch (e) { /* private mode: no memory, still works */ }
    refreshCommand();
    document.dispatchEvent(new CustomEvent("driplock:connected", { detail: { address: addr } }));
  }

  function setDisconnected() {
    account = "";
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    el.state.textContent = "Wallet not connected. Use Connect wallet at the top of the page.";
    el.state.className = "wallet-state";
    el.connect.textContent = "Connect wallet";
    el.connect.className = "wallet-btn";
    el.connect.title = "";
    Array.prototype.forEach.call(document.querySelectorAll("[data-needs-wallet]"), function (b) { b.disabled = true; });
    $("c-recipient").placeholder = "g1...";
    refreshCommand();
    document.dispatchEvent(new CustomEvent("driplock:disconnected"));
  }

  function setBusy(on) {
    busy = on;
    Array.prototype.forEach.call(document.querySelectorAll("[data-needs-wallet]"), function (b) { b.disabled = on || !account; });
    el.connect.disabled = on;
  }

  // ---- reading the forms ----

  function createInput() {
    return {
      recipient: $("c-recipient").value.trim() || account,
      unit: unit(), amount: $("c-amount").value, cliffDays: $("c-cliff").value, durationDays: $("c-duration").value,
      steps: $("c-steps").value, cancelDays: $("c-cancel").value,
    };
  }

  function batchInput() {
    return { list: el.bList.value, cliffDays: $("b-cliff").value, durationDays: $("b-duration").value,
      steps: $("b-steps").value, cancelDays: $("b-cancel").value };
  }

  // Shows what the batch will do before anything is signed.
  function refreshBatch() {
    clear(el.bPreview);
    if (!el.bList.value.trim()) {
      el.bPreview.textContent = "Paste or load a list to see what will be created.";
      return;
    }
    var r = W.validateBatch(batchInput());
    if (r.errors.length) {
      var ul = document.createElement("ul");
      r.errors.slice(0, 6).forEach(function (e) { var li = document.createElement("li"); li.className = "bad"; li.textContent = e; ul.appendChild(li); });
      if (r.errors.length > 6) { var more = document.createElement("li"); more.textContent = "and " + (r.errors.length - 6) + " more."; ul.appendChild(more); }
      el.bPreview.appendChild(ul);
      return;
    }
    var p = document.createElement("p");
    p.textContent = r.rows.length + (r.rows.length === 1 ? " stream" : " streams") + ", " + W.formatUnits(r.value.total, 6) + " GNOT in all, sent with the call.";
    el.bPreview.appendChild(p);
    var t = document.createElement("table");
    var shown = r.rows.slice(0, 8);
    shown.forEach(function (row) {
      var tr = document.createElement("tr");
      var a = document.createElement("td"); a.textContent = short(row.recipient);
      var b = document.createElement("td"); b.textContent = W.formatUnits(row.ugnot, 6) + " GNOT";
      tr.appendChild(a); tr.appendChild(b); t.appendChild(tr);
    });
    if (r.rows.length > shown.length) {
      var tr = document.createElement("tr"); var td = document.createElement("td"); td.colSpan = 2;
      td.textContent = "and " + (r.rows.length - shown.length) + " more"; tr.appendChild(td); t.appendChild(tr);
    }
    el.bPreview.appendChild(t);
  }

  // The gnokey command for the form the user touched last, so the page is
  // useful without a wallet extension too.
  function refreshCommand() {
    var caller = account || "<your-address>";
    var msg = null, problem = "";
    if (lastForm === "batch") {
      var b = W.validateBatch(batchInput());
      if (b.ok) msg = W.batchMessage(caller, b.value);
      else problem = b.errors[0];
    } else if (lastForm === "create") {
      var input = createInput();
      // Without a wallet there is no default recipient: validate with a
      // well-formed stand-in, then show a placeholder in the command.
      var standIn = "g1" + new Array(39).join("q");
      var blank = !input.recipient;
      if (blank) input.recipient = standIn;
      var r = W.validateCreate(input);
      if (r.ok && el.asset.value === "drip") {
        msg = W.createGrc20Messages(caller, r.value, realmAddr || standIn);
        if (!realmAddr) msg[0].value.args[0] = "<driplock-realm-address>";
        if (blank) msg[1].value.args[0] = "<recipient-address>";
      } else if (r.ok) {
        msg = W.createMessage(caller, r.value);
        if (blank) msg.value.args[0] = "<recipient-address>";
      } else problem = r.errors[0];
    } else if (lastForm === "faucet") {
      msg = W.faucetMessage(caller);
    } else {
      var id = W.validateId(lastForm === "withdraw" ? $("w-id").value : $("x-id").value);
      if (id.ok) msg = lastForm === "withdraw" ? W.withdrawMessage(caller, id.value) : W.cancelMessage(caller, id.value);
      else problem = id.errors[0];
    }
    el.cmd.textContent = msg ? W.gnokeyCommand(msg) : "# " + problem;
  }

  // ---- sending ----

  async function run(kind, build, after) {
    if (busy) return;
    if (!account) { say("bad", "Connect your wallet first."); return; }
    var built = build();
    if (!built.ok) { sayErrors(built.errors); return; }
    setBusy(true);
    say("info", "Waiting for your wallet. Check the Adena window and approve the call if it looks right.");
    // If Adena never answers the page (it can happen after the popup closes),
    // say where the result will show up instead of leaving the page stuck.
    var settled = false;
    var hint = setTimeout(function () {
      if (settled) return;
      say("info", "Still waiting for the wallet. If you already approved, the call may have gone through without telling this page. Check on the chain:",
        built.check ? [built.check] : [{ href: W.realmUrl(), label: "The realm on the chain" }]);
    }, HINT_MS);
    try {
      var res = await W.sendTx(provider(), built.msg);
      settled = true;
      var links = [];
      if (res.hash) links.push({ href: W.txUrl(res.hash), label: "The transaction, read from the chain" });
      after(links, built);
      say("ok", kind, links);
      document.dispatchEvent(new CustomEvent("driplock:tx", { detail: { address: account } }));
    } catch (e) {
      settled = true;
      say("bad", e && e.message ? e.message : "The wallet request failed.");
    } finally {
      clearTimeout(hint);
      setBusy(false);
    }
  }

  // The DRIP approval needs the realm's address, read from the chain once.
  async function ensureRealmAddr() {
    if (realmAddr) return realmAddr;
    realmAddr = await W.readRealmAddress();
    return realmAddr;
  }

  // ---- events ----

  el.connect.addEventListener("click", async function () {
    if (account) { location.hash = "#wallet"; return; }
    if (!provider()) {
      el.state.textContent = "Adena was not found in this browser.";
      el.state.className = "wallet-state";
      el.help.hidden = false;
      return;
    }
    setBusy(true);
    try {
      var acc = await W.connect(provider());
      setConnected(acc.address);
      say("info", "Wallet connected. The forms below are ready.");
    } catch (e) {
      el.state.textContent = e && e.message ? e.message : "Could not connect.";
      el.state.className = "wallet-state";
    } finally {
      setBusy(false);
    }
  });

  el.create.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (el.asset.value === "drip") { createDrip(); return; }
    run("Stream created. It appears on your streams page within a block.", function () {
      var r = W.validateCreate(createInput());
      return r.ok ? { ok: true, msg: W.createMessage(account, r.value), recipient: r.value.recipient,
        check: { href: W.addressUrl(r.value.recipient), label: "Streams of the recipient" } } : r;
    }, function (links, built) {
      links.push({ href: W.addressUrl(built.recipient), label: "Streams of the recipient" });
      links.push({ href: W.realmUrl() + ":lock/coin:ugnot", label: "Proof of Lock for GNOT" });
    });
  });

  async function createDrip() {
    var r = W.validateCreate(createInput());
    if (!r.ok) { sayErrors(r.errors); return; }
    try { await ensureRealmAddr(); } catch (e) { say("bad", "Could not read the realm address from the chain: " + e.message); return; }
    run("DRIP stream created: the tokens were pulled and the stream opened in one transaction.", function () {
      return { ok: true, msg: W.createGrc20Messages(account, r.value, realmAddr), recipient: r.value.recipient,
        check: { href: W.addressUrl(r.value.recipient), label: "Streams of the recipient" } };
    }, function (links, built) {
      links.push({ href: W.addressUrl(built.recipient), label: "Streams of the recipient" });
      links.push({ href: W.realmUrl() + ":lock/grc20:" + W.CONFIG.drip.key, label: "Proof of Lock for DRIP" });
    });
  }

  el.faucet.addEventListener("click", function () {
    lastForm = "faucet";
    refreshCommand();
    run("1,000 DRIP sent to your wallet. The faucet allows one claim per hour.", function () {
      return { ok: true, msg: W.faucetMessage(account) };
    }, function (links) { links.push({ href: W.CONFIG.web + "/" + W.CONFIG.drip.realm.replace(/^gno\.land\//, ""), label: "The DRIP token" }); });
  });

  function syncAsset() {
    var drip = el.asset.value === "drip";
    el.amountLabel.textContent = "Amount, in " + unit();
    el.dripBox.hidden = !drip;
    el.create.querySelector("#c-submit").textContent = drip ? "Approve and start DRIP stream" : "Start stream";
    refreshCommand();
    if (drip && !realmAddr) ensureRealmAddr().then(refreshCommand).catch(function () {});
  }
  el.asset.addEventListener("change", syncAsset);

  document.addEventListener("driplock:disconnect", setDisconnected);
  document.addEventListener("driplock:action", function (ev) {
    var d = ev.detail || {};
    if (d.kind === "withdraw") { $("w-id").value = d.id; el.withdraw.requestSubmit(); }
    if (d.kind === "cancel") { $("x-id").value = d.id; el.cancel.requestSubmit(); }
  });

  el.batch.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var n = 0;
    run("Streams created. They appear on each recipient's streams page within a block.", function () {
      var r = W.validateBatch(batchInput());
      if (!r.ok) return r;
      n = r.rows.length;
      return { ok: true, msg: W.batchMessage(account, r.value), rows: r.rows,
        check: { href: W.addressUrl(account), label: "Your streams" } };
    }, function (links, built) {
      links.push({ href: W.addressUrl(account), label: "Your streams (" + n + " new)" });
      if (built.rows[0]) links.push({ href: W.addressUrl(built.rows[0].recipient), label: "Streams of the first recipient" });
    });
  });

  el.bFile.addEventListener("change", function () {
    var f = el.bFile.files && el.bFile.files[0];
    if (!f) return;
    if (f.size > 100000) { say("bad", "That file is too large for a payroll list (the limit is 100 KB)."); return; }
    var reader = new FileReader();
    reader.onload = function () { el.bList.value = String(reader.result); lastForm = "batch"; refreshBatch(); refreshCommand(); };
    reader.readAsText(f);
    el.bFile.value = "";
  });

  // A safe way to see the form work: split 1 GNOT across three lines that all
  // go to the connected account, so nothing leaves the wallet's control.
  el.bSample.addEventListener("click", function () {
    if (!account) return;
    el.bList.value = "# address, amount in GNOT\n" + account + ", 0.5\n" + account + ", 0.3\n" + account + ", 0.2\n";
    lastForm = "batch"; refreshBatch(); refreshCommand();
  });

  el.withdraw.addEventListener("submit", function (ev) {
    ev.preventDefault();
    run("Withdrawal sent. Only the recipient can do this, and the payout is exactly what has vested.", function () {
      var id = W.validateId($("w-id").value);
      return id.ok ? { ok: true, msg: W.withdrawMessage(account, id.value), id: id.value, check: { href: W.streamUrl(id.value), label: "Stream #" + id.value } } : id;
    }, function (links, built) { links.push({ href: W.streamUrl(built.id), label: "Stream #" + built.id }); });
  });

  el.cancel.addEventListener("submit", function (ev) {
    ev.preventDefault();
    run("Cancel sent. It only works for the sender, inside the cancel window fixed at creation.", function () {
      var id = W.validateId($("x-id").value);
      return id.ok ? { ok: true, msg: W.cancelMessage(account, id.value), id: id.value, check: { href: W.streamUrl(id.value), label: "Stream #" + id.value } } : id;
    }, function (links, built) { links.push({ href: W.streamUrl(built.id), label: "Stream #" + built.id }); });
  });

  [["create", el.create], ["batch", el.batch], ["withdraw", el.withdraw], ["cancel", el.cancel]].forEach(function (p) {
    p[1].addEventListener("input", function () { lastForm = p[0]; if (p[0] === "batch") refreshBatch(); refreshCommand(); });
    p[1].addEventListener("focusin", function () { lastForm = p[0]; refreshCommand(); });
  });

  // Live read: how many streams exist on the chain right now.
  W.readStreamCount().then(function (n) {
    el.count.textContent = "Read from the chain just now: " + n + " streams exist on the testnet.";
  }).catch(function () { el.count.textContent = ""; });

  syncAsset();
  refreshBatch();

  // Stay connected between visits: if this site is already allowed in Adena
  // and the user did not disconnect, pick the account up without a popup.
  (async function resume() {
    var saved = "";
    try { saved = localStorage.getItem(STORE_KEY) || ""; } catch (e) { /* ignore */ }
    if (!saved) return;
    for (var i = 0; i < 8 && !provider(); i++) await new Promise(function (r) { setTimeout(r, 250); });
    var acc = await W.reconnect(provider());
    if (acc) setConnected(acc.address);
  })();
})();
