"use client";

import Link from "next/link";
import { useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AuthUnavailableError, authService, validateEmail, validatePassword } from "@/lib/auth";
import { unavailableCopy } from "@/lib/config";
import { listDrafts, deleteDraft } from "@/lib/storage/drafts";

export type AuthMode = "sign-in" | "sign-up" | "verify-email" | "forgot-password" | "reset-password";
const COPY: Record<AuthMode, { title: string; lead: string; cta: string }> = {
  "sign-in": { title: "Sign in", lead: "Open your saved gifts on any device.", cta: "Sign in" },
  "sign-up": { title: "Create your account", lead: "Keep your gifts, orders and share links in one place.", cta: "Create account" },
  "verify-email": { title: "Verify your email", lead: "We will send a confirmation link to the address you signed up with.", cta: "Resend verification email" },
  "forgot-password": { title: "Forgot your password?", lead: "Enter your email and we will send a reset link.", cta: "Send reset link" },
  "reset-password": { title: "Choose a new password", lead: "Use at least 10 characters.", cta: "Update password" },
};

/**
 * Real validation, honest outcome. While accounts are not configured, submitting validates and then says so:
 * it never pretends to sign anyone in, and no password is ever kept anywhere (state lives only inside this form).
 */
export function AuthForm({ mode }: { mode: AuthMode }) {
  const c = COPY[mode];
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [result, setResult] = useState<null | { ok: boolean; text: string }>(null);
  const [busy, setBusy] = useState(false);
  const needsEmail = mode !== "reset-password";
  const needsPw = mode === "sign-in" || mode === "sign-up" || mode === "reset-password";
  const available = authService.available();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (needsEmail) { const m = validateEmail(email); if (m) er.email = m; }
    if (needsPw) { const m = mode === "sign-in" ? (pw ? null : "Enter your password.") : validatePassword(pw); if (m) er.pw = m; }
    if (mode === "sign-up" || mode === "reset-password") if (pw !== pw2) er.pw2 = "The two passwords do not match.";
    setErr(er); setResult(null);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      if (mode === "sign-in") await authService.signIn(email, pw);
      else if (mode === "sign-up") await authService.signUp(email, pw);
      else if (mode === "verify-email") await authService.resendVerification(email);
      else if (mode === "forgot-password") await authService.requestPasswordReset(email);
      else await authService.updatePassword(pw);
      setResult({ ok: true, text: "Done." });
    } catch (x) {
      setResult({ ok: false, text: x instanceof AuthUnavailableError ? unavailableCopy("auth") : "Something went wrong. Please try again." });
    } finally { setPw(""); setPw2(""); setBusy(false); }
  };

  const input = "w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base focus:border-plum focus:outline-none aria-[invalid=true]:border-red-500";
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-4xl font-medium text-midnight">{c.title}</h1>
      <p className="mt-2 text-charcoal/75">{c.lead}</p>
      {!available && <div className="mt-5"><Notice title="Accounts are not switched on yet">{unavailableCopy("auth")}</Notice></div>}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {needsEmail && (
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
            <input id="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err.email} aria-describedby={err.email ? "email-e" : undefined} className={input} />
            {err.email && <p id="email-e" role="alert" className="mt-1 text-sm text-red-600">{err.email}</p>}
          </div>
        )}
        {needsPw && (
          <div>
            <label htmlFor="pw" className="mb-1 block text-sm font-medium">{mode === "reset-password" ? "New password" : "Password"}</label>
            <input id="pw" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={!!err.pw} aria-describedby={err.pw ? "pw-e" : undefined} className={input} />
            {err.pw && <p id="pw-e" role="alert" className="mt-1 text-sm text-red-600">{err.pw}</p>}
          </div>
        )}
        {(mode === "sign-up" || mode === "reset-password") && (
          <div>
            <label htmlFor="pw2" className="mb-1 block text-sm font-medium">Confirm password</label>
            <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} aria-invalid={!!err.pw2} aria-describedby={err.pw2 ? "pw2-e" : undefined} className={input} />
            {err.pw2 && <p id="pw2-e" role="alert" className="mt-1 text-sm text-red-600">{err.pw2}</p>}
          </div>
        )}
        <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? "Please wait…" : c.cta}</button>
        {result && <p role={result.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-sm ${result.ok ? "bg-lavender/40" : "bg-red-50 text-red-700"}`}>{result.text}</p>}
      </form>
      <p className="mt-6 text-sm text-charcoal/70">
        {mode === "sign-in" && <><Link href="/account/forgot-password" className="text-plum underline">Forgot your password?</Link> · <Link href="/account/sign-up" className="text-plum underline">Create an account</Link></>}
        {mode === "sign-up" && <>Already have an account? <Link href="/account/sign-in" className="text-plum underline">Sign in</Link></>}
        {(mode === "forgot-password" || mode === "verify-email" || mode === "reset-password") && <Link href="/account/sign-in" className="text-plum underline">Back to sign in</Link>}
      </p>
      <p className="mt-4 text-xs text-charcoal/55">Your drafts stay on this device whether or not you have an account.</p>
    </div>
  );
}

export function AccountSettings() {
  const [dlg, setDlg] = useState<null | "delete" | "clear">(null);
  const [msg, setMsg] = useState("");
  const available = authService.available();
  return (
    <div>
      <h1 className="text-4xl font-medium text-midnight">Account settings</h1>
      {!available && <div className="mt-5"><Notice title="You are not signed in">{unavailableCopy("auth")}</Notice></div>}
      <section className="mt-8 rounded-3xl border border-plum/15 bg-white p-6" aria-labelledby="acc-h">
        <h2 id="acc-h" className="text-xl font-medium">Account</h2>
        <p className="mt-1 text-sm text-charcoal/70">Email, password and sign out are managed here once accounts are on.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" disabled className="btn btn-ghost !min-h-11 text-sm opacity-50">Change password</button>
          <button type="button" disabled className="btn btn-ghost !min-h-11 text-sm opacity-50">Sign out</button>
          <button type="button" disabled={!available} onClick={() => setDlg("delete")} className="btn btn-ghost !min-h-11 text-sm !text-[#9b2c3f] disabled:opacity-50">Delete account</button>
        </div>
      </section>
      <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-6" aria-labelledby="dev-h">
        <h2 id="dev-h" className="text-xl font-medium">Data on this device</h2>
        <p className="mt-1 text-sm text-charcoal/70">Drafts and photographs saved by this browser. You can remove them at any time.</p>
        <button type="button" onClick={() => setDlg("clear")} className="btn btn-ghost mt-4 !min-h-11 text-sm">Remove all drafts from this device</button>
        {msg && <p role="status" className="mt-3 text-sm text-plum">{msg}</p>}
      </section>
      <p className="mt-6 text-sm text-charcoal/70">See <Link href="/data-deletion" className="text-plum underline">account and data deletion</Link> for how deletion works.</p>
      <ConfirmDialog open={dlg === "delete"} title="Delete your account?" body="This will permanently remove your account and its gifts. This cannot be undone." confirmLabel="Delete account" danger onCancel={() => setDlg(null)} onConfirm={() => { setDlg(null); setMsg(unavailableCopy("auth")); }} />
      <ConfirmDialog open={dlg === "clear"} title="Remove all drafts from this device?" body="Every draft and its photographs saved in this browser will be removed. This cannot be undone." confirmLabel="Remove everything" danger onCancel={() => setDlg(null)} onConfirm={async () => { const all = listDrafts(); await Promise.all(all.map((d) => deleteDraft(d.id))); setDlg(null); setMsg(`Removed ${all.length} draft${all.length === 1 ? "" : "s"} from this device.`); }} />
    </div>
  );
}
