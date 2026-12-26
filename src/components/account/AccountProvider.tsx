"use client";
import { usePathname } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { WorkspaceChooser } from "./WorkspaceChooser";
import { authService } from "@/lib/auth";
import { browserSupabase } from "@/lib/supabase/browser";
import { setViewer } from "@/lib/storage/owner";
import { initialsOf } from "@/lib/initials";

export type AccountStatus = "loading" | "signed-out" | "signed-in" | "unavailable";
export interface AccountState {
  status: AccountStatus;
  userId: string | null;
  /** The name the customer chose. Never derived from their email. */
  displayName: string | null;
  initials: string | null;
  /** Only decides whether the menu link shows; /admin enforces access on the server. */
  isAdmin: boolean;
  /** Which workspace the interface is showing. A display preference only: it never grants anything. */
  workspace: Workspace;
  /** Re-verifies administrator permission on the server, then switches. Resolves with a safe message when the switch is denied. */
  switchWorkspace: (to: Workspace) => Promise<{ ok: boolean; message?: string }>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
export type Workspace = "customer" | "admin";

/* Session-scoped UI preference (sessionStorage: this tab, survives refresh, gone when the session ends). It is never read as authorisation. */
const WS_KEY = "giat:ws:v1", NEW_KEY = "giat:ws-new";
const ss = (): Storage | null => { try { return typeof window === "undefined" ? null : window.sessionStorage; } catch { return null; } };
const readWs = (uid: string): Workspace | null => { try { const v = JSON.parse(ss()?.getItem(WS_KEY) ?? "null") as { uid?: string; ws?: string } | null; return v && v.uid === uid && (v.ws === "admin" || v.ws === "customer") ? v.ws : null; } catch { return null; } };
const writeWs = (uid: string, ws: Workspace) => { try { ss()?.setItem(WS_KEY, JSON.stringify({ uid, ws })); } catch { /* preference only */ } };
const clearWs = () => { try { ss()?.removeItem(WS_KEY); ss()?.removeItem(NEW_KEY); } catch { /* ignore */ } };
/** Called by the sign-in form after a successful sign-in, so a dual-role account is asked which workspace to open (once per login). */
export const markNewLogin = () => { try { ss()?.removeItem(WS_KEY); ss()?.setItem(NEW_KEY, "1"); } catch { /* ignore */ } };
const Ctx = createContext<AccountState>({ status: "loading", userId: null, displayName: null, initials: null, isAdmin: false, workspace: "customer", switchWorkspace: async () => ({ ok: false }), refresh: async () => {}, signOut: async () => {} });
export const useAccount = () => useContext(Ctx);

export { initialsOf };

interface Me { signedIn?: boolean; userId?: string; displayName?: string | null; isAdmin?: boolean }

/**
 * One source of truth for "who is signed in" across the homepage, catalogue, studio and customer pages.
 * - `status` is "loading" until the session has been verified with the Auth server, so the header can show a neutral placeholder instead of
 *   flashing "Log in" at someone who is signed in.
 * - When the signed-in identity changes (sign-in, sign-out, another tab switching accounts), the viewer scope for browser-stored drafts is
 *   updated and the whole page tree is remounted, so no screen or in-memory state from the previous account survives.
 */
export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [st, setSt] = useState<{ status: AccountStatus; userId: string | null; displayName: string | null; isAdmin: boolean }>({ status: "loading", userId: null, displayName: null, isAdmin: false });
  const [epoch, setEpoch] = useState(0);
  const resolved = useRef<string | null | undefined>(undefined);
  const path = usePathname() ?? "/";
  const [pref, setPref] = useState<Workspace>("customer");
  const [chooser, setChooser] = useState(false);

  const load = useCallback(async () => {
    if (!authService.available()) { setViewer(null); resolved.current = null; setSt({ status: "unavailable", userId: null, displayName: null, isAdmin: false }); return; }
    let me: Me = {};
    try { const r = await fetch("/api/me", { cache: "no-store" }); if (r.ok) me = (await r.json()) as Me; } catch { /* handled below */ }
    let uid: string | null = me.signedIn && me.userId ? me.userId : null;
    if (!me.signedIn) { try { uid = (await authService.session())?.userId ?? null; } catch { uid = null; } } // server unreachable: fall back to the Auth check
    const prev = resolved.current;
    setViewer(uid);
    resolved.current = uid;
    if (prev !== undefined && prev !== uid) setEpoch((e) => e + 1);
    const admin = !!(uid && me.isAdmin);
    setSt({ status: uid ? "signed-in" : "signed-out", userId: uid, displayName: uid ? me.displayName ?? null : null, isAdmin: admin });
    if (!uid) { clearWs(); setPref("customer"); setChooser(false); return; }
    if (!admin) { writeWs(uid, "customer"); setPref("customer"); setChooser(false); try { ss()?.removeItem(NEW_KEY); } catch { /* ignore */ } return; }
    const stored = readWs(uid);
    const fresh = ss()?.getItem(NEW_KEY) === "1";
    setPref(stored ?? "customer");
    setChooser(fresh && !window.location.pathname.startsWith("/admin"));
    if (fresh) { try { ss()?.removeItem(NEW_KEY); } catch { /* ignore */ } }
  }, []);

  useEffect(() => {
    void load();
    const sb = browserSupabase();
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      if (resolved.current !== undefined && uid === resolved.current) return;   // token refresh or initial event: nothing changed
      setTimeout(() => void load(), 0);                                           // never call Supabase inside this callback
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const signOut = useCallback(async () => {
    await authService.signOut().catch(() => {});
    clearWs();
    setViewer(null);
    window.location.assign("/");   // a full navigation guarantees no private state of this account is left in memory
  }, []);

  /* The interface follows where the person is: admin pages are the administrator workspace, customer areas are the customer workspace;
     on shared public pages the remembered choice applies. */
  const workspace: Workspace = !st.isAdmin ? "customer" : path.startsWith("/admin") ? "admin" : /^\/(account|gifts|orders|create|preview)(\/|$)/.test(path) ? "customer" : pref;
  useEffect(() => { if (st.userId && st.isAdmin && (path.startsWith("/admin") || /^\/(account|gifts|orders|create)(\/|$)/.test(path))) { const w: Workspace = path.startsWith("/admin") ? "admin" : "customer"; setPref(w); writeWs(st.userId, w); } }, [path, st.userId, st.isAdmin]);

  const switchWorkspace = useCallback(async (to: Workspace): Promise<{ ok: boolean; message?: string }> => {
    const uid = st.userId; if (!uid) return { ok: false, message: "Please sign in again." };
    // Let any open editor save first; navigation follows after it has had a moment to run.
    window.dispatchEvent(new CustomEvent("giat:before-workspace-switch"));
    if (to === "admin") {
      let ok = false;
      try { const r = await fetch("/api/me", { cache: "no-store" }); const me = (await r.json()) as Me; ok = !!(me.signedIn && me.userId === uid && me.isAdmin); } catch { ok = false; }
      if (!ok) { writeWs(uid, "customer"); setPref("customer"); setSt((x) => ({ ...x, isAdmin: false })); return { ok: false, message: "Administrator access isn't available for this account right now. You're in the customer workspace." }; }
    }
    writeWs(uid, to); setPref(to); setChooser(false);
    window.setTimeout(() => window.location.assign(to === "admin" ? "/admin/overview" : "/account/overview"), 250); // full navigation: nothing from the other workspace stays in memory
    return { ok: true };
  }, [st.userId]);

  const value = useMemo<AccountState>(() => ({ ...st, initials: initialsOf(st.displayName), workspace, switchWorkspace, refresh: load, signOut }), [st, workspace, switchWorkspace, load, signOut]);
  return (
    <Ctx.Provider value={value}>
      <Fragment key={epoch}>{children}</Fragment>
      {chooser && st.isAdmin && <WorkspaceChooser name={st.displayName} onCustomer={() => { if (st.userId) writeWs(st.userId, "customer"); setPref("customer"); setChooser(false); }} onAdmin={async () => (await switchWorkspace("admin"))} />}
    </Ctx.Provider>
  );
}

/** Renders its children only once it is known whose browser data may be shown (guest or a specific account). */
export function ViewerReady({ children }: { children: React.ReactNode }) {
  const { status } = useAccount();
  if (status === "loading") return <div aria-busy="true" aria-label="Loading your space" className="mx-auto max-w-6xl px-4 py-12"><div className="h-40 animate-pulse rounded-3xl bg-lavender/30" /></div>;
  return <>{children}</>;
}
