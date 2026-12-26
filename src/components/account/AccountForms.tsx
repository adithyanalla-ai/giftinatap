"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DeleteAccountPanel } from "./DeleteAccountPanel";
import { AuthFailure, AuthUnavailableError, authService, validateEmail, validatePassword, type Session } from "@/lib/auth";
import { publicCapabilities, unavailableCopy } from "@/lib/config";
import { browserSupabase } from "@/lib/supabase/browser";
import { safeNext } from "@/lib/supabase/redirect";
import { listDrafts, deleteDraft } from "@/lib/storage/drafts";
import { CloudImport } from "@/components/account/CloudImport";
import { useAccount, initialsOf, markNewLogin } from "@/components/account/AccountProvider";
import { Avatar } from "@/components/account/AccountMenu";
import { brand } from "@/lib/brand";

export type AuthMode = "sign-in" | "sign-up" | "verify-email" | "forgot-password" | "reset-password";
const COPY: Record<AuthMode, { title: string; lead: string; cta: string }> = {
  "sign-in": { title: "Sign in", lead: "Open your saved gifts on any device.", cta: "Sign in" },
  "sign-up": { title: "Create your account", lead: "Keep your gifts, orders and share links in one place.", cta: "Create account" },
  "verify-email": { title: "Verify your email", lead: "We will send a confirmation link to the address you signed up with.", cta: "Resend verification email" },
  "forgot-password": { title: "Forgot your password?", lead: "Enter your email and we will send a reset link.", cta: "Send reset link" },
  "reset-password": { title: "Choose a new password", lead: "Use at least 10 characters.", cta: "Update password" },
};

const LINK_ERRORS: Record<string, string> = { link: "That link isn't valid. Please request a new one.", expired: "That link has expired or was already used. Please request a new one.", unavailable: "Accounts are not available right now. Please try again later." };
const SUCCESS: Partial<Record<AuthMode, string>> = {
  "sign-up": "Almost there. If this address can be registered, we have sent a confirmation link to it. Open the email and tap the link to finish. Check your spam folder if it doesn't arrive in a few minutes.",
  "verify-email": "If that address is waiting for confirmation, a new link is on its way. Check your spam folder too.",
  "forgot-password": "If an account exists for that address, a reset link is on its way. The link works once and expires soon.",
  "reset-password": "Your password has been updated.",
};

/**
 * Real validation, real outcome. While accounts are not configured, submitting validates and then says so: it never pretends to
 * sign anyone in. No password is ever kept anywhere (state lives only inside this form and is cleared after every attempt).
 */
export function AuthForm({ mode }: { mode: AuthMode }) {
  const c = COPY[mode];
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [result, setResult] = useState<null | { ok: boolean; text: string }>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [recoverySession, setRecoverySession] = useState<boolean | null>(null);
  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get("error");
    if (e && LINK_ERRORS[e]) setResult({ ok: false, text: LINK_ERRORS[e]! });
    if (mode === "reset-password" && authService.available()) authService.session().then((x) => setRecoverySession(!!x));
  }, [mode]);
  const needsEmail = mode !== "reset-password";
  const needsPw = mode === "sign-in" || mode === "sign-up" || mode === "reset-password";
  const available = authService.available();
  const [nextQuery, setNextQuery] = useState("");
  useEffect(() => { const n = new URLSearchParams(window.location.search).get("next"); setNextQuery(n ? `?next=${encodeURIComponent(safeNext(n, "/account/overview"))}` : ""); }, []);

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
      if (mode === "sign-in") { markNewLogin(); router.replace(safeNext(new URLSearchParams(window.location.search).get("next"), "/account/overview")); router.refresh(); return; }
      setResult({ ok: true, text: SUCCESS[mode] ?? "Done." });
    } catch (x) {
      setResult({ ok: false, text: x instanceof AuthUnavailableError ? unavailableCopy("auth") : x instanceof AuthFailure ? x.message : "Something went wrong. Please try again." });
    } finally { setPw(""); setPw2(""); setBusy(false); }
  };

  const input = "w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base focus:border-plum focus:outline-none aria-[invalid=true]:border-red-500";
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-4xl font-medium text-midnight">{c.title}</h1>
      <p className="mt-2 text-charcoal/75">{c.lead}</p>
      {!available && <div className="mt-5"><Notice title="Accounts are not switched on yet">{unavailableCopy("auth")}</Notice></div>}
      {mode === "reset-password" && available && recoverySession === false && <div className="mt-5"><Notice title="This reset link isn't active">Open the newest reset email on this device, or <Link href="/account/forgot-password" className="text-plum underline">request a new link</Link>.</Notice></div>}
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
        <button type="submit" disabled={busy || (mode === "reset-password" && available && recoverySession === false)} className="btn btn-primary w-full">{busy ? "Please wait…" : c.cta}</button>
        {result && <p role={result.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-sm ${result.ok ? "bg-lavender/40" : "bg-red-50 text-red-700"}`}>{result.text}</p>}
      </form>
      {mode === "sign-in" && (
        <div className="mt-6 rounded-2xl border border-plum/15 bg-lavender/25 p-4 text-center">
          <p className="text-sm text-charcoal/85">New to {brand.brandName}?</p>
          <Link href={`/account/sign-up${nextQuery}`} data-testid="create-account-cta" className="btn btn-ghost mt-2 w-full">Create an account</Link>
        </div>
      )}
      <p className="mt-6 text-sm text-charcoal/80">
        {mode === "sign-in" && <><Link href="/account/forgot-password" className="text-plum underline">Forgot your password?</Link> · <Link href="/account/sign-up" className="text-plum underline">Create an account</Link></>}
        {mode === "sign-up" && <>Already have an account? <Link href={`/account/sign-in${nextQuery}`} className="text-plum underline">Sign in</Link></>}
        {(mode === "forgot-password" || mode === "verify-email" || mode === "reset-password") && <Link href="/account/sign-in" className="text-plum underline">Back to sign in</Link>}
        {mode === "sign-in" && <> · <Link href="/account/verify-email" className="text-plum underline">Resend confirmation email</Link></>}
      </p>
      <p className="mt-4 text-xs text-charcoal/75">Your drafts stay on this device whether or not you have an account.</p>
    </div>
  );
}

export function AccountSettings({ section = "all" }: { section?: "all" | "profile" | "privacy" }) {
  const [dlg, setDlg] = useState<null | "clear">(null);
  const [msg, setMsg] = useState("");
  const [me, setMe] = useState<Session | null | undefined>(undefined);
  const [display, setDisplay] = useState("");
  const [fullName, setFullName] = useState("");
  const [saved, setSaved] = useState({ display: "", full: "" });
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<null | { ok: boolean; text: string }>(null);
  const router = useRouter();
  const account = useAccount();
  const caps = publicCapabilities();
  const available = authService.available();

  useEffect(() => {
    if (!available) { setMe(null); return; }
    let live = true;
    (async () => {
      const s = await authService.session();
      if (!live) return;
      setMe(s);
      if (s) {
        const { data } = await browserSupabase()!.from("profiles").select("display_name, full_name").eq("id", s.userId).maybeSingle();
        const row = data as { display_name?: string | null; full_name?: string | null } | null;
        if (live) { const v = { display: row?.display_name ?? "", full: row?.full_name ?? "" }; setDisplay(v.display); setFullName(v.full); setSaved(v); }
      }
    })();
    if (new URLSearchParams(window.location.search).get("confirmed") === "1") setMsg("Your email is confirmed. You are signed in.");
    return () => { live = false; };
  }, [available]);

  const dirty = display.trim() !== saved.display.trim() || fullName.trim() !== saved.full.trim();
  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = display.trim(), full = fullName.trim();
    if ([...name].length > 80) return setProfileMsg({ ok: false, text: "Keep your display name under 80 characters." });
    if ([...full].length > 80) return setProfileMsg({ ok: false, text: "Keep your full name under 80 characters." });
    if (/[<>\u0000-\u001f]/.test(name + full)) return setProfileMsg({ ok: false, text: "Names can't contain angle brackets or control characters." });
    setSaving(true); setProfileMsg(null);
    // Only the two columns the database grants to customers are sent; the row filter is repeated by row-level security.
    const { data, error } = await browserSupabase()!.from("profiles").update({ display_name: name || null, full_name: full || null }).eq("id", me!.userId).select("display_name, full_name");
    setSaving(false);
    if (error || !data?.length) return setProfileMsg({ ok: false, text: "We couldn't save that. Your changes are still here; please try again." });
    setSaved({ display: name, full: full }); setDisplay(name); setFullName(full);
    setProfileMsg({ ok: true, text: "Profile saved." });
    void account.refresh();
  };
  const cancelProfile = () => { setDisplay(saved.display); setFullName(saved.full); setProfileMsg(null); };
  const signOut = async () => { try { await account.signOut(); } catch (x) { setMsg(x instanceof AuthFailure ? x.message : "We couldn't sign you out. Please try again."); } };

  return (
    <div>
      {section === "all" && <h1 className="text-4xl font-medium text-midnight">Account settings</h1>}
      {!available && <div className="mt-5"><Notice title="You are not signed in">{unavailableCopy("auth")}</Notice></div>}
      {available && me === null && <div className="mt-5"><Notice title="You are not signed in"><Link href="/account/sign-in?next=/account/settings" className="text-plum underline">Sign in</Link> to manage your account.</Notice></div>}
      <p role="status" className="mt-4 text-sm text-plum">{msg}</p>
      {me && (
        <>
          {section !== "privacy" && <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-6" aria-labelledby="acc-h">
            <div className="flex items-center gap-4"><Avatar initials={initialsOf(display) ?? account.initials} className="h-14 w-14 text-xl" /><div className="min-w-0"><h2 id="acc-h" className="text-xl font-medium">Account</h2><p className="mt-0.5 break-words text-sm text-charcoal/80" data-testid="profile-email">{me.email}{me.emailVerified ? " · email confirmed" : " · email not confirmed yet"}</p></div></div>
            <form onSubmit={saveProfile} className="mt-4 grid max-w-md gap-4" data-testid="profile-form">
              <div><label htmlFor="dn" className="mb-1 block text-sm font-medium">Display name</label><input id="dn" value={display} onChange={(e) => { setDisplay(e.target.value); setProfileMsg(null); }} maxLength={80} autoComplete="nickname" aria-describedby="dn-h" className="w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base focus:border-plum focus:outline-none" /><p id="dn-h" className="mt-1 text-xs text-charcoal/70">Shown in your greeting and account menu.</p></div>
              <div><label htmlFor="fn" className="mb-1 block text-sm font-medium">Full name <span className="font-normal text-charcoal/70">(optional)</span></label><input id="fn" value={fullName} onChange={(e) => { setFullName(e.target.value); setProfileMsg(null); }} maxLength={80} autoComplete="name" aria-describedby="fn-h" className="w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base focus:border-plum focus:outline-none" /><p id="fn-h" className="mt-1 text-xs text-charcoal/70">Used on receipts and when our team contacts you. Never shown on a gift.</p></div>
              <div className="flex flex-wrap gap-3">
                <button disabled={!dirty || saving} className="btn btn-primary !min-h-11 text-sm disabled:opacity-50" data-testid="profile-save">{saving ? "Saving…" : "Save changes"}</button>
                <button type="button" onClick={cancelProfile} disabled={!dirty || saving} className="btn btn-ghost !min-h-11 text-sm disabled:opacity-50" data-testid="profile-cancel">Cancel changes</button>
              </div>
            </form>
            {profileMsg && <p role={profileMsg.ok ? "status" : "alert"} className={`mt-2 text-sm ${profileMsg.ok ? "text-plum" : "text-red-700"}`}>{profileMsg.text}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/account/reset-password" className="btn btn-ghost !min-h-11 text-sm">Change password</Link>
              <button type="button" onClick={signOut} className="btn btn-ghost !min-h-11 text-sm">Sign out</button>
              {section === "profile" && <Link href="/account/privacy" className="inline-flex min-h-11 items-center text-sm text-plum underline-offset-4 hover:underline">Privacy and Security</Link>}
            </div>
          </section>}
          {section !== "profile" && <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-6" aria-labelledby="sec-h">
            <h2 id="sec-h" className="text-xl font-medium">Sign-in and security</h2>
            <p className="mt-1 text-sm text-charcoal/80">You stay signed in on this device until you sign out.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/account/reset-password" className="btn btn-ghost !min-h-11 text-sm">Change password</Link>
              <button type="button" onClick={signOut} className="btn btn-ghost !min-h-11 text-sm">Sign out</button>
            </div>
          </section>}
          {section !== "profile" && <DeleteAccountPanel onDeleted={() => { router.replace("/"); router.refresh(); }} />}
          {caps.database && section !== "privacy" && <CloudImport />}
        </>
      )}
      {section !== "profile" && <section className="mt-6 rounded-3xl border border-plum/15 bg-white p-6" aria-labelledby="dev-h">
        <h2 id="dev-h" className="text-xl font-medium">Data on this device</h2>
        <p className="mt-1 text-sm text-charcoal/80">Drafts and photographs saved by this browser. You can remove them at any time. Removing them here does not delete anything saved in your account.</p>
        <button type="button" onClick={() => setDlg("clear")} className="btn btn-ghost mt-4 !min-h-11 text-sm">Remove all drafts from this device</button>
      </section>}
      <p className="mt-6 text-sm text-charcoal/80">See <Link href="/data-deletion" className="text-plum underline">account and data deletion</Link> for how deletion works.</p>
      <ConfirmDialog open={dlg === "clear"} title="Remove all drafts from this device?" body="Every draft and its photographs saved in this browser will be removed. Gifts saved in your account are not affected. This cannot be undone." confirmLabel="Remove everything" danger onCancel={() => setDlg(null)} onConfirm={async () => { const all = listDrafts(); await Promise.all(all.map((d) => deleteDraft(d.id))); setDlg(null); setMsg(`Removed ${all.length} draft${all.length === 1 ? "" : "s"} from this device.`); }} />
    </div>
  );
}
