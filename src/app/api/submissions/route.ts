import { randomUUID } from "node:crypto";
import { json, readJson } from "@/lib/server/http";
import { validateSubmission, resolveProduct } from "@/lib/submissions/model";
import { buildPayload, deliverToFormspree } from "@/lib/submissions/formspree";
import { previousResult, rateLimited, remember } from "@/lib/submissions/guard";
import { getSubmissionRepository } from "@/lib/submissions/repository";
import { getOutboxStore, processOutbox } from "@/lib/submissions/outbox";

export const runtime = "nodejs";

// Test hook only: lets automated tests substitute a mocked provider. Never reachable in production builds.
type Hook = { fetchImpl?: typeof fetch; timeoutMs?: number };
const hook = (): Hook => (process.env.NODE_ENV !== "production" || process.env.DEMO_FIXTURES === "true" ? ((globalThis as { __giatSubmissionHook?: Hook }).__giatSubmissionHook ?? {}) : {});

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return json({ ok: false, code: "rate_limited", message: "You have sent several enquiries in a short time. Please wait a few minutes and try again." }, 429);
  const body = await readJson(req, 8_192);
  if (!body) return json({ ok: false, code: "bad_request", message: "We couldn't read that request." }, 400);
  const v = validateSubmission(body);
  if (!v.ok) return json({ ok: false, code: "invalid", message: "Please check the highlighted fields.", errors: v.errors }, 422);
  const input = v.value;
  // Spam: bots fill the hidden field. Pretend success without delivering anything.
  if (input.website) return json({ ok: true, id: randomUUID(), received: true });
  const prior = previousResult(input.requestKey);
  if (prior) return json(prior as object, 200);

  const id = randomUUID();
  const receivedAt = new Date().toISOString();
  const product = resolveProduct(input);
  const repo = getSubmissionRepository();
  const created = await repo.create({ id, input, product, receivedAt });
  const h = hook();
  if (repo.mode === "supabase+formspree") {
    // The enquiry is stored and queued. Delivery is attempted straight away, and the scheduled worker retries anything that fails,
    // so a provider outage never loses the enquiry. "received" means stored, not "the mailbox has it".
    const store = getOutboxStore();
    if (store) { try { await processOutbox(store, (p) => deliverToFormspree(p, { fetchImpl: h.fetchImpl, timeoutMs: h.timeoutMs }), `inline-${created.id.slice(0, 8)}`, 5); } catch { /* the worker will retry */ } }
    const ok = { ok: true, id: created.id, received: true };
    remember(input.requestKey, ok);
    return json(ok);
  }
  const result = await deliverToFormspree(buildPayload(created.id, input, product, receivedAt), { fetchImpl: h.fetchImpl, timeoutMs: h.timeoutMs });
  await repo.recordDelivery(created.id, result);

  if (result.status === "accepted") {
    const ok = { ok: true, id: created.id, received: true };
    remember(input.requestKey, ok);
    return json(ok);
  }
  if (result.status === "rate_limited") return json({ ok: false, code: "provider_rate_limited", message: "Our enquiry service is busy. Please try again in a few minutes." }, 429);
  if (result.status === "invalid") return json({ ok: false, code: "provider_rejected", message: "The enquiry service couldn't accept that. Please check your details and try again." }, 422);
  if (result.status === "timeout") return json({ ok: false, code: "uncertain", message: "We didn't get a confirmation in time. Your enquiry may or may not have arrived, so please check before sending it again, or contact us another way." }, 504);
  return json({ ok: false, code: "unavailable", message: "We couldn't deliver your enquiry just now. Nothing was lost on your side; please try again shortly." }, 502);
}
