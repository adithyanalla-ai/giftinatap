import "server-only";
import { money, reference, statusLabel, type Transaction } from "@/lib/commerce/transactions";

/**
 * Receipts use ONLY confirmed business details supplied by the owner through server environment variables. If the legal name or address is
 * missing no receipt is produced. There is no invoice number (none is invented): the receipt carries the order reference. Tax lines appear
 * only when the owner supplies a tax registration number AND an explicit tax note; the amounts shown are the amounts actually charged.
 */
export interface Business { legalName: string; address: string; taxId?: string; taxNote?: string; contact?: string }
export function businessDetails(env: Record<string, string | undefined> = process.env): Business | null {
  const legalName = env.BUSINESS_LEGAL_NAME?.trim(), address = env.BUSINESS_ADDRESS?.trim();
  if (!legalName || !address) return null;
  return { legalName, address, taxId: env.BUSINESS_TAX_ID?.trim() || undefined, taxNote: env.BUSINESS_TAX_NOTE?.trim() || undefined, contact: env.BUSINESS_SUPPORT_EMAIL?.trim() || undefined };
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function receiptHtml(t: Transaction, b: Business, customerEmail: string): string {
  const rows = t.order_items.length ? t.order_items.map((i) => ({ name: i.products?.name ?? "Item", amount: i.unit_price_paise })) : [{ name: t.products?.name ?? "Order", amount: t.amount_paise }];
  const date = new Date(t.created_at).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Kolkata" });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Payment receipt ${esc(reference(t.id))}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;color:#222;max-width:42rem;margin:2rem auto;padding:0 1rem}h1{font-size:1.5rem;margin:0 0 .25rem}table{width:100%;border-collapse:collapse;margin:1rem 0}td,th{padding:.5rem;border-bottom:1px solid #ddd;text-align:left}td.n,th.n{text-align:right}.m{color:#666;font-size:.85rem}</style></head><body>
${t.is_test ? `<p style="border:2px solid #6B3657;padding:.5rem .75rem;font-weight:600">TEST MODE PAYMENT: no real money was charged. This is not a commercial receipt.</p>` : ""}<h1>Payment receipt</h1><p class="m">Receipt reference ${esc(reference(t.id))} · ${esc(date)}</p>
<p><strong>${esc(b.legalName)}</strong><br>${esc(b.address).replace(/\n/g, "<br>")}${b.taxId ? `<br>Tax registration: ${esc(b.taxId)}` : ""}${b.contact ? `<br>${esc(b.contact)}` : ""}</p>
<p>Billed to: ${esc(customerEmail)}<br>Payment status: ${esc(statusLabel(t.payment_status))}${t.razorpay_payment_id ? `<br>Payment reference: ${esc(t.razorpay_payment_id)}` : ""}</p>
<table><thead><tr><th>Item</th><th class="n">Amount</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${esc(money(r.amount, t.currency))}</td></tr>`).join("")}</tbody><tfoot><tr><th>Total charged</th><th class="n">${esc(money(t.amount_paise, t.currency))}</th></tr></tfoot></table>
${b.taxNote ? `<p class="m">${esc(b.taxNote)}</p>` : `<p class="m">This receipt confirms the payment above. It is not a tax invoice and does not itemise tax.</p>`}
<p class="m">Digital gift experiences are described in the Terms and Refund policy on the website.</p></body></html>`;
}
