"use strict";
// Structure checks for the multi-page site: every page has the shared header,
// every internal link and anchor points at something real, and every script
// that is loaded exists. No browser needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..");
const PAGES = ["index", "demo", "app", "wallet", "about", "docs"];
const read = (f) => fs.readFileSync(path.join(SITE, f), "utf8");
const html = Object.fromEntries(PAGES.map((p) => [p, read(p + ".html")]));
const idsOf = (src) => new Set([...src.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

test("each page is one well-formed document with a title and description", () => {
  for (const p of PAGES) {
    const src = html[p];
    assert.equal((src.match(/<!doctype html>/gi) || []).length, 1, p + ": one doctype");
    assert.equal((src.match(/<html /g) || []).length, 1, p + ": one html tag");
    assert.match(src, /<title>[^<]{8,}<\/title>/, p + ": title");
    assert.match(src, /<meta name="description" content="[^"]{30,}">/, p + ": description");
    assert.equal((src.match(/<h1[ >]/g) || []).length, 1, p + ": exactly one h1");
    assert.match(src, /<a class="skip" href="#main">/, p + ": skip link");
    assert.ok(idsOf(src).has("main"), p + ": #main exists");
  }
});

test("every page carries the same header menus and wallet slot", () => {
  const nav = (src) => (src.match(/<nav id="site-nav"[\s\S]*?<\/nav>/) || [""])[0].replace(/ aria-current="page"/g, "");
  const first = nav(html.index);
  assert.ok(first.length > 500, "index has a nav");
  for (const p of PAGES) {
    assert.equal(nav(html[p]), first, p + ": same nav as index");
    for (const id of ["wallet-connect", "wallet-menu", "wallet-summary", "wallet-meta", "wallet-streams", "wallet-copy", "wallet-disconnect", "nav-toggle"]) {
      assert.ok(idsOf(html[p]).has(id), p + ": #" + id);
    }
  }
});

test("My wallet sits under the connected wallet menu", () => {
  const menu = html.index.match(/<details class="menu wallet-menu"[\s\S]*?<\/details>/)[0];
  assert.match(menu, /href="wallet\.html"/);
});

test("every internal link and anchor resolves", () => {
  for (const p of PAGES) {
    for (const m of html[p].matchAll(/href="([^"]+)"/g)) {
      const href = m[1];
      if (/^(https?:|mailto:|data:|#$)/.test(href)) continue;
      const [file, hash] = href.split("#");
      const target = file === "" ? p + ".html" : file;
      assert.ok(fs.existsSync(path.join(SITE, target)), p + ": " + href + " -> missing file " + target);
      if (hash && target.endsWith(".html")) {
        const ids = idsOf(read(target));
        assert.ok(ids.has(hash), p + ": " + href + " -> no #" + hash + " in " + target);
      }
    }
  }
});

test("every script and stylesheet that is loaded exists", () => {
  for (const p of PAGES) {
    for (const m of html[p].matchAll(/(?:src|href)="([^"#]+\.(?:js|css))"/g)) {
      if (/^https?:/.test(m[1])) continue;
      assert.ok(fs.existsSync(path.join(SITE, m[1])), p + ": " + m[1]);
    }
    const order = [...html[p].matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(order.indexOf("wallet.js") < order.indexOf("session.js"), p + ": wallet.js before session.js");
  }
});

test("each page loads the script its features need", () => {
  const has = (p, s) => assert.match(html[p], new RegExp('<script src="' + s + '"'), p + " loads " + s);
  has("app", "live.js");
  has("wallet", "dashboard.js");
  has("demo", "app.js");
  has("index", "app.js");
});

test("elements the page scripts look up by id exist on their page", () => {
  const need = {
    app: ["live-result", "wallet-state"],
    wallet: ["dash-body", "dash-signin", "dash-connect", "dash-addr", "dash-balances", "dash-summary", "dash-rec", "dash-send", "dash-refresh", "dash-disconnect"],
    demo: ["month", "track-fill", "track-marks", "liquid", "drop", "r-month", "v-pct"],
  };
  for (const [p, ids] of Object.entries(need)) {
    const have = idsOf(html[p]);
    for (const id of ids) assert.ok(have.has(id), p + ": #" + id);
  }
});

test("the landing page stays short and links to every feature page", () => {
  const lines = html.index.split("\n").length;
  assert.ok(lines < 260, "index.html has " + lines + " lines");
  const explore = html.index.match(/<section class="explore"[\s\S]*?<\/section>/)[0];
  for (const f of ["demo.html", "app.html", "app.html#batch", "wallet.html", "about.html#compare", "docs.html"]) {
    assert.ok(explore.includes('href="' + f + '"'), "explore links " + f);
  }
});

test("the site points at the v4 realm, not v2", () => {
  for (const p of PAGES) assert.ok(!/driplock\/v2/.test(html[p]) || /about|docs/.test(p), p + " mentions v2");
});
