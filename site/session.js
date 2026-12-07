// Driplock session: the header on every page. It owns the wallet connection
// (connect, remember, reconnect quietly, disconnect), the header menus, and
// one helper that sends a call through Adena and reports the result.
// Pages talk to it through events and window.DriplockSession; none of them
// touches the wallet directly. The page never holds a key.
(function () {
  "use strict";
  var W = window.DriplockWallet;
  if (!W) return;

  var STORE_KEY = "driplock.wallet";
  var HINT_MS = 20000;
  var account = "";
  var busy = false;

  function $(id) { return document.getElementById(id); }
  var el = {
    connect: $("wallet-connect"), menu: $("wallet-menu"), summary: $("wallet-summary"), meta: $("wallet-meta"),
    streams: $("wallet-streams"), copy: $("wallet-copy"), disconnect: $("wallet-disconnect"),
    navToggle: $("nav-toggle"), top: document.querySelector(".top"),
  };

  function provider() { return window.adena; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function short(addr) { return addr.slice(0, 8) + "..." + addr.slice(-6); }

  // ---- messages ----

  // Pages with a result area (the app page) use it; every other page gets a
  // small notice at the bottom of the screen.
  function toast() {
    var t = $("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      t.className = "toast";
      document.body.appendChild(t);
    }
    return t;
  }
  function target(node) { return node || $("live-result") || toast(); }

  // links: [{ href, label }]
  function say(kind, text, links, node) {
    var box = target(node);
    clear(box);
    box.className = (box.id === "toast" ? "toast " : "live-result ") + kind;
    box.setAttribute("role", kind === "bad" ? "alert" : "status");
    var p = document.createElement("p");
    p.textContent = text;
    box.appendChild(p);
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
      box.appendChild(ul);
    }
    if (box.id === "toast") {
      var close = document.createElement("button");
      close.type = "button";
      close.className = "toast-close";
      close.setAttribute("aria-label", "Dismiss");
      close.textContent = "x";
      close.addEventListener("click", function () { clear(box); box.className = "toast"; });
      box.appendChild(close);
    }
  }

  function sayErrors(errors, node) {
    say("bad", errors.length === 1 ? errors[0] : "Please fix these first:", null, node);
    if (errors.length > 1) {
      var ul = document.createElement("ul");
      errors.forEach(function (e) { var li = document.createElement("li"); li.textContent = e; ul.appendChild(li); });
      target(node).appendChild(ul);
    }
  }

  // ---- connection state ----

  function syncButtons() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-needs-wallet]"), function (b) { b.disabled = busy || !account; });
    if (el.connect) el.connect.disabled = busy;
  }

  function setBusy(on) { busy = on; syncButtons(); }

  function setConnected(addr) {
    account = addr;
    if (el.connect) el.connect.hidden = true;
    if (el.menu) {
      el.menu.hidden = false;
      el.summary.textContent = short(addr);
      el.summary.title = "Connected on " + W.CONFIG.chainId;
      el.meta.textContent = "Connected on " + W.CONFIG.chainId;
      el.streams.href = W.addressUrl(addr);
    }
    try { localStorage.setItem(STORE_KEY, addr); } catch (e) { /* private mode: no memory, still works */ }
    syncButtons();
    document.dispatchEvent(new CustomEvent("driplock:connected", { detail: { address: addr } }));
  }

  function setDisconnected() {
    account = "";
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    if (el.menu) { el.menu.open = false; el.menu.hidden = true; }
    if (el.connect) el.connect.hidden = false;
    syncButtons();
    document.dispatchEvent(new CustomEvent("driplock:disconnected"));
  }

  async function connect() {
    if (!provider()) {
      var help = $("wallet-help");
      if (help) help.hidden = false;
      say("bad", "Adena was not found in this browser. Install it from adena.app, then reload this page.",
        [{ href: "https://adena.app", label: "adena.app" }]);
      return;
    }
    setBusy(true);
    try {
      var acc = await W.connect(provider());
      setConnected(acc.address);
      say("info", "Wallet connected.");
    } catch (e) {
      say("bad", e && e.message ? e.message : "Could not connect.");
    } finally {
      setBusy(false);
    }
  }

  // Stay connected between visits: if this site is already allowed in Adena
  // and the user did not disconnect, pick the account up without a popup.
  async function resume() {
    var saved = "";
    try { saved = localStorage.getItem(STORE_KEY) || ""; } catch (e) { /* ignore */ }
    if (!saved) return;
    for (var i = 0; i < 8 && !provider(); i++) await new Promise(function (r) { setTimeout(r, 250); });
    var acc = await W.reconnect(provider());
    if (acc) setConnected(acc.address);
  }

  // ---- sending one call ----
  //
  // opts.build() returns { ok: true, msg, check? } or { ok: false, errors }.
  // opts.success is the message shown after Adena confirms; opts.after may add
  // links. opts.target names the result area (defaults as in say()).

  async function run(opts) {
    if (busy) return;
    var node = opts.target;
    if (!account) { say("bad", "Connect your wallet first.", null, node); return; }
    var built = opts.build();
    if (!built.ok) { sayErrors(built.errors, node); return; }
    setBusy(true);
    say("info", "Waiting for your wallet. Check the Adena window and approve the call if it looks right.", null, node);
    // If Adena never answers the page (it can happen after the popup closes),
    // say where the result will show up instead of leaving the page stuck.
    var settled = false;
    var hint = setTimeout(function () {
      if (settled) return;
      say("info", "Still waiting for the wallet. If you already approved, the call may have gone through without telling this page. Check on the chain:",
        built.check ? [built.check] : [{ href: W.realmUrl(), label: "The realm on the chain" }], node);
    }, HINT_MS);
    try {
      var res = await W.sendTx(provider(), built.msg);
      settled = true;
      var links = [];
      if (res.hash) links.push({ href: W.txUrl(res.hash), label: "The transaction, read from the chain" });
      if (opts.after) opts.after(links, built);
      say("ok", opts.success, links, node);
      document.dispatchEvent(new CustomEvent("driplock:tx", { detail: { address: account } }));
    } catch (e) {
      settled = true;
      say("bad", e && e.message ? e.message : "The wallet request failed.", null, node);
    } finally {
      clearTimeout(hint);
      setBusy(false);
    }
  }

  // ---- header menus ----

  function menus() { return Array.prototype.slice.call(document.querySelectorAll("details.menu")); }
  function closeMenus(except) { menus().forEach(function (m) { if (m !== except) m.open = false; }); }

  menus().forEach(function (m) {
    m.addEventListener("toggle", function () { if (m.open) closeMenus(m); });
  });
  document.addEventListener("click", function (ev) {
    if (!ev.target.closest || !ev.target.closest("details.menu")) closeMenus();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    var open = menus().filter(function (m) { return m.open; })[0];
    if (open) { open.open = false; var s = open.querySelector("summary"); if (s) s.focus(); }
    if (el.top && el.top.classList.contains("nav-open")) { el.top.classList.remove("nav-open"); if (el.navToggle) { el.navToggle.setAttribute("aria-expanded", "false"); el.navToggle.focus(); } }
  });

  if (el.navToggle && el.top) {
    el.navToggle.addEventListener("click", function () {
      var open = el.top.classList.toggle("nav-open");
      el.navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  if (el.connect) el.connect.addEventListener("click", connect);
  // Any other "Connect wallet" button on a page (for example on My wallet).
  Array.prototype.forEach.call(document.querySelectorAll("[data-connect]"), function (b) { b.addEventListener("click", connect); });
  if (el.disconnect) el.disconnect.addEventListener("click", setDisconnected);
  if (el.copy) {
    el.copy.addEventListener("click", function () {
      if (!account) return;
      var done = function () { say("info", "Address copied."); closeMenus(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(account).then(done, function () { say("bad", "Could not copy. Select the address on the My wallet page instead."); });
      else say("bad", "Could not copy. Select the address on the My wallet page instead.");
    });
  }
  // Pages can ask for a disconnect (the My wallet page has its own button).
  document.addEventListener("driplock:disconnect", setDisconnected);

  window.DriplockSession = {
    account: function () { return account; },
    busy: function () { return busy; },
    provider: provider,
    connect: connect,
    run: run,
    say: say,
    sayErrors: sayErrors,
  };

  syncButtons();
  // Wait for the page's own scripts to attach their listeners first.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", resume);
  else resume();
})();
