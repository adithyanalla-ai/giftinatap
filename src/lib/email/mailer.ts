import nodemailer from "nodemailer";

/**
 * Server-side SMTP delivery. Disabled by default. Credentials come ONLY from environment variables (never from source, the database or
 * the browser): EMAIL_ENABLED, EMAIL_DRY_RUN, EMAIL_FROM, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE.
 */
export interface MailerConfig { mode: "off" | "dry-run" | "smtp"; reason?: string }
export function mailerMode(env: Record<string, string | undefined> = process.env): MailerConfig {
  if (env.EMAIL_ENABLED !== "true") return { mode: "off", reason: "EMAIL_ENABLED is not 'true'" };
  if (env.EMAIL_DRY_RUN === "true") return { mode: "dry-run" };
  const need = ["EMAIL_FROM", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].filter((k) => !env[k]);
  return need.length ? { mode: "off", reason: `missing ${need.join(", ")}` } : { mode: "smtp" };
}
export type SendResult = { ok: true; providerId: string } | { ok: false; error: string; permanent: boolean };
export interface Message { to: string; subject: string; html: string; text: string }
export type Sender = (m: Message) => Promise<SendResult>;

/** Builds the real SMTP sender. A message counts as delivered to the provider only when the server ACCEPTS it and returns a message id. */
export function smtpSender(env: Record<string, string | undefined> = process.env): Sender {
  const t = nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT), secure: env.SMTP_SECURE === "true" || env.SMTP_PORT === "465", auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 10_000, socketTimeout: 15_000 });
  return async (m) => {
    try {
      const r = await t.sendMail({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, html: m.html, text: m.text });
      if (!r.messageId || !r.accepted?.length) return { ok: false, error: "provider did not accept the message", permanent: false };
      return { ok: true, providerId: r.messageId };
    } catch (e) {
      const code = (e as { responseCode?: number }).responseCode;
      return { ok: false, error: `smtp ${code ?? "error"}`.slice(0, 120), permanent: typeof code === "number" && code >= 500 && code < 600 && code !== 503 };
    }
  };
}
