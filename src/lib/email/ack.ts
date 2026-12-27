import { createHash } from "node:crypto";

/** One acknowledgement per address per UTC day, however many enquiries that address is typed into. The address is hashed so the key holds no personal data. */
export const ackKey = (email: string, now: Date = new Date()) => `support_ack:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 24)}:${now.toISOString().slice(0, 10)}`;
