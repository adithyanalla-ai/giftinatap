import Link from "next/link";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { FilterBar, ServerTable, type SRow } from "@/components/admin/ServerTable";
import { Notice } from "@/components/shell/AppShell";
import { Thumb } from "@/components/catalog/Thumb";
import { SECTIONS } from "@/lib/admin-sections";
import { getPack, PACKS, packValuePaise } from "@/lib/catalog/packs";
import { TEMPLATE_PRICE_PAISE } from "@/lib/catalog/prices";
import { SUPPORT_SECTIONS, adminAccess } from "@/lib/server/admin";
import { PAGE_SIZE, fmtIST as d, istRange, likeEscape, one, oneOf, parsePage, rangeFor, type SP } from "@/lib/server/admin-query";
import { missingEnv, serverCapabilities } from "@/lib/server/env";
import { systemStatus, type CapState } from "@/lib/server/system-status";
import { adminSupabase } from "@/lib/supabase/admin";
import { heartbeat } from "@/lib/server/heartbeat";
import { mailerMode, missingSmtp, smtpSender, verifySmtp } from "@/lib/email/mailer";
import { runTestSend, testConfig, type ClaimedRow } from "@/lib/email/test-send";
import { TEMPLATES } from "@/lib/templates/registry";
import { PaymentActions } from "@/components/admin/PaymentActions";
import { publicCapabilities } from "@/lib/config";

type Real = Extract<Awaited<ReturnType<typeof adminAccess>>, { mode: "real" }>;
const s = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const rupees = (paise: unknown) => (typeof paise === "number" ? `₹${(paise / 100).toLocaleString("en-IN")}` : "Not set");
const short = (v: unknown) => String(v ?? "").slice(0, 8);
const mib = (b: unknown) => `${(Number(b ?? 0) / 1048576).toFixed(1)} MiB`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function toggleAvailability(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return; // checked again here: a forged form post from a non-admin does nothing
  const table = form.get("table") === "products" ? "products" : "templates";
  const id = String(form.get("id") ?? "");
  const next = form.get("available") === "true";
  if (!/^[a-z0-9-]{2,60}$/.test(id)) return;
  const r = await a.db.from(table).update({ available: next }).eq("id", id); // row-level security requires the admin role again
  if (r.error) return;
  await adminSupabase()?.from("audit_logs").insert({ actor_id: a.user.id, action: `${table}.availability`, entity: table, entity_id: id, meta: { available: next } });
  revalidatePath("/admin/templates"); revalidatePath("/admin/packs");
}


/* ----- controlled email test (admin only; every step re-checks the role on the server and the database checks it again) ----- */
async function prepareTestAction(form: FormData) {
  "use server";
  const a = await adminAccess(); const cfg = testConfig();
  if (a.mode !== "real" || !a.roles.includes("admin") || !cfg.ready) return redirect("/admin/email?done=blocked");
  const id = String(form.get("id") ?? ""); if (!UUID.test(id)) return redirect("/admin/email");
  const r = await adminSupabase()?.rpc("email_test_prepare", { p_id: id, p_actor: a.user.id, p_allowed: cfg.recipient });
  const row = (r?.data as { confirmation: string }[] | null)?.[0];
  if (!row) return redirect("/admin/email?done=not_claimed");
  redirect(`/admin/email?confirm=${id}&c=${row.confirmation}`);
}
async function sendTestAction(form: FormData) {
  "use server";
  const a = await adminAccess(); const cfg = testConfig();
  const id = String(form.get("id") ?? ""), c = String(form.get("c") ?? "");
  if (a.mode !== "real" || !a.roles.includes("admin")) return redirect("/admin/email?done=blocked");
  if (String(form.get("phrase") ?? "").trim() !== "SEND" || !UUID.test(id) || !UUID.test(c)) return redirect(`/admin/email?confirm=${id}&c=${c}`);
  const admin = adminSupabase(); if (!admin) return redirect("/admin/email?done=blocked");
  const res = await runTestSend({
    async claim(rid, conf, actor, allowed) { const r = await admin.rpc("email_test_claim", { p_id: rid, p_confirmation: conf, p_actor: actor, p_allowed: allowed }); return ((r.data as ClaimedRow[] | null) ?? [])[0] ?? null; },
    async record(rid, x) { await admin.rpc("email_record_outcome", { p_id: rid, p_outcome: x.ok ? "accepted" : (x.outcome ?? "failed"), p_provider_id: x.ok ? x.providerId : null, p_accepted: x.ok ? (x.accepted ?? []) : null, p_rejected: x.rejected ?? null, p_response: x.response ?? null, p_error: x.ok ? null : x.error, p_via: "admin_test" }); },
    send: smtpSender(),
  }, cfg, { id, confirmation: c, actor: a.user.id });
  revalidatePath("/admin/email");
  redirect(`/admin/email?done=${res.state === "done" ? (res.outcome === "accepted" ? "smtp_accepted" : res.outcome === "rejected" ? "smtp_rejected" : res.outcome) : res.state}`);
}
async function confirmMailboxAction(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return redirect("/admin/email?done=blocked");
  const id = String(form.get("id") ?? ""); if (!UUID.test(id)) return redirect("/admin/email");
  await adminSupabase()?.rpc("email_confirm_mailbox", { p_id: id, p_actor: a.user.id });
  revalidatePath("/admin/email"); redirect("/admin/email?done=confirmed");
}
async function requeueAction(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return redirect("/admin/email?done=blocked");
  const id = String(form.get("id") ?? ""); if (!UUID.test(id)) return redirect("/admin/email");
  if (String(form.get("phrase") ?? "").trim() !== "RESEND") return redirect("/admin/email?done=requeue_needs_phrase");
  const r = await adminSupabase()?.rpc("email_admin_requeue", { p_id: id, p_actor: a.user.id, p_reason: String(form.get("reason") ?? "") });
  revalidatePath("/admin/email"); redirect(`/admin/email?done=${r && !r.error ? "requeued" : "requeue_refused"}`);
}
async function verifySmtpAction() {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return redirect("/admin/email?done=blocked");
  const r = await verifySmtp(); const admin = adminSupabase();
  if (admin) await heartbeat(admin, "smtp_verify", r.ok, "verify", {});
  revalidatePath("/admin/email"); redirect(`/admin/email?done=${r.ok ? "verified" : "verify_failed"}`);
}

const ENQ_STATUS = ["new", "in_progress", "resolved", "spam"] as const;
async function updateEnquiry(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real") return;                      // admin or support; the database function checks the actor's role again and audits the change
  const id = String(form.get("id") ?? "");
  const st = String(form.get("status") ?? "");
  if (!UUID.test(id) || !(ENQ_STATUS as readonly string[]).includes(st)) return;
  const assignee = form.get("assign") === "me" ? a.user.id : null;
  await adminSupabase()?.rpc("admin_update_enquiry", { p_id: id, p_status: st, p_assignee: assignee, p_actor: a.user.id });
  revalidatePath("/admin/enquiries");
}
async function addEnquiryNote(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real") return;
  const id = String(form.get("id") ?? "");
  const body = String(form.get("note") ?? "").trim().slice(0, 2000);
  if (!UUID.test(id) || body.length < 1) return;
  await adminSupabase()?.rpc("admin_add_enquiry_note", { p_id: id, p_body: body, p_actor: a.user.id });
  revalidatePath("/admin/enquiries");
}

async function setQuota(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return;  // support can view totals but cannot change limits; the database function checks again
  const owner = String(form.get("owner") ?? "");
  const m = Number(form.get("mib"));
  const reason = String(form.get("reason") ?? "").trim().slice(0, 200);
  if (!UUID.test(owner) || !Number.isFinite(m) || m < 0 || m > 5120 || reason.length < 3) return;
  await a.db.rpc("admin_set_account_quota", { p_owner: owner, p_bytes: Math.round(m * 1048576), p_reason: reason }); // audited inside the function
  revalidatePath("/admin/storage");
}

function Toggle({ table, id, available }: { table: "templates" | "products"; id: string; available: boolean }) {
  return (
    <form action={toggleAvailability}>
      <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><input type="hidden" name="available" value={String(!available)} />
      <button className="min-h-11 rounded-full border border-plum/25 px-4 text-sm text-plum">{available ? "Disable" : "Enable"}</button>
    </form>
  );
}

const STATE_TONE: Record<CapState, string> = { disabled: "bg-charcoal/10 text-charcoal/85", configured: "bg-lavender/60 text-midnight", reachable: "bg-[#e3f1fb] text-[#164a73]", degraded: "bg-red-50 text-[#9b2c3f]", verified: "bg-[#d9f0e3] text-[#1d5a37]" };

export async function RealSection({ section, access, sp = {} }: { section: string; access: Real; sp?: SP }) {
  if (!SECTIONS.some(([id]) => id === section)) notFound();
  if (!access.roles.includes("admin") && !SUPPORT_SECTIONS.has(section)) notFound();
  const db = access.db;
  const isAdmin = access.roles.includes("admin");
  const page = parsePage(sp); const [from, to] = rangeFor(page);
  const err = (e: { message?: string } | null) => (e ? <div className="mb-3"><Notice tone="warn" title="Couldn't load this section">The database refused or failed the query. Check that the role and grants are in place (see the setup guide).</Notice></div> : null);
  const dates = (fk = "from", tk = "to") => istRange(one(sp, fk), one(sp, tk));
  const dateFields = (fk = "from", tk = "to") => [{ name: fk, label: "From (IST)", kind: "date" as const, value: one(sp, fk) }, { name: tk, label: "To (IST)", kind: "date" as const, value: one(sp, tk) }];
  const keep = (...ks: string[]) => Object.fromEntries(ks.map((k) => [k, one(sp, k)]));
  const note = (t: string) => <p className="mt-3 text-sm text-charcoal/80">{t}</p>;
  const customerLink = (id: unknown) => <Link href={`/admin/customers?id=${String(id)}`} className="inline-flex min-h-11 min-w-11 items-center font-mono text-xs text-plum underline-offset-4 hover:underline">{short(id)}</Link>;

  if (section === "overview") {
    const r = await db.rpc("admin_overview_counts");
    const c = (r.data ?? null) as Record<string, number> | null;
    const n = (k: string) => (c && typeof c[k] === "number" ? String(c[k]) : "Unavailable");
    let fallback: Record<string, number | null> | null = null;
    if (!c) {
      const head = async (t: string, f?: (q: never) => unknown) => { const q = db.from(t).select("id", { count: "exact", head: true }); const x = (await (f ? (f(q as never) as typeof q) : q)) as { error: unknown; count: number | null }; return x.error ? null : (x.count ?? 0); };
      fallback = { customers: await head("profiles"), gifts_draft: await head("gifts", (q: never) => (q as { eq: (a: string, b: string) => unknown }).eq("status", "draft")), gifts_published: await head("gifts", (q: never) => (q as { eq: (a: string, b: string) => unknown }).eq("status", "published")), pack_workspaces: await head("pack_workspaces"), orders: await head("orders"), entitlements: await head("entitlements") };
    }
    const v = (k: string) => (c ? n(k) : fallback && fallback[k] !== undefined && fallback[k] !== null ? String(fallback[k]) : "Unavailable");
    const cards: { k: string; label: string; href?: string; note?: string }[] = [
      { k: "customers", label: "Registered customers", href: "/admin/customers" },
      { k: "verified", label: "Email verified", href: "/admin/customers", note: "Needs migration 0008" },
      { k: "unverified", label: "Email not verified", href: "/admin/customers", note: "Needs migration 0008" },
      { k: "gifts_draft", label: "Active drafts", href: "/admin/gifts?status=draft" },
      { k: "gifts_archived", label: "Archived drafts", href: "/admin/gifts?status=archived", note: "Needs migration 0008" },
      { k: "gifts_published", label: "Published gifts", href: "/admin/published" },
      { k: "pack_workspaces", label: "Gift pack workspaces", href: "/admin/customers" },
      { k: "media_assets", label: "Media library items", href: "/admin/storage", note: "Needs migration 0008" },
      { k: "orders", label: "Orders", href: "/admin/orders" },
      { k: "entitlements", label: "Entitlements", href: "/admin/entitlements" },
      { k: "enquiries_7d", label: "Enquiries, last 7 days", href: "/admin/enquiries", note: "Needs migration 0008" },
      { k: "outbox_waiting", label: "Notifications waiting", href: "/admin/notifications", note: "Needs migration 0008" },
    ];
    return (
      <div>
        <h1 className="text-3xl font-medium text-midnight">Overview</h1>
        {!c && <div className="mt-3"><Notice tone="warn" title="Showing the basic counts">The detailed counts come from migration 0008, which has not been applied to this project. Cards that need it say &ldquo;Unavailable&rdquo;. Nothing is estimated.</Notice></div>}
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="admin-metrics">
          {cards.map((x) => { const val = v(x.k); const inner = <><span className="text-charcoal/75">{x.label}</span><br /><strong className="text-2xl">{val}</strong>{val === "Unavailable" && x.note && !c ? <span className="mt-1 block text-xs text-charcoal/70">{x.note}</span> : null}</>;
            return <li key={x.k} className="rounded-2xl border border-plum/15 bg-white text-sm">{x.href ? <Link href={x.href} className="block px-4 py-3 hover:bg-lavender/20">{inner}</Link> : <div className="px-4 py-3">{inner}</div>}</li>; })}
        </ul>
        {c && <p className="mt-4 text-sm text-charcoal/80">Library storage in use across all accounts: <strong>{mib(c.media_bytes)}</strong>. Test credits (waived zero-amount orders) are {c.orders_waived ?? 0} of {c.orders} orders and are not revenue.</p>}
        <p className="mt-3 text-sm text-charcoal/80">Revenue is not shown: online payment is not switched on, so there are no payments to report. All times on these pages are India Standard Time. Check <Link href="/admin/status" className="text-plum underline">System status</Link> for what is switched on.</p>
      </div>
    );
  }

  if (section === "customers") {
    const id = one(sp, "id");
    const q = one(sp, "q").trim();
    const r = await db.rpc("admin_customers_page", { p_search: UUID.test(id) ? id : q || null, p_limit: PAGE_SIZE, p_offset: UUID.test(id) ? 0 : from });
    if (r.error) {
      // Migration 0008 is not applied: bounded fallback (profiles only), clearly labelled.
      const p = await db.from("profiles").select("id, display_name, created_at", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
      const rows: SRow[] = ((p.data ?? []) as { id: string; display_name: string | null; created_at: string }[]).map((x) => ({ n: s(x.display_name), i: customerLink(x.id), j: d(x.created_at) }));
      return <div><div className="mb-3"><Notice tone="warn" title="Basic customer list">Search, verification status and counts need migration 0008, which has not been applied to this project.</Notice></div>{err(p.error)}<ServerTable title="Customers" cols={[{ key: "n", label: "Display name" }, { key: "i", label: "Account" }, { key: "j", label: "Joined" }]} rows={rows} empty="No customers yet." total={p.count} page={page} basePath="/admin/customers" params={{}} /></div>;
    }
    const list = (r.data ?? []) as { id: string; display_name: string | null; email_masked: string | null; email_confirmed: boolean; created_at: string; roles: string[]; gifts: number | string; pack_workspaces: number | string; total: number | string }[];
    const total = list[0] ? Number(list[0].total) : 0;
    const rows: SRow[] = list.map((x) => ({ n: s(x.display_name), e: s(x.email_masked), v: x.email_confirmed ? "Verified" : "Not verified", r: x.roles.join(", ") || "customer", g: String(x.gifts), p: String(x.pack_workspaces), j: d(x.created_at), i: customerLink(x.id) }));
    let detail: React.ReactNode = null;
    if (UUID.test(id) && list[0]) {
      const g = await db.from("gifts").select("id, template_id, status, created_at, updated_at, published_at").eq("owner_id", id).order("updated_at", { ascending: false }).limit(10);
      const o = await db.from("orders").select("id", { count: "exact", head: true }).eq("owner_id", id);
      const en = await db.from("entitlements").select("id", { count: "exact", head: true }).eq("owner_id", id);
      detail = (
        <section className="mb-5 rounded-2xl border border-plum/15 bg-white p-4 text-sm" aria-label="Customer detail" data-testid="customer-detail">
          <h2 className="text-lg font-medium text-midnight">{s(list[0].display_name)} <span className="font-mono text-xs text-charcoal/70">{list[0].id}</span></h2>
          <p className="mt-1 text-charcoal/80">{s(list[0].email_masked)} · {list[0].email_confirmed ? "email verified" : "email not verified"} · roles: {list[0].roles.join(", ")} · joined {d(list[0].created_at)}</p>
          <p className="mt-1 text-charcoal/80">{String(list[0].gifts)} gifts · {String(list[0].pack_workspaces)} pack workspaces · {o.count ?? "?"} orders · {en.count ?? "?"} entitlements</p>
          <p className="mt-3 text-xs font-medium uppercase tracking-wider text-charcoal/70">Most recent gifts (no names, photos or messages)</p>
          <ul className="mt-1 divide-y divide-plum/10">{((g.data ?? []) as Record<string, string>[]).map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-2 py-1.5"><span>{x.template_id} · {x.status}</span><span className="text-charcoal/70">{d(x.updated_at)}</span></li>)}{!g.data?.length && <li className="py-1.5 text-charcoal/70">No gifts.</li>}</ul>
          <p className="mt-3 text-xs text-charcoal/70">Support cannot read gift content or photographs from here, cannot sign in as the customer and cannot change roles. <Link href="/admin/customers" className="text-plum underline">Back to the list</Link></p>
        </section>
      );
    }
    return <div>{detail}<FilterBar action="/admin/customers" fields={[{ name: "q", label: "Search email start, name or account id", kind: "text", value: q }]} /><ServerTable title="Customers" cols={[{ key: "n", label: "Display name" }, { key: "e", label: "Email (masked)" }, { key: "v", label: "Email status" }, { key: "r", label: "Roles" }, { key: "g", label: "Gifts" }, { key: "p", label: "Packs" }, { key: "j", label: "Joined (IST)" }, { key: "i", label: "Account" }]} rows={rows} empty={q ? "No customer matches that search." : "No customers yet."} total={total} page={page} basePath="/admin/customers" params={keep("q")} />{note("Passwords, tokens and full email addresses are never shown. Role changes are made with SQL (see the setup guide), not from this screen.")}</div>;
  }

  if (section === "gifts" || section === "published") {
    const status = oneOf(one(sp, "status"), ["draft", "published", "unpublished", "archived"] as const);
    const tpl = oneOf(one(sp, "template"), TEMPLATES.map((t) => t.id));
    const sort = oneOf(one(sp, "sort"), ["created", "updated"] as const) || "updated";
    const rg = dates();
    let q = db.from("gifts").select("id, owner_id, template_id, status, slug, created_at, updated_at, published_at, expires_at", { count: "exact" });
    if (section === "published") q = q.in("status", ["published", "unpublished"]); else if (status) q = q.eq("status", status);
    if (section === "published" && status) q = q.eq("status", status);
    if (tpl) q = q.eq("template_id", tpl);
    const col = section === "published" ? "published_at" : sort === "created" ? "created_at" : "updated_at";
    if (rg.gte) q = q.gte(col === "published_at" ? "published_at" : "created_at", rg.gte);
    if (rg.lt) q = q.lt(col === "published_at" ? "published_at" : "created_at", rg.lt);
    const r = await q.order(col, { ascending: false }).range(from, to);
    const list = (r.data ?? []) as Record<string, string>[];
    const links = list.length ? await db.from("pack_workspace_gifts").select("gift_id, slot, pack_workspaces(pack_id)").in("gift_id", list.map((x) => x.id)) : { data: [] as unknown[] };
    const packOf = new Map<string, string>(); for (const l of ((links.data ?? []) as unknown as { gift_id: string; slot: number; pack_workspaces: { pack_id: string } | null }[])) if (l.pack_workspaces) packOf.set(l.gift_id, `${getPack(l.pack_workspaces.pack_id)?.name ?? l.pack_workspaces.pack_id} (gift ${l.slot})`);
    const rows: SRow[] = list.map((x) => ({ i: short(x.id), o: customerLink(x.owner_id), t: s(TEMPLATES.find((t) => t.id === x.template_id)?.name ?? x.template_id), pk: packOf.get(x.id ?? "") ?? "—", s: s(x.status), c: d(x.created_at), u: d(x.updated_at), l: x.slug ? `/g/${x.slug}` : "—", p: d(x.published_at), e: d(x.expires_at) }));
    const cols = [{ key: "i", label: "Gift" }, { key: "o", label: "Owner" }, { key: "t", label: "Template" }, { key: "pk", label: "Pack" }, { key: "s", label: "Status" }, { key: "c", label: "Created (IST)" }, ...(section === "published" ? [{ key: "l", label: "Link" }, { key: "p", label: "Published (IST)" }, { key: "e", label: "Expires (IST)" }] : [{ key: "u", label: "Updated (IST)" }])];
    const fields = [
      ...(section === "gifts" ? [{ name: "status", label: "Status", kind: "select" as const, value: status, options: [["draft", "Draft"], ["published", "Published"], ["unpublished", "Unpublished"], ["archived", "Archived"]] as const }, { name: "sort", label: "Sort by", kind: "select" as const, value: sort, options: [["updated", "Last updated"], ["created", "Created"]] as const }] : [{ name: "status", label: "Status", kind: "select" as const, value: status, options: [["published", "Published"], ["unpublished", "Unpublished"]] as const }]),
      { name: "template", label: "Template", kind: "select" as const, value: tpl, options: TEMPLATES.map((t) => [t.id, t.name] as const) }, ...dateFields(),
    ];
    return <div>{err(r.error)}<FilterBar action={`/admin/${section}`} fields={fields} /><ServerTable title={section === "gifts" ? "Gifts" : "Published gifts"} cols={cols} rows={rows} empty="Nothing matches those filters." total={r.count ?? null} page={page} basePath={`/admin/${section}`} params={keep("status", "template", "sort", "from", "to")} />{note("Gift content, photographs and messages are private to the customer and are deliberately not shown to administrators. This list is read-only: publishing and unpublishing are not available here.")}</div>;
  }

  if (section === "enquiries") {
    const type = oneOf(one(sp, "type"), ["contact", "support", "custom-gift", "wedding-enquiry", "pack-enquiry", "publish-interest", "content-report"] as const);
    const qs = likeEscape(one(sp, "q")); const rg = dates();
    const status = oneOf(one(sp, "status"), ENQ_STATUS);
    const build = (ops: boolean) => {
      let q = db.from("enquiries").select(`id, type, name, email, phone, product_name, message, source_page, created_at, spam_suspected${ops ? ", status, assigned_to" : ""}`, { count: "exact" });
      if (type) q = q.eq("type", type); if (qs) q = q.or(`name.ilike.%${qs}%,email.ilike.%${qs}%,message.ilike.%${qs}%`);
      if (ops && status) q = q.eq("status", status);
      if (rg.gte) q = q.gte("created_at", rg.gte); if (rg.lt) q = q.lt("created_at", rg.lt);
      return q.order("created_at", { ascending: false }).range(from, to);
    };
    let r = await build(true); let opsReady = true;
    if (r.error && r.error.code === "42703") { r = await build(false); opsReady = false; } // migration 0009 not applied yet: list still works, controls are hidden
    const list = (r.data ?? []) as unknown as Record<string, unknown>[];
    const rows: SRow[] = list.map((x) => ({ w: d(x.created_at), t: s(x.type), n: s(x.name), e: s(x.email), p: s(x.product_name), m: s(x.message).slice(0, 140), f: x.spam_suspected ? "suspected spam" : "", st: opsReady ? s(x.status) : "—" }));
    const ops = opsReady && list.length > 0 ? (
      <section aria-label="Enquiry operations" className="mt-6 space-y-3" data-testid="enquiry-ops">
        <h2 className="text-xl font-medium text-midnight">Work on these enquiries</h2>
        {list.map((x) => (
          <div key={String(x.id)} className="rounded-2xl border border-plum/15 bg-white p-4 text-sm">
            <p className="font-medium">{s(x.name)} · {s(x.type)} · <span className="text-plum">{s(x.status)}</span>{x.assigned_to ? " · assigned" : ""}</p>
            <form action={updateEnquiry} className="mt-2 flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={String(x.id)} />
              <label className="sr-only" htmlFor={`st-${x.id}`}>Status</label>
              <select id={`st-${x.id}`} name="status" defaultValue={String(x.status)} className="h-10 rounded-lg border border-plum/25 px-2">{ENQ_STATUS.map((v) => <option key={v} value={v}>{v.replace("_", " ")}</option>)}</select>
              <label className="flex items-center gap-1"><input type="checkbox" name="assign" value="me" defaultChecked={!!x.assigned_to} /> assign to me</label>
              <button className="min-h-10 rounded-full border border-plum/25 px-4 text-plum">Save</button>
            </form>
            <form action={addEnquiryNote} className="mt-2 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={String(x.id)} />
              <label className="sr-only" htmlFor={`nt-${x.id}`}>Internal note</label>
              <input id={`nt-${x.id}`} name="note" required maxLength={2000} placeholder="Internal note (never shown to the customer)" className="h-10 min-w-0 flex-1 rounded-lg border border-plum/25 px-2" />
              <button className="min-h-10 rounded-full border border-plum/25 px-4 text-plum">Add note</button>
            </form>
          </div>
        ))}
      </section>
    ) : null;
    return <div>{err(r.error)}<FilterBar action="/admin/enquiries" fields={[{ name: "q", label: "Search name, email or message", kind: "text", value: one(sp, "q") }, { name: "type", label: "Type", kind: "select", value: type, options: ["contact", "support", "custom-gift", "wedding-enquiry", "pack-enquiry", "publish-interest", "content-report"].map((x) => [x, x] as const) }, { name: "status", label: "Status", kind: "select", value: status, options: ENQ_STATUS.map((x) => [x, x] as const) }, ...dateFields()]} /><ServerTable title="Enquiries" cols={[{ key: "w", label: "Received (IST)" }, { key: "t", label: "Type" }, { key: "n", label: "Name" }, { key: "e", label: "Email" }, { key: "p", label: "Product" }, { key: "m", label: "Message" }, { key: "f", label: "Flag" }, { key: "st", label: "Status" }]} rows={rows} empty="No enquiries match." total={r.count ?? null} page={page} basePath="/admin/enquiries" params={keep("q", "type", "status", "from", "to")} />{ops}{note("Enquiries are stored in the database and also forwarded to the support mailbox by the notification outbox. Status, assignment and internal notes need migration 0009; until it is applied the list works and the controls stay hidden. No retention period is applied: nothing here deletes or expires an enquiry.")}</div>;
  }

  if (section === "notifications") {
    const st = oneOf(one(sp, "status"), ["pending", "sent", "failed", "abandoned"] as const);
    let q = db.from("notification_outbox").select("id, status, attempts, next_attempt_at, last_http_status, delivered_at, created_at, enquiries(type)", { count: "exact" });
    if (st) q = q.eq("status", st);
    const r = await q.order("created_at", { ascending: false }).range(from, to);
    const rows: SRow[] = ((r.data ?? []) as unknown as { status: string; attempts: number; next_attempt_at: string; last_http_status: number | null; delivered_at: string | null; created_at: string; enquiries: { type: string } | null }[]).map((x) => ({ w: d(x.created_at), t: s(x.enquiries?.type), s: x.status, a: String(x.attempts), h: s(x.last_http_status), n: x.status === "sent" || x.status === "abandoned" ? "—" : d(x.next_attempt_at), v: d(x.delivered_at) }));
    return <div>{err(r.error)}<FilterBar action="/admin/notifications" fields={[{ name: "status", label: "Status", kind: "select", value: st, options: ["pending", "sent", "failed", "abandoned"].map((x) => [x, x] as const) }]} /><ServerTable title="Notification delivery" cols={[{ key: "w", label: "Created (IST)" }, { key: "t", label: "Enquiry type" }, { key: "s", label: "Status" }, { key: "a", label: "Attempts" }, { key: "h", label: "Last HTTP" }, { key: "n", label: "Next attempt (IST)" }, { key: "v", label: "Delivered (IST)" }]} rows={rows} empty="No notifications match." total={r.count ?? null} page={page} basePath="/admin/notifications" params={keep("status")} />{note("“Sent” means the provider accepted the request (HTTP 2xx). It does not prove the mailbox received it.")}</div>;
  }

  if (section === "templates") {
    const r = await db.from("templates").select("id, name, available, price_paise");
    const byId = new Map(((r.data ?? []) as { id: string; name: string; available: boolean; price_paise: number | null }[]).map((t) => [t.id, t]));
    return (
      <div>{err(r.error)}<h1 className="text-2xl font-medium text-midnight">Catalogue: individual gifts</h1>
        <ul className="mt-4 grid gap-3 lg:grid-cols-2" data-testid="admin-catalogue">{TEMPLATES.map((t) => { const row = byId.get(t.id); const code = TEMPLATE_PRICE_PAISE[t.id]; const match = row ? row.price_paise === code : null;
          return (
            <li key={t.id} className="flex gap-3 rounded-2xl border border-plum/15 bg-white p-3 text-sm">
              <div className="w-28 shrink-0 overflow-hidden rounded-xl sm:w-36"><Thumb template={t} alt="" sizes="144px" /></div>
              <div className="min-w-0 flex-1"><strong className="block text-base">{t.name}</strong><span className="text-charcoal/75">{t.occasionLabel}</span>
                <p className="mt-1 text-charcoal/80">{row ? (row.available ? "Available" : "Unavailable") : "Not in the database"} · {rupees(row?.price_paise ?? undefined)}</p>
                {match === false && <p className="mt-1 text-[#9b2c3f]">Database price differs from the storefront price ({rupees(code)}). The server uses the database; fix it with SQL.</p>}
                {match === true && <p className="mt-1 text-xs text-charcoal/70">Matches the storefront price.</p>}
                {isAdmin && row && <div className="mt-2"><Toggle table="templates" id={t.id} available={row.available} /></div>}</div>
            </li>); })}</ul>
        {note("Prices are read-only here on purpose. Availability changes are audited. Display order follows the storefront.")}</div>
    );
  }
  if (section === "packs") {
    const [p, m] = await Promise.all([db.from("products").select("id, name, price_paise, available").eq("kind", "pack"), db.from("pack_members").select("pack_id, template_id, position").order("position")]);
    const mem = new Map<string, string[]>(); for (const x of (m.data ?? []) as { pack_id: string; template_id: string }[]) mem.set(x.pack_id, [...(mem.get(x.pack_id) ?? []), TEMPLATES.find((t) => t.id === x.template_id)?.name ?? x.template_id]);
    const byId = new Map(((p.data ?? []) as { id: string; name: string; price_paise: number; available: boolean }[]).map((x) => [x.id, x]));
    return (
      <div>{err(p.error)}<h1 className="text-2xl font-medium text-midnight">Catalogue: signature gift packs</h1>
        <ul className="mt-4 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white" data-testid="admin-packs">{PACKS.map((x) => { const row = byId.get(x.id); const ok = row ? row.price_paise === x.pricePaise : null;
          return <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span className="min-w-0"><strong>{x.name}</strong> <span className="text-charcoal/75">· {row ? (row.available ? "available" : "unavailable") : "not in the database"} · {rupees(row?.price_paise)} · value {rupees(packValuePaise(x))}<br />{(mem.get(x.id) ?? x.templateIds).join(" + ")}</span>{ok === false && <span className="block text-[#9b2c3f]">Database price differs from the storefront price ({rupees(x.pricePaise)}).</span>}</span>{isAdmin && row && <Toggle table="products" id={x.id} available={row.available} />}</li>; })}</ul>
        {note("Pack prices are read-only here. Each pack is exactly three independent gifts.")}</div>
    );
  }
  if (section === "pricing") {
    const r = await db.from("products").select("id, kind, name, price_paise, available").order("kind").order("name");
    const rows: SRow[] = ((r.data ?? []) as { id: string; kind: string; name: string; price_paise: number; available: boolean }[]).map((x) => { const code = x.kind === "pack" ? PACKS.find((k) => k.id === x.id)?.pricePaise : (TEMPLATE_PRICE_PAISE as Record<string, number>)[x.id]; return { n: x.name, k: x.kind, p: rupees(x.price_paise), pp: String(x.price_paise), c: code === undefined ? "—" : code === x.price_paise ? "Matches storefront" : `Differs (storefront ${rupees(code)})`, a: x.available ? "yes" : "no" }; });
    return <div>{err(r.error)}<ServerTable title="Pricing (catalogue)" cols={[{ key: "n", label: "Product" }, { key: "k", label: "Kind" }, { key: "p", label: "Price" }, { key: "pp", label: "Paise" }, { key: "c", label: "Storefront check" }, { key: "a", label: "Available" }]} rows={rows} empty="No products." total={rows.length} page={1} basePath="/admin/pricing" params={{}} />{note("Read-only on purpose. Amounts are integer paise; the server recomputes every amount from this table and never trusts a client value. Changing a price needs the owner's approval and is done with SQL, then audited.")}</div>;
  }
  if (section === "orders") {
    const st = oneOf(one(sp, "status"), ["pending", "paid", "failed", "refunded", "waived"] as const); const rg = dates();
    let q = db.from("orders").select("id, owner_id, amount_paise, payment_status, created_at", { count: "exact" });
    if (st) q = q.eq("payment_status", st); if (rg.gte) q = q.gte("created_at", rg.gte); if (rg.lt) q = q.lt("created_at", rg.lt);
    const r = await q.order("created_at", { ascending: false }).range(from, to);
    const rows: SRow[] = ((r.data ?? []) as { id: string; owner_id: string; amount_paise: number; payment_status: string; created_at: string }[]).map((x) => ({ o: short(x.id), c: customerLink(x.owner_id), a: rupees(x.amount_paise), s: x.payment_status === "waived" ? "waived (test grant, not revenue)" : x.payment_status, w: d(x.created_at) }));
    return <div>{err(r.error)}<FilterBar action="/admin/orders" fields={[{ name: "status", label: "Payment status", kind: "select", value: st, options: [["pending", "Pending"], ["paid", "Paid"], ["failed", "Failed"], ["refunded", "Refunded"], ["waived", "Waived (test)"]] }, ...dateFields()]} /><ServerTable title="Orders" cols={[{ key: "o", label: "Order" }, { key: "c", label: "Customer" }, { key: "a", label: "Amount" }, { key: "s", label: "Payment status" }, { key: "w", label: "Created (IST)" }]} rows={rows} empty="No orders match. Online payment is not switched on." total={r.count ?? null} page={page} basePath="/admin/orders" params={keep("status", "from", "to")} />{note("Read-only. Orders become paid only through the verified payment path on the server; there is no control here to mark one paid.")}</div>;
  }
  if (section === "payments") {
    const mode = oneOf(one(sp, "mode"), ["test", "live"] as const), st = oneOf(one(sp, "state"), ["pending", "paid", "failed", "refunded", "review", "ambiguous"] as const), rg = dates();
    const sum = (await adminSupabase()?.rpc("commerce_admin_summary", { p_actor: access.user.id }))?.data as Record<"test" | "live", Record<string, number>> | undefined;
    let q = db.from("orders").select("id, owner_id, product_id, amount_paise, payment_status, fulfilment_state, refund_state, provider_order_state, review_reason, is_test, razorpay_order_id, razorpay_payment_id, paid_at, created_at", { count: "exact" }).neq("payment_status", "waived");
    if (mode) q = q.eq("is_test", mode === "test");
    if (st === "review") q = q.or("fulfilment_state.eq.review,review_reason.not.is.null"); else if (st === "ambiguous") q = q.eq("provider_order_state", "ambiguous"); else if (st) q = q.eq("payment_status", st);
    const find = one(sp, "q").trim(); if (/^[0-9a-f-]{4,36}$/i.test(find) && find.length === 36) q = q.eq("id", find); else if (/^(order|pay)_[A-Za-z0-9]{4,40}$/.test(find)) q = find.startsWith("pay_") ? q.eq("razorpay_payment_id", find) : q.eq("razorpay_order_id", find);
    if (rg.gte) q = q.gte("created_at", rg.gte); if (rg.lt) q = q.lt("created_at", rg.lt);
    const r = await q.order("created_at", { ascending: false }).range(from, to);
    type O = { id: string; owner_id: string; product_id: string | null; amount_paise: number; payment_status: string; fulfilment_state: string; refund_state: string; provider_order_state: string; review_reason: string | null; is_test: boolean; razorpay_payment_id: string | null; created_at: string };
    const rows: SRow[] = ((r.data ?? []) as O[]).map((x) => ({ o: <span className="font-mono text-xs" title={x.id}>{short(x.id)}</span>, m: x.is_test ? "TEST" : "live", c: customerLink(x.owner_id), p: s(x.product_id), a: rupees(x.amount_paise), s: x.payment_status, f: x.fulfilment_state, r: x.refund_state, v: x.review_reason ?? (x.provider_order_state === "ambiguous" ? "provider outcome unknown" : "—"), w: d(x.created_at) }));
    const card = (label: string, m: "test" | "live") => { const z = sum?.[m]; return <div key={m} className="rounded-2xl border border-plum/15 bg-white p-4 text-sm" data-testid={`pay-sum-${m}`}><h2 className="text-base font-medium text-midnight">{label}</h2>{z ? <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1"><dt>Captured</dt><dd>{rupees(z.captured_paise)}</dd><dt>Refunded</dt><dd>{rupees(z.refunded_paise)}</dd><dt>Fulfilled orders</dt><dd>{z.fulfilled}</dd><dt>Awaiting payment</dt><dd>{z.pending}</dd><dt>Failed</dt><dd>{z.failed}</dd><dt>Need review</dt><dd>{z.review}</dd><dt>Refunds pending</dt><dd>{z.refund_pending}</dd></dl> : <p className="mt-2 text-charcoal/75">Unavailable (the payments migration may not be applied, or the server credential is missing).</p>}</div>; };
    return <div>{err(r.error)}<div className="mb-4 grid gap-3 sm:grid-cols-2">{card("Real money (live)", "live")}{card("Test mode (not revenue)", "test")}</div><FilterBar action="/admin/payments" fields={[{ name: "mode", label: "Mode", kind: "select", value: mode, options: [["test", "Test"], ["live", "Live"]] }, { name: "state", label: "State", kind: "select", value: st, options: [["pending", "Awaiting payment"], ["paid", "Paid"], ["failed", "Failed"], ["refunded", "Refunded"], ["review", "Needs review"], ["ambiguous", "Provider outcome unknown"]] }, { name: "q", label: "Order or payment id", kind: "text", value: find }, ...dateFields()]} /><ServerTable title="Payments and orders" cols={[{ key: "o", label: "Order" }, { key: "m", label: "Mode" }, { key: "c", label: "Customer" }, { key: "p", label: "Product" }, { key: "a", label: "Amount" }, { key: "s", label: "Payment" }, { key: "f", label: "Fulfilment" }, { key: "r", label: "Refund" }, { key: "v", label: "Review" }, { key: "w", label: "Created (IST)" }]} rows={rows} empty="No payments match." total={r.count ?? null} page={page} basePath="/admin/payments" params={keep("mode", "state", "q", "from", "to")} /><PaymentActions paymentsOn={publicCapabilities().payments} />{note("Times are Asia/Kolkata. Test-mode payments are counted separately and are never revenue. Card, UPI and bank details are never stored: only Razorpay ids, amounts and states.")}</div>;
  }
  if (section === "refunds") {
    const st = oneOf(one(sp, "status"), ["requested", "pending", "processed", "failed"] as const), rg = dates();
    let q = db.from("refunds").select("id, order_id, amount_paise, status, reason, razorpay_refund_id, requested_by, created_at", { count: "exact" });
    if (st) q = q.eq("status", st); if (rg.gte) q = q.gte("created_at", rg.gte); if (rg.lt) q = q.lt("created_at", rg.lt);
    const r = await q.order("created_at", { ascending: false }).range(from, to);
    const rows: SRow[] = ((r.data ?? []) as { id: string; order_id: string; amount_paise: number; status: string; reason: string; razorpay_refund_id: string | null; requested_by: string | null; created_at: string }[]).map((x) => ({ i: short(x.id), o: short(x.order_id), a: rupees(x.amount_paise), s: x.status === "requested" ? "requested (provider outcome not yet known)" : x.status, rs: x.reason, p: x.razorpay_refund_id ?? "—", w: d(x.created_at) }));
    return <div>{err(r.error)}<FilterBar action="/admin/refunds" fields={[{ name: "status", label: "Status", kind: "select", value: st, options: ["requested", "pending", "processed", "failed"].map((x) => [x, x] as const) }, ...dateFields()]} /><ServerTable title="Refunds" cols={[{ key: "i", label: "Refund" }, { key: "o", label: "Order" }, { key: "a", label: "Amount" }, { key: "s", label: "Status" }, { key: "rs", label: "Reason" }, { key: "p", label: "Razorpay refund" }, { key: "w", label: "Created (IST)" }]} rows={rows} empty="No refunds yet." total={r.count ?? null} page={page} basePath="/admin/refunds" params={keep("status", "from", "to")} />{note("Refunds are requested from the Payments page, by an administrator, one at a time. A processed refund does not revoke credits or unpublish gifts; that needs an approved refund-access policy.")}</div>;
  }
  if (section === "webhooks") {
    const st = oneOf(one(sp, "status"), ["received", "processed", "ignored", "failed"] as const), rg = dates();
    let q = db.from("payment_events").select("razorpay_event_id, event, status, attempts, error, payment_id, received_at, processed_at", { count: "exact" });
    if (st) q = q.eq("status", st); if (rg.gte) q = q.gte("received_at", rg.gte); if (rg.lt) q = q.lt("received_at", rg.lt);
    const r = await q.order("received_at", { ascending: false }).range(from, to);
    const rows: SRow[] = ((r.data ?? []) as Record<string, string | number | null>[]).map((x) => ({ e: s(x.razorpay_event_id), t: s(x.event), s: s(x.status), n: s(x.attempts), er: s(x.error), w: d(String(x.received_at)) }));
    return <div>{err(r.error)}<FilterBar action="/admin/webhooks" fields={[{ name: "status", label: "Status", kind: "select", value: st, options: ["received", "processed", "ignored", "failed"].map((x) => [x, x] as const) }, ...dateFields()]} /><ServerTable title="Webhook events" cols={[{ key: "e", label: "Event id" }, { key: "t", label: "Event" }, { key: "s", label: "Status" }, { key: "n", label: "Attempts" }, { key: "er", label: "Last error" }, { key: "w", label: "Received (IST)" }]} rows={rows} empty="No webhook events recorded yet." total={r.count ?? null} page={page} basePath="/admin/webhooks" params={keep("status", "from", "to")} />{note("A failed event is retried by Razorpay and is safe to repeat. Only a short summary is kept: no card, UPI or bank details and no full payloads.")}</div>;
  }
  if (section === "entitlements") {
    const st = oneOf(one(sp, "status"), ["unused", "attached", "consumed", "revoked"] as const);
    let q = db.from("entitlements").select("id, owner_id, template_id, status, gift_id, consumed_at, created_at", { count: "exact" });
    if (st) q = q.eq("status", st);
    const r = await q.order("created_at", { ascending: false }).range(from, to);
    const rows: SRow[] = ((r.data ?? []) as Record<string, string | null>[]).map((x) => ({ i: short(x.id), c: customerLink(x.owner_id), t: s(x.template_id), s: s(x.status), g: x.gift_id ? short(x.gift_id) : "—", w: d(x.created_at) }));
    return <div>{err(r.error)}<FilterBar action="/admin/entitlements" fields={[{ name: "status", label: "Status", kind: "select", value: st, options: ["unused", "attached", "consumed", "revoked"].map((x) => [x, x] as const) }]} /><ServerTable title="Entitlements (publish credits)" cols={[{ key: "i", label: "Entitlement" }, { key: "c", label: "Customer" }, { key: "t", label: "Template" }, { key: "s", label: "Status" }, { key: "g", label: "Gift" }, { key: "w", label: "Created (IST)" }]} rows={rows} empty="No entitlements yet." total={r.count ?? null} page={page} basePath="/admin/entitlements" params={keep("status")} />{note("Credits come from paid orders (when payment is enabled) or from an audited zero-amount test grant made with SQL. They cannot be created from this screen.")}</div>;
  }
  if (section === "storage") {
    // Totals only: account ids and byte counts. No file names, paths, content or signed links, so staff cannot browse anyone's private media.
    const r = await db.rpc("admin_storage_overview", { p_limit: 100 });
    const rows = ((r.data ?? []) as { owner_id: string; assets: number | string; library_bytes: number | string; gift_photo_bytes: number | string; quota_bytes: number | string }[]);
    return (
      <div>
        {err(r.error)}
        <h1 className="text-2xl font-medium text-midnight">Media storage</h1>
        <p className="mt-2 text-sm text-charcoal/80">Usage per account, largest first (top 100). Only totals are shown; private files, names and links are not visible here. Changing a limit is recorded in the audit log.</p>
        {rows.length === 0 ? <p className="mt-4 text-sm">No accounts yet.</p> : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-plum/15 bg-white">
            <table className="w-full text-left text-sm"><thead className="text-xs uppercase tracking-wider text-charcoal/70"><tr><th className="p-3">Account</th><th className="p-3">Items</th><th className="p-3">Library</th><th className="p-3">Photos in gifts</th><th className="p-3">Limit</th>{isAdmin && <th className="p-3">Set limit</th>}</tr></thead>
              <tbody>{rows.map((x) => (
                <tr key={x.owner_id} className="border-t border-plum/10">
                  <td className="p-3">{customerLink(x.owner_id)}</td><td className="p-3">{String(x.assets)}</td><td className="p-3">{mib(x.library_bytes)}</td><td className="p-3">{mib(x.gift_photo_bytes)}</td><td className="p-3">{mib(x.quota_bytes)}</td>
                  {isAdmin && <td className="p-3"><form action={setQuota} className="flex flex-wrap items-center gap-2"><input type="hidden" name="owner" value={x.owner_id} /><label className="sr-only" htmlFor={`q-${x.owner_id}`}>New limit in MiB</label><input id={`q-${x.owner_id}`} name="mib" type="number" min={0} max={5120} step={50} placeholder="MiB" className="h-10 w-24 rounded-lg border border-plum/25 px-2" /><label className="sr-only" htmlFor={`r-${x.owner_id}`}>Reason</label><input id={`r-${x.owner_id}`} name="reason" placeholder="Reason" minLength={3} maxLength={200} className="h-10 w-40 rounded-lg border border-plum/25 px-2" /><button className="min-h-10 rounded-full border border-plum/25 px-4 text-plum">Save</button></form></td>}
                </tr>))}</tbody></table>
          </div>
        )}
        <p className="mt-3 text-xs text-charcoal/75">The default limit, item cap and hourly upload cap are set in the database (media_settings). Orphaned-object cleanup is a separate, approved operation and is not run from here.</p>
      </div>
    );
  }
  if (section === "audit") {
    const action = likeEscape(one(sp, "action")); const rg = dates();
    let q = db.from("audit_logs").select("id, actor_id, action, entity, entity_id, created_at", { count: "exact" });
    if (action) q = q.ilike("action", `${action}%`); if (rg.gte) q = q.gte("created_at", rg.gte); if (rg.lt) q = q.lt("created_at", rg.lt);
    const r = await q.order("created_at", { ascending: false }).range(from, to);
    const rows: SRow[] = ((r.data ?? []) as Record<string, string | null>[]).map((x) => ({ w: d(x.created_at), a: s(x.action), e: `${s(x.entity)} ${short(x.entity_id)}`, c: x.actor_id ? customerLink(x.actor_id) : "system" }));
    return <div>{err(r.error)}<FilterBar action="/admin/audit" fields={[{ name: "action", label: "Event starts with", kind: "text", value: one(sp, "action") }, ...dateFields()]} /><ServerTable title="Audit log" cols={[{ key: "w", label: "When (IST)" }, { key: "a", label: "Event" }, { key: "e", label: "Target" }, { key: "c", label: "Actor" }]} rows={rows} empty="No audit entries match." total={r.count ?? null} page={page} basePath="/admin/audit" params={keep("action", "from", "to")} />{note("Entries are append-only: the database refuses edits and deletes. Event details are not displayed, so nothing sensitive can leak through this page.")}</div>;
  }
  if (section === "email") {
    if (!isAdmin) notFound();
    const admin = adminSupabase();
    const cfg = testConfig();
    const mode = mailerMode();
    const prepareId = UUID.test(one(sp, "confirm") ?? "") ? one(sp, "confirm")! : null;
    const conf = UUID.test(one(sp, "c") ?? "") ? one(sp, "c")! : null;
    const done = one(sp, "done");
    const cand = admin ? await admin.rpc("email_test_candidates", { p_actor: access.user.id, p_allowed: cfg.recipient || null, p_limit: 25 }) : null;
    const hb = await db.from("ops_heartbeats").select("job, ok, mode, at").in("job", ["email", "smtp_verify"]).order("at", { ascending: false }).limit(20);
    const lastOf = (job: string, okOnly: boolean) => ((hb.data ?? []) as { job: string; ok: boolean; at: string }[]).find((h) => h.job === job && (!okOnly || h.ok));
    const rv = admin ? await admin.rpc("email_review_queue", { p_actor: access.user.id, p_limit: 50 }) : null;
    const review = ((rv?.data ?? []) as { id: string; template: string; delivery_state: string; attempts: number; last_error: string | null; last_attempt_at: string | null; recipient_masked: string; retryable: boolean }[]);
    const rows = ((cand?.data ?? []) as { id: string; template: string; status: string; delivery_state: string; attempts: number; created_at: string; recipient_masked: string; is_test_recipient: boolean; provider_message_id: string | null; last_error: string | null; mailbox_confirmed_at: string | null }[]);
    const stages: [string, string][] = [
      ["SMTP configured", mailerMode({ ...process.env, EMAIL_DRY_RUN: "false" }).mode === "smtp" ? "Settings present (values are never shown)" : `Not yet: ${missingSmtp().join(", ") || "EMAIL_ENABLED"}`],
      ["Regular worker", mode.mode === "smtp" ? "LIVE SENDING" : mode.mode === "dry-run" ? "Dry-run: nothing is sent" : `Off (${mode.reason ?? ""})`],
      ["Last worker pass (observed)", lastOf("email", true) ? `${d(lastOf("email", true)!.at)} (${(lastOf("email", true) as unknown as { mode: string }).mode})` : "None recorded yet"],
      ["SMTP connection verified (observed)", lastOf("smtp_verify", true) ? d(lastOf("smtp_verify", true)!.at) : "Not verified yet"],
      ["Controlled test send", cfg.ready ? `Enabled for one approved recipient` : `Disabled: ${cfg.why}`],
    ];
    return (
      <div data-testid="email-admin">
        <h1 className="text-3xl font-medium text-midnight">Email delivery</h1>
        <p className="mt-2 text-sm text-charcoal/80">Each step below is a separate fact. <strong>Accepted</strong> means the mail server took the message; only you can confirm it reached a mailbox. Times are Asia/Kolkata.</p>
        <ul className="mt-4 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white text-sm">{stages.map(([k, v]) => <li key={k} className="flex flex-wrap justify-between gap-2 px-4 py-2.5"><strong>{k}</strong><span className="text-charcoal/85">{v}</span></li>)}</ul>
        <form action={verifySmtpAction} className="mt-3"><button className="btn btn-ghost !min-h-10 text-sm" disabled={missingSmtp().length > 0} data-testid="smtp-verify">Verify SMTP connection (sends nothing)</button></form>
        {done && <div className="mt-4" role="status" data-testid="email-result"><Notice tone={done === "smtp_accepted" || done === "verified" || done === "confirmed" ? "info" : "warn"} title="Result">{({ smtp_accepted: "The mail server accepted the message. Check the mailbox, then use “Mailbox received it”.", smtp_rejected: "The server permanently refused the message. It will not be retried.", failed: "Nothing was sent (connection or login problem). It can be tried again.", uncertain: "The outcome is unknown. It will NOT be retried automatically. Check the mailbox before doing anything else.", not_claimed: "Nothing was sent: the confirmation expired, was already used, or the row changed.", blocked: "Nothing was sent: the test path is not enabled.", verified: "SMTP connection verified. Nothing was sent.", verify_failed: "The SMTP connection could not be verified.", confirmed: "Recorded: you confirmed the mailbox received it." } as Record<string, string>)[done] ?? "Done."}</Notice></div>}
        {prepareId && conf && (() => { const r = rows.find((x) => x.id === prepareId); return (
          <form action={sendTestAction} className="mt-5 rounded-2xl border-2 border-plum/40 bg-lavender/30 p-4 text-sm" data-testid="email-confirm">
            <h2 className="text-lg font-medium text-midnight">Confirm one real email</h2>
            <p className="mt-1">This will send <strong>{r?.template ?? "this email"}</strong> to <strong>{r?.recipient_masked ?? "the approved test recipient"}</strong> through the real mail server, once. Nothing else is claimed or sent. The confirmation is valid for two minutes.</p>
            <input type="hidden" name="id" value={prepareId} /><input type="hidden" name="c" value={conf} />
            <label className="mt-3 block">Type <code>SEND</code> to confirm <input name="phrase" autoComplete="off" className="mt-1 block w-40 rounded-lg border border-plum/30 px-3 py-2" data-testid="email-phrase" /></label>
            <div className="mt-3 flex gap-2"><button className="btn btn-primary !min-h-10 text-sm" data-testid="email-send">Send this one email</button><Link className="btn btn-ghost !min-h-10 text-sm" href="/admin/email">Cancel</Link></div>
          </form>); })()}
        {review.length > 0 && (
          <section className="mt-8" aria-labelledby="review-h" data-testid="email-review">
            <h2 id="review-h" className="text-lg font-medium text-midnight">Needs administrator review ({review.length})</h2>
            <p className="mt-1 text-sm text-charcoal/80"><strong>Uncertain</strong> means the attempt was interrupted or timed out after the mail server may have taken the message, so it may already have been delivered. These are never resent automatically. Resending can deliver a duplicate: check with the recipient first, then give a written reason. <strong>Rejected</strong> and <strong>failed</strong> messages were not delivered.</p>
            <ul className="mt-2 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white text-sm">
              {review.map((r) => (
                <li key={r.id} className="px-4 py-3" data-state={r.delivery_state}>
                  <strong>{r.template}</strong> → {r.recipient_masked} · <span className="rounded-full bg-lavender px-2 py-0.5 text-xs">{r.delivery_state}{r.retryable ? " · will retry automatically" : ""}</span>
                  <div className="text-xs text-charcoal/75">{r.attempts} attempt(s){r.last_attempt_at ? ` · last ${d(r.last_attempt_at)}` : ""}{r.last_error ? ` · ${r.last_error}` : ""}</div>
                  {!r.retryable && r.delivery_state !== "smtp_accepted" && r.delivery_state !== "mailbox_confirmed" && (
                    <form action={requeueAction} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <label className="text-xs">Reason (required)<input name="reason" minLength={10} required className="mt-1 block w-64 rounded-lg border border-plum/30 px-3 py-2 text-sm" /></label>
                      <label className="text-xs">Type RESEND<input name="phrase" autoComplete="off" className="mt-1 block w-24 rounded-lg border border-plum/30 px-3 py-2 text-sm" /></label>
                      <button className="btn btn-ghost !min-h-10 text-sm">Queue for resend</button>
                    </form>)}
                </li>))}
            </ul>
          </section>)}
        <h2 className="mt-8 text-lg font-medium text-midnight">Recent queue (newest first)</h2>
        <ul className="mt-2 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white text-sm" data-testid="email-queue">
          {rows.length === 0 && <li className="px-4 py-3 text-charcoal/80">The email queue is empty{cand?.error ? " (or migration 0010 has not been applied yet)" : ""}.</li>}
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5" data-row={short(r.id)} data-state={r.delivery_state}>
              <span className="min-w-0"><strong>{r.template}</strong> → {r.recipient_masked}{r.is_test_recipient ? " (approved test recipient)" : ""}<br /><span className="text-xs text-charcoal/75">{d(r.created_at)} · status {r.status} · delivery {r.delivery_state} · attempts {r.attempts}{r.provider_message_id ? ` · id ${r.provider_message_id.slice(0, 40)}` : ""}{r.last_error ? ` · ${r.last_error}` : ""}</span></span>
              <span className="flex gap-2">
                {cfg.ready && r.is_test_recipient && ["pending", "failed"].includes(r.status) && ["queued", "failed"].includes(r.delivery_state) && <form action={prepareTestAction}><input type="hidden" name="id" value={r.id} /><button className="btn btn-ghost !min-h-10 text-sm" data-testid="email-prepare">Test send…</button></form>}
                {["smtp_accepted", "uncertain"].includes(r.delivery_state) && <form action={confirmMailboxAction}><input type="hidden" name="id" value={r.id} /><button className="btn btn-ghost !min-h-10 text-sm">Mailbox received it</button></form>}
              </span>
            </li>))}
        </ul>
      </div>
    );
  }

  if (section === "status") {
    if (!isAdmin) notFound();
    const caps = await systemStatus(db);
    return (
      <div>
        <h1 className="text-3xl font-medium text-midnight">System status</h1>
        <p className="mt-2 text-sm text-charcoal/80">Checked just now, for this page only. <strong>Verified</strong> means something was actually exercised in this request. <strong>Configured</strong> means settings exist and nothing was tested. No keys, secrets or addresses are shown.</p>
        <ul className="mt-5 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white" data-testid="system-status">
          {caps.map((c) => <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm" data-cap={c.id} data-state={c.state}><span className="min-w-0 flex-1"><strong>{c.label}</strong><br /><span className="text-charcoal/80">{c.detail}</span></span><span className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${STATE_TONE[c.state]}`}>{c.state}</span></li>)}
        </ul>
      </div>
    );
  }
  const sc = serverCapabilities();
  return <div><h1 className="text-3xl font-medium text-midnight">Platform settings</h1><dl className="mt-4 space-y-2 text-sm"><div>Database (server): <strong>{sc.database ? "configured" : "not configured"}</strong></div><div>Payments (server): <strong>{sc.payments ? `configured (${sc.mode})` : "not configured"}</strong></div><div>Missing variables: <strong>{missingEnv().join(", ") || "none"}</strong></div></dl></div>;
}
