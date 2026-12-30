/* eslint-disable @typescript-eslint/no-require-imports */
/* eslint-disable @typescript-eslint/no-require-imports */
/** Merchant-review audit crawler (local production build). Crawls every internal link reachable from the homepage, records status,
 *  redirects, external links, titles/descriptions/OG, image alt text, and scans visible + hidden text and metadata for terms that
 *  need owner review. It reports; it never guesses what a payment provider considers prohibited.
 *  Usage: BASE=http://localhost:3100 OUT=/tmp/audit.json NODE_PATH=$(npm root -g) node tests/tools/compliance-audit.js */
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100", OUT = process.env.OUT || "/tmp/audit.json";
const WATCH = ["music", "song", "soundtrack", "audio", "voice", "play music", "sound", "speaker", "crime", "criminal", "kill", "death", "dead", "die", "murder", "revenge", "cheat", "affair", "dating", "adult", "sexy", "kiss", "lottery", "gambl", "bet ", "casino", "crypto", "loan", "guarantee", "free money", "earn money", "weapon", "drug", "alcohol", "liquor", "sorry", "secret", "hack", "steal", "fake", "spy", "stalk", "blackmail", "ransom", "bomb", "gun"];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const api = ctx.request;
  const seen = new Map(), queue = ["/"], ext = new Map(), pages = {};
  while (queue.length && seen.size < 150) {
    const u = queue.shift(); if (seen.has(u)) continue;
    const r = await api.get(BASE + u, { maxRedirects: 0 }).catch((e) => ({ status: () => 0, headers: () => ({}), err: String(e).slice(0, 80) }));
    const st = r.status(); const loc = r.headers()["location"] || "";
    seen.set(u, { status: st, redirect: loc });
    if (st >= 300 && st < 400 && loc) { try { const t = new URL(loc, BASE); if (t.origin === BASE) queue.push(t.pathname + t.search); else ext.set(loc, (ext.get(loc) || []).concat(["redirect from " + u])); } catch {} continue; }
    if (st !== 200 || /^\/(api|_next)/.test(u)) continue;
    const p = await ctx.newPage(); const reqs = [];
    p.on("request", (q) => reqs.push(q.url()));
    await p.goto(BASE + u, { waitUntil: "networkidle" }).catch(() => {}); await p.waitForTimeout(600);
    const d = await p.evaluate(() => {
      const meta = (s) => document.querySelector(s)?.getAttribute("content") || "";
      const links = [...document.querySelectorAll("a[href]")].map((a) => ({ href: a.getAttribute("href"), text: (a.textContent || "").trim().slice(0, 40) }));
      const hidden = [...document.querySelectorAll("[hidden],[aria-hidden=true],.sr-only")].map((e) => e.textContent).join(" ").slice(0, 600);
      return { title: document.title, desc: meta('meta[name="description"]'), og: [meta('meta[property="og:title"]'), meta('meta[property="og:description"]'), meta('meta[property="og:image"]')], canonical: document.querySelector('link[rel=canonical]')?.href || "", ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join(" "), text: document.body.innerText, alts: [...document.images].map((i) => i.alt), hidden, links, h1: [...document.querySelectorAll("h1")].map((h) => h.innerText), buttons: [...document.querySelectorAll("button,[role=button]")].map((x) => (x.getAttribute("aria-label") || x.textContent || "").trim()).filter(Boolean) };
    });
    pages[u] = { ...d, text: undefined, audioReq: reqs.filter((x) => /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(x)), hits: {} };
    const hay = { text: d.text, title: d.title, desc: d.desc, og: d.og.join(" "), ld: d.ld, alt: d.alts.join(" | "), hidden: d.hidden, buttons: d.buttons.join(" | ") };
    for (const [where, s] of Object.entries(hay)) for (const w of WATCH) { const re = new RegExp(w.endsWith(" ") ? `\\b${w.trim()}\\b` : `\\b${w}`, "i"); const m = re.exec(s || ""); if (m) (pages[u].hits[w] ||= []).push(where + ": …" + s.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, " ") + "…"); }
    for (const l of d.links) {
      const h = l.href || ""; if (!h || h.startsWith("#") || h.startsWith("mailto:") || h.startsWith("tel:") || h.startsWith("javascript")) { if (h === "#" || h.startsWith("javascript")) (pages[u].placeholders ||= []).push(l); continue; }
      try { const t = new URL(h, BASE + u); if (t.origin === BASE) { if (!/^\/(api|_next|auth\/(callback|confirm))/.test(t.pathname)) queue.push(t.pathname + t.search); } else ext.set(t.href, (ext.get(t.href) || []).concat([u])); } catch {}
    }
    await p.close();
  }
  fs.writeFileSync(OUT, JSON.stringify({ status: [...seen], external: [...ext], pages }, null, 1));
  console.log("crawled", seen.size, "internal URLs;", ext.size, "external targets");
  console.log("non-200:", [...seen].filter(([, v]) => v.status !== 200).map(([k, v]) => `${k} ${v.status}${v.redirect ? " -> " + v.redirect : ""}`).join("\n  "));
  console.log("external:", [...ext].map(([k, v]) => `${k} (from ${[...new Set(v)].slice(0, 3).join(",")})`).join("\n  "));
  await b.close();
})();
