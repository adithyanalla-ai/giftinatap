# Razorpay hand-off (deferred by instruction)

Payments remain **unavailable by design**. No payment is simulated in production paths and no entitlement is granted without an authorised capture.

State of the code: `src/lib/server/payments.ts` is the provider seam; `docs/razorpay-setup.md` and `docs/backend-contract.md` describe the order/webhook contract; `/demo/checkout` and `/demo/orders` are clearly labelled fixtures behind `DEMO_FIXTURES`.

What the owner must supply: Razorpay Key ID and Secret, a webhook secret, the live webhook URL, and an approved refund policy text. Then: set `RAZORPAY_*` and `NEXT_PUBLIC_PAYMENTS_ENABLED=true`, verify signature checks against Razorpay's test mode, run an owner-approved test purchase, and only then enable live keys.
