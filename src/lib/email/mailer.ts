import nodemailer from "nodemailer";

/**
 * Server-side SMTP delivery. Disabled by default. Credentials come ONLY from environment variables (never from source, the database or
 * the browser): EMAIL_ENABLED, EMAIL_DRY_RUN, EMAIL_FROM, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE.
 */
export interface MailerConfig { mode: "off" | "dry-run" | "smtp"; reason?: string }
export function mailerMode(env: Record<string, string | undefined> = process.env): MailerConfig {
  if (env.EMAIL_ENABLED !== "true") return { mode: "off", reason: "EMAIL_ENABLED is not 'true'" };
  if (env.EMAIL_DRY_RUN === "true") return { mode: "dry-run" };
  const need = missingSmtp(env);
  return need.length ? { mode: "off", reason: `missing ${need.join(", ")}` } : { mode: "smtp" };
}
/** Names (never values) of the SMTP settings that are not set. */
export const missingSmtp = (env: Record<string, string | undefined> = process.env) => ["EMAIL_FROM", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].filter((k) => !env[k]);

/**
 * What we KNOW after an attempt. This is deliberately more careful than "ok / not ok":
 *  accepted  the mail server took the message and gave a message id (still NOT proof that it reached a mailbox)
 *  rejected  the server permanently refused it (a 5xx answer): never retried
 *  failed    nothing was transferred (could not connect, could not log in, a 4xx answer): safe to retry later
 *  uncertain the connection broke at a point where the server may or may not have accepted the message: NEVER retried automatically
 */
export type SendOutcome = "accepted" | "rejected" | "failed" | "uncertain";
export type SendResult =
  | { ok: true; providerId: string; outcome?: "accepted"; accepted?: string[]; rejected?: string[]; response?: string }
  | { ok: false; error: string; outcome?: Exclude<SendOutcome, "accepted">; permanent?: boolean; rejected?: string[]; response?: string };
export interface Message { to: string; subject: string; html: string; text: string }
export type Sender = (m: Message) => Promise<SendResult>;

export const maskEmail = (a: string) => {
  const [l = "", d = ""] = a.split("@"); const dot = d.lastIndexOf(".");
  return l && d && dot > 0 ? `${l[0]}***@${d[0]}***.${d.slice(dot + 1)}` : "***";
};
/** Server text safe to store and show: addresses masked, long opaque strings (possible tokens) removed, length capped. */
export const sanitiseSmtpText = (t: unknown): string =>
  String(t ?? "").replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (m) => maskEmail(m)).replace(/[A-Za-z0-9+/=_-]{24,}/g, "[removed]").replace(/\s+/g, " ").trim().slice(0, 200);

/** Decides what a failed attempt means. When in doubt the answer is "uncertain", because a duplicate message is worse than a late one. */
export function classifySmtpError(e: unknown): { outcome: Exclude<SendOutcome, "accepted">; error: string; response: string } {
  const x = (e ?? {}) as { code?: string; command?: string; responseCode?: number; response?: string };
  const rc = typeof x.responseCode === "number" ? x.responseCode : undefined;
  const response = sanitiseSmtpText(x.response);
  const label = `smtp ${rc ?? x.code ?? "error"}${x.command ? ` at ${String(x.command).slice(0, 20)}` : ""}`;
  const beforeData = ["CONN", "EHLO", "HELO", "STARTTLS", "AUTH PLAIN", "AUTH LOGIN", "AUTH XOAUTH2", "MAIL FROM", "RCPT TO"].includes(String(x.command));
  if (rc !== undefined && rc >= 500 && rc < 600 && rc !== 503) return { outcome: "rejected", error: label, response };
  if (rc !== undefined && rc >= 400 && rc < 500) return { outcome: "failed", error: label, response };
  if (x.code === "EAUTH" || x.code === "EDNS" || x.code === "ECONNREFUSED" || x.code === "ENOTFOUND" || x.code === "EENVELOPE") return { outcome: "failed", error: label, response };
  if ((x.code === "ECONNECTION" || x.code === "ETIMEDOUT" || x.code === "ESOCKET") && beforeData) return { outcome: "failed", error: label, response };
  return { outcome: "uncertain", error: label, response };
}

const transport = (env: Record<string, string | undefined>) => nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT), secure: env.SMTP_SECURE === "true" || env.SMTP_PORT === "465", auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });

/** Builds the real SMTP sender. A message counts as accepted only when the server ACCEPTS it and returns a message id. */
export function smtpSender(env: Record<string, string | undefined> = process.env): Sender {
  const t = transport(env);
  return async (m) => {
    try {
      const r = await t.sendMail({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, html: m.html, text: m.text });
      const accepted = (r.accepted ?? []).map((a) => maskEmail(String(a))); const rejected = (r.rejected ?? []).map((a) => maskEmail(String(a)));
      if (!r.messageId || !accepted.length) return { ok: false, outcome: rejected.length ? "rejected" : "uncertain", error: rejected.length ? "recipient rejected" : "no acceptance evidence", rejected, response: sanitiseSmtpText(r.response), permanent: rejected.length > 0 };
      return { ok: true, providerId: r.messageId, outcome: "accepted", accepted, rejected, response: sanitiseSmtpText(r.response) };
    } catch (e) {
      const c = classifySmtpError(e);
      return { ok: false, outcome: c.outcome, error: c.error, response: c.response, permanent: c.outcome === "rejected" };
    }
  };
}

/** Opens a connection and authenticates WITHOUT sending anything. "SMTP connection verified" is exactly this and no more. */
export async function verifySmtp(env: Record<string, string | undefined> = process.env): Promise<{ ok: boolean; error?: string }> {
  if (missingSmtp(env).length) return { ok: false, error: `missing ${missingSmtp(env).join(", ")}` };
  try { await transport(env).verify(); return { ok: true }; } catch (e) { return { ok: false, error: classifySmtpError(e).error }; }
}
