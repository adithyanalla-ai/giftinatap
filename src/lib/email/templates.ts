/** Branded transactional email templates. Pure functions: payload in, {subject, html, text} out. Every dynamic value is HTML-escaped. */
export type EmailTemplate = "welcome" | "gift_published" | "gift_unpublished" | "gift_republished" | "rsvp_received" | "support_ack" | "operational" | "purchase_receipt" | "refund_update";
export const EMAIL_TEMPLATES: EmailTemplate[] = ["welcome", "gift_published", "gift_unpublished", "gift_republished", "rsvp_received", "support_ack", "operational", "purchase_receipt", "refund_update"];
export interface Rendered { subject: string; html: string; text: string }
type P = Record<string, unknown>;

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const str = (p: P, k: string, d = "") => (typeof p[k] === "string" ? (p[k] as string).slice(0, 200) : d);
/** Links in emails must be https (or the local dev host) and carry no credentials. */
export const safeLink = (u: string): string | null => { try { const x = new URL(u); return (x.protocol === "https:" || (x.protocol === "http:" && x.hostname === "localhost")) && !x.username && !x.password ? x.href : null; } catch { return null; } };

const SUPPORT = "connect@tapforsurprise.com";
function shell(title: string, bodyHtml: string, cta?: { label: string; href: string }): string {
  const btn = cta && safeLink(cta.href) ? `<p style="margin:24px 0"><a href="${esc(safeLink(cta.href))}" style="background:#6B3657;color:#FFF8F0;text-decoration:none;padding:14px 26px;border-radius:999px;display:inline-block;font-weight:600">${esc(cta.label)}</a></p>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:#DCD3F5;font-family:Georgia,'Times New Roman',serif;color:#241d35">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#DCD3F5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFF8F0;border-radius:20px;overflow:hidden">
<tr><td style="background:#6B3657;padding:20px 28px;color:#FFF8F0;font-size:20px;letter-spacing:.04em">Tap For Surprise</td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6"><h1 style="margin:0 0 12px;font-size:24px;color:#6B3657;font-weight:500">${esc(title)}</h1>${bodyHtml}${btn}</td></tr>
<tr><td style="padding:16px 28px 24px;font-size:12px;color:#6b6478;border-top:1px solid #e9dff0">Questions? Write to <a href="mailto:${SUPPORT}" style="color:#6B3657">${SUPPORT}</a>. This is a service message about your Tap For Surprise account or gift.</td></tr>
</table></td></tr></table></body></html>`;
}

export function renderEmail(template: EmailTemplate, p: P): Rendered {
  const r = renderRaw(template, p);
  return { ...r, subject: r.subject.replace(/[\r\n\u2028\u2029]+/g, " ").slice(0, 200) };
}

function renderRaw(template: EmailTemplate, p: P): Rendered {
  const gift = str(p, "giftName", "your gift");
  const link = str(p, "link");
  const open = str(p, "manageUrl", "https://tapforsurprise.com/gifts?tab=published");
  switch (template) {
    case "welcome":
      return { subject: "Welcome to Tap For Surprise", html: shell("Welcome", "<p>Your account is ready. You can build a gift, save it to your account and open it on any device.</p>", { label: "Start a gift", href: str(p, "startUrl", "https://tapforsurprise.com/create") }), text: "Welcome to Tap For Surprise. Your account is ready. Start a gift: https://tapforsurprise.com/create" };
    case "gift_published":
    case "gift_republished": {
      const again = template === "gift_republished";
      return { subject: again ? `“${gift}” is live again` : `“${gift}” is published`, html: shell(again ? "Your gift is live again" : "Your gift is published", `<p>“${esc(gift)}” ${again ? "is online again on the same link" : "now has its link"}.</p><p>Anyone who has the link can open it, so share it only with the people you mean to. Nothing has been sent for you.</p>${safeLink(link) ? `<p style="word-break:break-all"><a href="${esc(safeLink(link))}" style="color:#6B3657">${esc(link)}</a></p>` : ""}`, { label: "Manage your gifts", href: open }), text: `“${gift}” ${again ? "is live again" : "is published"}.\nLink: ${link}\nAnyone with the link can open it. Manage: ${open}` };
    }
    case "gift_unpublished":
      return { subject: `“${gift}” is unpublished`, html: shell("Your gift is switched off", `<p>The link for “${esc(gift)}” no longer shows the gift or its media. You can republish it later on the same link.</p>`, { label: "Open My gifts", href: open }), text: `The link for “${gift}” is switched off. Republish any time: ${open}` };
    case "rsvp_received": {
      const who = str(p, "guestName", "A guest"), ans = str(p, "answer"), n = typeof p.guests === "number" ? p.guests : 1;
      return { subject: `New reply on “${gift}”`, html: shell("You have a new reply", `<p><strong>${esc(who)}</strong> replied <strong>${esc(ans)}</strong> for ${esc(n)} guest${n === 1 ? "" : "s"} on “${esc(gift)}”.</p>`, { label: "See all replies", href: open }), text: `${who} replied ${ans} for ${n} guest(s) on “${gift}”. See replies: ${open}` };
    }
    case "support_ack":
      return { subject: "We received your message", html: shell("Thank you, we have it", "<p>Your message reached the Tap For Surprise team. We will reply to this email address. You do not need to send it again.</p>"), text: "Your message reached the Tap For Surprise team. We will reply to this address." };
    case "purchase_receipt": {
      const product = str(p, "productName", "your purchase"), ref = str(p, "orderRef"), pay = str(p, "paymentRef");
      const paise = typeof p.amountPaise === "number" && Number.isFinite(p.amountPaise) ? p.amountPaise : null;
      const amount = paise === null ? "" : `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0 })}`;
      const test = p.isTest === true ? "<p><strong>Test mode payment: no real money was charged and this is not a commercial purchase.</strong></p>" : "";
      const pack = p.pack === true;
      return {
        subject: p.isTest === true ? `[Test] Payment received for ${product}` : `Payment received for ${product}`,
        html: shell("Thank you, payment received", `${test}<p>We have received your payment for <strong>${esc(product)}</strong>${amount ? ` (${esc(amount)})` : ""}. ${pack ? "Your three gift credits are ready in your account." : "Your publish credit is ready in your account."}</p><p style="font-size:14px;color:#6b6478">Order reference ${esc(ref)}${pay ? ` · Payment ${esc(pay)}` : ""}. This message is your payment confirmation, not a tax invoice. Your receipt is available from your account.</p>`, { label: "Open my orders", href: "https://tapforsurprise.com/orders" }),
        text: `${p.isTest === true ? "TEST MODE: no real money was charged.\n" : ""}Payment received for ${product}${amount ? ` (${amount})` : ""}. Order reference ${ref}. This is a payment confirmation, not a tax invoice. See your orders: https://tapforsurprise.com/orders`,
      };
    }
    case "refund_update": {
      const ref = str(p, "orderRef");
      const paise = typeof p.amountPaise === "number" && Number.isFinite(p.amountPaise) ? p.amountPaise : null;
      const amount = paise === null ? "" : `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0 })}`;
      return {
        subject: p.isTest === true ? "[Test] Your refund has been processed" : "Your refund has been processed",
        html: shell("Your refund has been processed", `${p.isTest === true ? "<p><strong>Test mode: no real money moved.</strong></p>" : ""}<p>${amount ? `A refund of <strong>${esc(amount)}</strong> ` : "A refund "}for order ${esc(ref)} has been processed. Your bank or payment provider decides when it appears on your statement.</p>`, { label: "Open my orders", href: "https://tapforsurprise.com/orders" }),
        text: `A refund${amount ? ` of ${amount}` : ""} for order ${ref} has been processed. Your bank decides when it appears on your statement.`,
      };
    }
    case "operational":
      return { subject: str(p, "subject", "A note about your account"), html: shell(str(p, "subject", "A note about your account"), `<p>${esc(str(p, "body"))}</p>`), text: str(p, "body") };
  }
}
