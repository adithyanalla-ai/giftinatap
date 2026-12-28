import { test } from "node:test";
import assert from "node:assert/strict";
import { renderEmail, EMAIL_TEMPLATES } from "../../src/lib/email/templates";

const HOSTILE = { giftName: `<img src=x onerror=alert(1)>రాజు & హిందी "q"`, name: "<b>आदित्य</b>", answer: "yes", who: "<script>x</script>", link: "https://tapforsurprise.com/g/abc", manageUrl: "javascript:alert(1)", subject: "Hi\r\nBcc: evil@example.com", body: "<i>hello</i>" };

const lum = (hex: string) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };

for (const t of EMAIL_TEMPLATES) {
  test(`template ${t}: escapes, has plain text, safe links, mobile viewport`, () => {
    const r = renderEmail(t, HOSTILE);
    assert.ok(r.subject.length > 0);
    assert.ok(r.html.includes('name="viewport"') && r.html.includes("max-width:560px") && r.html.includes("width=\"100%\""));
    assert.ok(!/<script|<img|<b>आदित्य|<i>hello/i.test(r.html), "no live injected markup (hostile text appears only escaped)");
    assert.ok(!/javascript:/i.test(r.html), "no javascript: links");
    const benign = renderEmail(t, { giftName: "Our trip", name: "Asha", who: "Asha", answer: "yes", link: "https://tapforsurprise.com/g/abc", subject: "A note", body: "A message long enough to read as a note." });
    assert.ok(benign.text.trim().length > 20, "plain-text alternative present");
    assert.ok(!/<[a-z][^>]*>/i.test(benign.text), "plain text has no HTML markup");
    assert.ok(r.html.includes("connect@tapforsurprise.com"));
    assert.ok(!/<img\b/i.test(r.html), "no remote images (no tracking pixels)");
    const hrefs = [...r.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    for (const h of hrefs) assert.ok(/^(https:\/\/|mailto:|http:\/\/localhost)/.test(h), `link ${h}`);
  });
}

test("no template carries promotional wording", () => {
  for (const t of EMAIL_TEMPLATES) { const r = renderEmail(t, { giftName: "G" }); assert.ok(!/discount|% off|limited time|buy now|offer ends|sale/i.test(r.html), t); }
});

test("brand colour contrast meets WCAG AA (4.5:1) for text, 3:1 for the button label", () => {
  assert.ok(ratio("#241d35", "#FFF8F0") >= 4.5, "body text");
  assert.ok(ratio("#6B3657", "#FFF8F0") >= 4.5, "headings and links");
  assert.ok(ratio("#6b6478", "#FFF8F0") >= 4.5, "footer text");
  assert.ok(ratio("#FFF8F0", "#6B3657") >= 4.5, "button and banner text");
});

test("line breaks are removed from every subject (no header injection)", () => {
  const r = renderEmail("operational", HOSTILE);
  assert.ok(!/[\r\n]/.test(r.subject)); assert.ok(r.subject.startsWith("Hi"));
});
