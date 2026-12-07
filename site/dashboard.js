// Driplock wallet dashboard: shows what the connected address receives and
// sends, read straight from the realm. It never signs anything itself; the
// Withdraw and Cancel buttons hand the call to session.js, which asks Adena.
(function () {
  "use strict";
  var W = window.DriplockWallet;
  var S = window.DriplockSession;
  var body = document.getElementById("dash-body");
  var signin = document.getElementById("dash-signin");
  if (!W || !S || !body) return;

  function $(id) { return document.getElementById(id); }
  var el = {
    addr: $("dash-addr"), age: $("dash-age"), balances: $("dash-balances"), summary: $("dash-summary"),
    rec: $("dash-rec"), send: $("dash-send"), note: $("dash-note"),
    refresh: $("dash-refresh"), disconnect: $("dash-disconnect"),
  };
  var address = "";
  var loading = false;
  var loadedAt = 0;
  var timer = 0;
  var openRows = {};

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function short(a) { return a.slice(0, 8) + "..." + a.slice(-6); }
  function amount(v, s) { return W.formatUnits(v, s.decimals) + " " + s.symbol; }
  function when(ts) {
    if (!ts) return "none";
    return new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }
  function span(sec) {
    var d = Math.round(sec / 86400);
    if (sec < 3600) return Math.max(1, Math.round(sec / 60)) + " min";
    if (sec < 86400) return Math.round(sec / 3600) + " h";
    if (d < 60) return d + " days";
    return Math.round(d / 30.4) + " months";
  }

  function card(label, value, sub) {
    var c = node("div", "dash-card");
    c.appendChild(node("p", "dash-card-label", label));
    c.appendChild(node("p", "dash-card-value", value));
    if (sub) c.appendChild(node("p", "dash-card-sub", sub));
    return c;
  }

  function renderCards(bal, doc) {
    clear(el.balances);
    el.balances.appendChild(card("GNOT in wallet", W.formatUnits(bal.gnot, 6)));
    el.balances.appendChild(card("DRIP in wallet", W.formatUnits(bal.drip, 6), "the free demo token"));
    clear(el.summary);
    var totals = W.summarize(doc);
    totals.forEach(function (t) {
      var s = { decimals: t.decimals, symbol: t.symbol };
      if (t.incomingWithdrawable || t.incomingLocked || t.incomingWithdrawn) {
        el.summary.appendChild(card("Ready to withdraw, " + t.symbol, amount(t.incomingWithdrawable, s), "vested and not yet collected"));
        el.summary.appendChild(card("Still locked for me, " + t.symbol, amount(t.incomingLocked, s), amount(t.incomingWithdrawn, s) + " collected so far"));
      }
      if (t.outgoingLocked || t.outgoingRefundable) {
        el.summary.appendChild(card("Locked by me for others, " + t.symbol, amount(t.outgoingLocked, s),
          t.outgoingRefundable ? amount(t.outgoingRefundable, s) + " could still come back" : "no cancel window is open"));
      }
    });
  }

  function progress(s) {
    var wrap = node("div", "dash-bar");
    wrap.setAttribute("role", "img");
    var pct = W.percent(s.vested, s.total);
    wrap.setAttribute("aria-label", pct + " percent vested");
    var fill = node("span", "dash-bar-fill");
    fill.style.width = pct + "%";
    wrap.appendChild(fill);
    wrap.appendChild(node("span", "dash-bar-text", pct + "%"));
    return wrap;
  }

  // Withdraw and Cancel go straight to the wallet; Adena shows the call first.
  function button(label, kind, id, cls) {
    var b = node("button", "btn dash-act" + (cls ? " " + cls : ""), label);
    b.type = "button";
    b.addEventListener("click", function () {
      var withdraw = kind === "withdraw";
      S.run({
        build: function () {
          var v = W.validateId(id);
          if (!v.ok) return v;
          return { ok: true, id: v.value, msg: withdraw ? W.withdrawMessage(S.account(), v.value) : W.cancelMessage(S.account(), v.value),
            check: { href: W.streamUrl(v.value), label: "Stream #" + v.value } };
        },
        success: withdraw ? "Withdrawal sent. The payout is exactly what had vested." : "Cancel sent. The unvested part returns to the sender.",
        after: function (links, built) { links.push({ href: W.streamUrl(built.id), label: "Stream #" + built.id }); },
      });
    });
    return b;
  }

  // How the stream unlocks, in words: the curve, then the step if there is one.
  function unlockText(s) {
    if (s.shape === "tranches") return "in " + (s.tranches ? s.tranches.length : "several") + " tranches";
    var curve = s.shape === "ease-in" ? "slowly at first, faster toward the end"
      : s.shape === "ease-out" ? "fast at first, slower toward the end" : "";
    var step = s.period ? "in steps of " + span(s.period) : "every second";
    return curve ? curve + ", " + step : (s.period ? step : "continuously, every second");
  }

  function detailList(s, receiving) {
    var dl = node("dl", "dash-detail");
    function add(k, v) { dl.appendChild(node("dt", "", k)); dl.appendChild(node("dd", "", v)); }
    add("Sender", short(s.sender));
    add("Recipient", short(s.recipient));
    add("Total", amount(s.total, s));
    add("Vested now", amount(s.vested, s) + " (" + W.percent(s.vested, s.total) + "%)");
    add("Collected", amount(s.withdrawn, s));
    if (s.canceled) add("Refunded to sender", amount(s.refunded, s));
    add("Start", when(s.start));
    add("Cliff", s.cliff > s.start ? when(s.cliff) : "none");
    add("End", when(s.end));
    add("Unlocks", unlockText(s));
    add("Cancel", s.canceled ? "canceled " + when(s.canceledAt)
      : s.cancelUntil ? (s.cancelOpen ? "sender can cancel until " + when(s.cancelUntil) : "window closed " + when(s.cancelUntil))
      : "never cancelable");
    var p = node("p", "dash-links");
    [["The page the chain renders", W.streamUrl(s.id)], ["Proof of Lock for " + s.symbol, W.realmUrl() + ":lock/" + s.assetKey]].forEach(function (l) {
      var a = node("a", "", l[0]);
      a.href = l[1]; a.target = "_blank"; a.rel = "noopener";
      p.appendChild(a);
    });
    var box = node("div");
    box.appendChild(dl);
    box.appendChild(p);
    return box;
  }

  function renderTable(table, list, receiving, more) {
    clear(table);
    if (!list.length) {
      var tr = node("tr"); var td = node("td", "dash-empty", receiving ? "Nothing is streaming to this wallet yet." : "This wallet has not started a stream yet.");
      td.colSpan = 6; tr.appendChild(td);
      table.appendChild(tr);
      return;
    }
    var head = node("thead"); var hr = node("tr");
    ["Stream", "Amount", "Vested", "Status", receiving ? "From" : "To", ""].forEach(function (t) { hr.appendChild(node("th", "", t)); });
    head.appendChild(hr); table.appendChild(head);
    var body = node("tbody");
    list.forEach(function (s) {
      var tr = node("tr");
      var idCell = node("td"); var detailBtn = node("button", "dash-toggle", "#" + s.id);
      detailBtn.type = "button";
      detailBtn.setAttribute("aria-expanded", openRows[s.id] ? "true" : "false");
      idCell.appendChild(detailBtn); tr.appendChild(idCell);
      tr.appendChild(node("td", "", amount(s.total, s)));
      var pc = node("td"); pc.appendChild(progress(s)); tr.appendChild(pc);
      tr.appendChild(node("td", "dash-status", s.status));
      tr.appendChild(node("td", "", short(receiving ? s.sender : s.recipient)));
      var act = node("td", "dash-acts");
      if (receiving && s.withdrawable > 0) act.appendChild(button("Withdraw " + amount(s.withdrawable, s), "withdraw", s.id, "solid"));
      if (!receiving && s.cancelOpen) act.appendChild(button("Cancel", "cancel", s.id));
      tr.appendChild(act);
      body.appendChild(tr);

      var dr = node("tr", "dash-detail-row"); dr.hidden = !openRows[s.id];
      var dc = node("td"); dc.colSpan = 6; dc.appendChild(detailList(s, receiving)); dr.appendChild(dc);
      body.appendChild(dr);
      detailBtn.addEventListener("click", function () {
        openRows[s.id] = !openRows[s.id];
        dr.hidden = !openRows[s.id];
        detailBtn.setAttribute("aria-expanded", openRows[s.id] ? "true" : "false");
      });
    });
    table.appendChild(body);
    if (more) {
      var f = node("tfoot"); var fr = node("tr"); var fc = node("td", "dash-more");
      fc.colSpan = 6;
      fc.appendChild(document.createTextNode("Showing the newest 50. Older streams are on "));
      var a = node("a", "", "the realm's page for this address");
      a.href = W.addressUrl(address); a.target = "_blank"; a.rel = "noopener";
      fc.appendChild(a); fc.appendChild(document.createTextNode("."));
      fr.appendChild(fc); f.appendChild(fr); table.appendChild(f);
    }
  }

  async function load() {
    if (!address || loading) return;
    loading = true;
    el.refresh.disabled = true;
    el.note.textContent = "Reading from the chain...";
    try {
      var results = await Promise.all([W.readDashboard(address), W.readBalances(address)]);
      var doc = results[0];
      renderCards(results[1], doc);
      renderTable(el.rec, doc.receiving, true, doc.moreReceiving);
      renderTable(el.send, doc.sending, false, doc.moreSending);
      loadedAt = Date.now();
      el.note.textContent = "";
      tick();
    } catch (e) {
      el.note.textContent = "Could not read the chain: " + (e && e.message ? e.message : "unknown error") + " Try Refresh.";
    } finally {
      loading = false;
      el.refresh.disabled = false;
    }
  }

  function tick() {
    if (!loadedAt) return;
    var s = Math.round((Date.now() - loadedAt) / 1000);
    el.age.textContent = s < 5 ? "updated just now" : "updated " + s + " s ago";
  }

  document.addEventListener("driplock:connected", function (ev) {
    address = ev.detail.address;
    el.addr.textContent = address;
    body.hidden = false;
    if (signin) signin.hidden = true;
    load();
    clearInterval(timer);
    timer = setInterval(function () {
      tick();
      if (document.visibilityState === "visible" && Date.now() - loadedAt > 30000) load();
    }, 5000);
  });
  document.addEventListener("driplock:disconnected", function () {
    address = ""; loadedAt = 0; openRows = {};
    clearInterval(timer);
    body.hidden = true;
    if (signin) signin.hidden = false;
  });
  // After a signed call, give the block a moment, then read again.
  document.addEventListener("driplock:tx", function () {
    setTimeout(load, 4000);
    setTimeout(load, 12000);
  });
  el.refresh.addEventListener("click", load);
  el.disconnect.addEventListener("click", function () {
    document.dispatchEvent(new CustomEvent("driplock:disconnect"));
  });
})();
