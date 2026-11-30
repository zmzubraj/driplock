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
    create: $("f-create"), withdraw: $("f-withdraw"), cancel: $("f-cancel"),
  };
  var account = "";
  var busy = false;
  var lastForm = "create";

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
    el.connect.textContent = "Reconnect";
    var recipient = $("c-recipient");
    if (!recipient.value) recipient.placeholder = addr;
    Array.prototype.forEach.call(document.querySelectorAll("[data-needs-wallet]"), function (b) { b.disabled = false; });
    refreshCommand();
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
      amount: $("c-amount").value, cliffDays: $("c-cliff").value, durationDays: $("c-duration").value,
      steps: $("c-steps").value, cancelDays: $("c-cancel").value,
    };
  }

  // The gnokey command for the form the user touched last, so the page is
  // useful without a wallet extension too.
  function refreshCommand() {
    var caller = account || "<your-address>";
    var msg = null, problem = "";
    if (lastForm === "create") {
      var input = createInput();
      // Without a wallet there is no default recipient: validate with a
      // well-formed stand-in, then show a placeholder in the command.
      var standIn = "g1" + new Array(39).join("q");
      var blank = !input.recipient;
      if (blank) input.recipient = standIn;
      var r = W.validateCreate(input);
      if (r.ok) {
        msg = W.createMessage(caller, r.value);
        if (blank) msg.value.args[0] = "<recipient-address>";
      } else problem = r.errors[0];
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
    try {
      var res = await W.sendTx(provider(), built.msg);
      var links = [];
      if (res.hash) links.push({ href: W.txUrl(res.hash), label: "The transaction, read from the chain" });
      after(links, built);
      say("ok", kind, links);
    } catch (e) {
      say("bad", e && e.message ? e.message : "The wallet request failed.");
    } finally {
      setBusy(false);
    }
  }

  // ---- events ----

  el.connect.addEventListener("click", async function () {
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
    run("Stream created. It appears on your streams page within a block.", function () {
      var r = W.validateCreate(createInput());
      return r.ok ? { ok: true, msg: W.createMessage(account, r.value), recipient: r.value.recipient } : r;
    }, function (links, built) {
      links.push({ href: W.addressUrl(built.recipient), label: "Streams of the recipient" });
      links.push({ href: W.realmUrl() + ":lock/coin:ugnot", label: "Proof of Lock for GNOT" });
    });
  });

  el.withdraw.addEventListener("submit", function (ev) {
    ev.preventDefault();
    run("Withdrawal sent. Only the recipient can do this, and the payout is exactly what has vested.", function () {
      var id = W.validateId($("w-id").value);
      return id.ok ? { ok: true, msg: W.withdrawMessage(account, id.value), id: id.value } : id;
    }, function (links, built) { links.push({ href: W.streamUrl(built.id), label: "Stream #" + built.id }); });
  });

  el.cancel.addEventListener("submit", function (ev) {
    ev.preventDefault();
    run("Cancel sent. It only works for the sender, inside the cancel window fixed at creation.", function () {
      var id = W.validateId($("x-id").value);
      return id.ok ? { ok: true, msg: W.cancelMessage(account, id.value), id: id.value } : id;
    }, function (links, built) { links.push({ href: W.streamUrl(built.id), label: "Stream #" + built.id }); });
  });

  [["create", el.create], ["withdraw", el.withdraw], ["cancel", el.cancel]].forEach(function (p) {
    p[1].addEventListener("input", function () { lastForm = p[0]; refreshCommand(); });
    p[1].addEventListener("focusin", function () { lastForm = p[0]; refreshCommand(); });
  });

  // Live read: how many streams exist on the chain right now.
  W.readStreamCount().then(function (n) {
    el.count.textContent = "Read from the chain just now: " + n + " streams exist on the testnet.";
  }).catch(function () { el.count.textContent = ""; });

  refreshCommand();
})();
