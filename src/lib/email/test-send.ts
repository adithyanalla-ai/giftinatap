import { EMAIL_TEMPLATES, renderEmail, type EmailTemplate } from "./templates";
import { missingSmtp, type SendResult, type Sender } from "./mailer";

/**
 * The restricted, owner-approved test send. Disabled unless EMAIL_TEST_ENABLED=true. It can only ever send ONE selected outbox row, and only
 * to the single approved recipient address (EMAIL_TEST_RECIPIENT, from the server's own environment, never from the browser). The regular
 * worker stays in dry-run: this path does not change EMAIL_DRY_RUN and does not touch any other row.
 */
export interface TestConfig { enabled: boolean; recipient: string; smtpMissing: string[]; ready: boolean; why?: string }
export function testConfig(env: Record<string, string | undefined> = process.env): TestConfig {
  const enabled = env.EMAIL_TEST_ENABLED === "true";
  const recipient = (env.EMAIL_TEST_RECIPIENT ?? "").trim();
  const smtpMissing = missingSmtp(env);
  const validRecipient = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(recipient);
  const why = !enabled ? "EMAIL_TEST_ENABLED is not 'true'" : !validRecipient ? "EMAIL_TEST_RECIPIENT is not set to a single valid address" : smtpMissing.length ? `missing ${smtpMissing.join(", ")}` : undefined;
  return { enabled, recipient, smtpMissing, ready: !why, ...(why ? { why } : {}) };
}

export interface ClaimedRow { id: string; template: string; to_email: string; payload: Record<string, unknown>; attempts: number }
export interface TestDeps {
  claim(id: string, confirmation: string, actor: string, allowed: string): Promise<ClaimedRow | null>;
  record(id: string, r: SendResult): Promise<void>;
  send: Sender;
}
export type TestResult =
  | { state: "blocked"; why: string }
  | { state: "not_claimed" }
  | { state: "done"; outcome: "accepted" | "rejected" | "failed" | "uncertain"; providerId?: string };

export async function runTestSend(deps: TestDeps, cfg: TestConfig, a: { id: string; confirmation: string; actor: string }): Promise<TestResult> {
  if (!cfg.ready) return { state: "blocked", why: cfg.why ?? "not ready" };
  const row = await deps.claim(a.id, a.confirmation, a.actor, cfg.recipient);
  if (!row) return { state: "not_claimed" };                                       // expired, already used, someone else's, recipient changed, or another worker holds it
  // Belt and braces: even though the database already compared, the address is compared again here before anything leaves the server.
  if (row.to_email.trim().toLowerCase() !== cfg.recipient.toLowerCase()) { await deps.record(row.id, { ok: false, outcome: "failed", error: "recipient mismatch" }); return { state: "done", outcome: "failed" }; }
  if (!EMAIL_TEMPLATES.includes(row.template as EmailTemplate)) { await deps.record(row.id, { ok: false, outcome: "failed", error: "unknown template" }); return { state: "done", outcome: "failed" }; }
  let msg;
  try { msg = renderEmail(row.template as EmailTemplate, row.payload ?? {}); } catch { await deps.record(row.id, { ok: false, outcome: "failed", error: "render failed" }); return { state: "done", outcome: "failed" }; }
  let res: SendResult;
  try { res = await deps.send({ to: row.to_email, ...msg }); } catch { res = { ok: false, outcome: "uncertain", error: "sender threw" }; }   // unknown state after a throw: never assume it was not sent
  await deps.record(row.id, res);
  return { state: "done", outcome: res.ok ? "accepted" : (res.outcome ?? "failed"), ...(res.ok ? { providerId: res.providerId } : {}) };
}
