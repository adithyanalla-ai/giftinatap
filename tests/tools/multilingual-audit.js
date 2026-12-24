/* eslint-disable @typescript-eslint/no-require-imports */
/** Feeds long English, Hindi and Telugu text into every template preview (via the studio's own postMessage channel)
 *  and checks horizontal overflow, clipped text boxes and page errors at phone and desktop widths.
 *  Samples: `npx tsx` dump of TEMPLATES[].sample to /tmp/samples.json. Usage: BASE=... node tests/tools/multilingual-audit.js */
const { chromium } = require("playwright"); const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const samples = JSON.parse(fs.readFileSync(process.env.SAMPLES || "/tmp/samples.json", "utf8"));
const LANG = {
  en: "Priyadarshini Venkata Lakshmi Narasimha Reddy, thank you for every quiet morning and every loud celebration we shared together over the years",
  hi: "प्रियदर्शिनी वेंकट लक्ष्मी नरसिम्हा रेड्डी, हर शांत सुबह और हर उत्सव के लिए धन्यवाद जो हमने इन सालों में साथ बिताए",
  te: "ప్రియదర్శిని వెంకట లక్ష్మి నరసింహ రెడ్డి, ఇన్నేళ్లుగా మనం కలిసి గడిపిన ప్రతి ప్రశాంత ఉదయానికి, ప్రతి వేడుకకు ధన్యవాదాలు",
};
const isText = (s) => /[\p{L}]/u.test(s) && !/^(\/|https?:|#|data:|blob:)/.test(s) && !/\.(webp|png|jpg|jpeg|svg|mp3)$/i.test(s) && s.length > 2;
function swap(v, text, key = "") {
  if (typeof v === "string") return isText(v) && !/^(id|slug|kind|type|accent|variant|template|sampleSrc|src|alt|font|key|label)$/i.test(key) ? text.slice(0, Math.max(v.length * 2, 24)) : v;
  if (Array.isArray(v)) return v.map((x) => swap(x, text, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, text, k)]));
  return v;
}
(async () => {
  const b = await chromium.launch(); let n = 0, bad = 0; const errs = [];
  for (const [id, sample] of Object.entries(samples).filter(([k]) => !process.env.ONLY || k === process.env.ONLY)) for (const [lang, text] of Object.entries(LANG)) for (const [w, h] of [[390, 844], [1280, 800]]) {
    const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage();
    p.on("pageerror", (e) => errs.push(`${id}/${lang}: ${e.message}`));
    await p.goto(`${BASE}/preview/${id}?embed=1`, { waitUntil: "load" }); await p.waitForTimeout(600);
    await p.evaluate((content) => window.dispatchEvent(new MessageEvent("message", { data: { type: "giat:content", content }, origin: location.origin })), swap(sample, text));
    await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector("[data-intro-gate]")?.click()); await p.waitForTimeout(1800);
    const r = await p.evaluate(() => {
      const d = document.documentElement; const clipped = [];
      for (const e of document.querySelectorAll("h1,h2,h3,p,span,button,a,label,blockquote")) {
        const cs = getComputedStyle(e); if (!e.textContent.trim() || e.closest("[aria-hidden=true]") || e.closest(".sr-only,.sr-only-focusable") || e.matches(".sr-only,.sr-only-focusable")) continue;
        if ((cs.overflow === "hidden" || cs.overflowX === "hidden") && e.scrollWidth > e.clientWidth + 2 && cs.textOverflow !== "ellipsis" && e.clientWidth > 0 && cs.whiteSpace !== "normal") clipped.push(e.tagName + ":" + e.textContent.trim().slice(0, 30) + " cls=" + String(e.className).slice(0, 60) + " ow=" + cs.overflow + " ws=" + cs.whiteSpace + " sw/cw=" + e.scrollWidth + "/" + e.clientWidth);
      }
      return { sw: d.scrollWidth, iw: innerWidth, clipped: clipped.slice(0, 3) };
    });
    n++; if (r.sw > r.iw + 1 || r.clipped.length) { bad++; console.log(`ISSUE ${id} ${lang} ${w}px sw=${r.sw}/${r.iw} clipped=${JSON.stringify(r.clipped)}`); }
    await c.close();
  }
  console.log(`${n} template/language/width combinations, ${bad} with issues, ${errs.length} page errors`); errs.slice(0, 5).forEach((e) => console.log(e));
  await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
