"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PAY_STORE, createOrder, loadCheckout, openCheckout, orderStatus, verifyPayment, type PayState } from "@/lib/commerce/purchase";

const POLL_MS = 4000, POLL_MAX = 15;
/**
 * One purchase of one product. Success is only ever set from a SERVER answer (verify or order status), never from the Razorpay browser callback alone.
 * A dismissed window is "cancelled", not "failed". Repeat presses while a step is running are ignored. A refresh during verification resumes from the server.
 */
export function usePurchase(productId: string, enabled: boolean) {
  const [state, setState] = useState<PayState>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [mode, setMode] = useState<"test" | "live" | null>(null);
  const busy = useRef(false), lastFailure = useRef<string | null>(null), polls = useRef(0);
  const key = PAY_STORE + productId;
  const remember = useCallback((id: string | null) => { try { if (id) sessionStorage.setItem(key, id); else sessionStorage.removeItem(key); } catch { /* private mode */ } }, [key]);

  const apply = useCallback((st: Awaited<ReturnType<typeof orderStatus>>, finalise: boolean): boolean => {
    if (!st.ok) return false;
    setMode(st.order.is_test ? "test" : "live");
    if (st.order.payment_status === "paid" && st.order.fulfilment_state === "fulfilled") { setState("success"); setMessage(null); remember(null); return true; }
    if (st.order.payment_status === "paid") { setState("pending"); setMessage("Your payment is confirmed. We are preparing your gift credits."); return false; }
    if (st.order.payment_status === "refunded") { setState("idle"); remember(null); return true; }
    if (finalise) setState("idle");
    return false;
  }, [remember]);

  useEffect(() => { // resume after a refresh or a closed tab
    if (!enabled) return;
    let id: string | null = null; try { id = sessionStorage.getItem(key); } catch { /* ignore */ }
    if (!id) return;
    setOrderId(id);
    orderStatus(id, true).then((st) => { if (!st.ok) { if (st.status === 404) remember(null); return; } apply(st, false); });
  }, [enabled, key, apply, remember]);

  useEffect(() => { // delayed confirmation: ask the server to check with the provider, a few times, then hand over to a manual button
    if (state !== "pending" || !orderId) return;
    polls.current = 0;
    const t = setInterval(async () => {
      if (++polls.current > POLL_MAX) return clearInterval(t);
      const st = await orderStatus(orderId, true); if (st.ok && apply(st, false)) clearInterval(t);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [state, orderId, apply]);

  const check = useCallback(async () => {
    if (!orderId) return;
    setMessage("Checking with the payment provider…");
    const st = await orderStatus(orderId, true);
    if (!st.ok) { setMessage(st.code === "rate_limited" ? st.message : "We couldn't check just now. Your payment is safe; try again in a moment."); return; }
    if (!apply(st, false)) setMessage(st.order.payment_status === "paid" ? "Your payment is confirmed. We are preparing your gift credits." : "No completed payment found yet. If you were charged, it will show here shortly.");
  }, [orderId, apply]);

  const pay = useCallback(async () => {
    if (!enabled || busy.current) return;
    busy.current = true; lastFailure.current = null; setMessage(null); setState("preparing");
    const release = () => { busy.current = false; };
    const o = await createOrder(productId);
    if (!o.ok) {
      release();
      if (o.status === 401) { setState("signed_out"); return; }
      if (o.code === "payments_unavailable") { setState("unavailable"); setMessage(o.message); return; }
      if (o.code === "payment_pending_confirmation") { setState("pending"); setMessage(o.message); return; }
      setState("failed"); setMessage(o.message); return;
    }
    setOrderId(o.orderId); setMode(o.mode); remember(o.orderId);
    if (o.alreadyPaid) { release(); const st = await orderStatus(o.orderId, true); if (!apply(st, false)) setState("pending"); return; }
    setState("opening");
    try { await loadCheckout(); } catch { release(); setState("failed"); setMessage("We couldn't open the secure payment window. Please check your connection or disable content blockers for this page, then try again. You have not been charged."); return; }
    try {
      openCheckout(o, {
        onPaid: async (r) => {
          setState("verifying"); setMessage("Confirming your payment with the server. Please keep this page open.");
          const v = await verifyPayment({ orderId: o.orderId, ...r });
          release();
          if (!v.ok) { if (v.status === 0 || v.status >= 500) { setState("pending"); setMessage("We couldn't confirm yet. If you were charged, your order will update shortly."); } else { setState("failed"); setMessage(v.message); } return; }
          if (v.state === "fulfilled") { setState("success"); setMessage(null); remember(null); }
          else if (v.state === "failed") { setState("failed"); setMessage("The payment did not go through. You were not charged for a failed attempt."); }
          else { setState("pending"); setMessage("Your payment is being confirmed. This usually takes a few seconds."); }
        },
        onDismiss: () => { setState((s) => { if (s === "verifying" || s === "success" || s === "pending") return s; release(); if (lastFailure.current) { setMessage(lastFailure.current); return "failed"; } setMessage("Payment cancelled. You have not been charged. Your draft is safe."); return "cancelled"; });
          // a window closed right after paying (or a lost callback) must not look like a cancellation: ask the server what really happened
          void orderStatus(o.orderId, true).then((st) => { if (st.ok && st.order.payment_status === "paid") apply(st, false); });
        },
        onFailed: (m) => { lastFailure.current = m; },
      });
      setState("in_progress");
    } catch { release(); setState("failed"); setMessage("We couldn't open the secure payment window. You have not been charged."); }
  }, [enabled, productId, apply, remember]);

  return { state, message, orderId, mode, pay, check };
}
