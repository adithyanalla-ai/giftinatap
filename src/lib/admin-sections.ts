export const SECTIONS = [
  ["overview", "Overview"], ["customers", "Customers"], ["gifts", "Gifts"], ["published", "Published"], ["enquiries", "Enquiries"],
  ["notifications", "Notification outbox"], ["email", "Email delivery"], ["templates", "Catalogue"], ["packs", "Gift packs"], ["pricing", "Pricing"], ["orders", "Orders"], ["payments", "Payments"], ["refunds", "Refunds"], ["webhooks", "Webhook events"],
  ["entitlements", "Entitlements"], ["storage", "Media storage"], ["audit", "Audit logs"], ["status", "System status"], ["settings", "Settings"],
] as const;

/** Navigation groups (display only; authorisation is decided on the server per section). */
export const SECTION_GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ["Overview", ["overview"]],
  ["Customers", ["customers"]],
  ["Gifts and catalogue", ["gifts", "published", "templates", "packs", "pricing"]],
  ["Transactions", ["orders", "payments", "refunds", "webhooks", "entitlements"]],
  ["Operations", ["enquiries", "notifications", "email", "storage"]],
  ["Security", ["audit", "status", "settings"]],
];
