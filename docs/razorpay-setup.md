# Razorpay setup (not yet done)

No keys are in the repo and no checkout is wired. Amounts are integer paise and the server is authoritative.

1. Create a Razorpay account and complete its verification (owner task). Use **test mode** first.
2. Env (server only): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Public: `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `NEXT_PUBLIC_PAYMENTS_ENABLED=true`. Test and live keys must never be mixed; `serverEnv` derives the mode from the key prefix.
3. Prices live in `src/lib/catalog/prices.ts` (integer paise, single source) and pack prices in `src/lib/catalog/packs.ts`. The server must resolve price from these via `quoteForProduct`, never from the client. Tax treatment stays configurable (`NEXT_PUBLIC_TAX_NOTE`).
4. `/api/orders` (POST): authenticate, load the draft/gift, compute the quote, create a Razorpay order with an idempotency key, store an `orders` row (`created`). Return only order id, amount and key id.
5. Client opens Razorpay Checkout (hosted fields; the app never collects card or UPI details). The success callback only moves the UI to "verifying".
6. `/api/payments/verify` (POST): verify `HMAC_SHA256(order_id|payment_id, key_secret)` with `timingSafeEqual` (`verifyPaymentSignature`, implemented and unit-tested), then mark the order `paid`.
7. `/api/webhooks/razorpay`: configure the webhook URL in the dashboard for `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`. The route reads the raw body and verifies `X-Razorpay-Signature` (`verifyWebhookSignature`). Store each event once, keyed on `razorpay_event_id`, so replays are no-ops. The webhook is the source of truth; publish the gift only from a verified paid order.
8. Reconciliation: a periodic job compares `orders` with Razorpay's payments list and flags mismatches in the admin Payments view.
9. Validate end to end with test cards in test mode before switching to live keys.
