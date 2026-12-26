import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { AdminTable } from "@/components/admin/AdminTable";
import { Notice } from "@/components/shell/AppShell";
import { CAPABILITY_LABELS, publicCapabilities } from "@/lib/config";
import { SECTIONS } from "@/lib/admin-sections";
import { SUPPORT_SECTIONS, adminAccess } from "@/lib/server/admin";
import { missingEnv, serverCapabilities } from "@/lib/server/env";
import { adminSupabase } from "@/lib/supabase/admin";

type Real = Extract<Awaited<ReturnType<typeof adminAccess>>, { mode: "real" }>;
type Row = Record<string, string>;
const d = (v: unknown) => (v ? new Date(String(v)).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
const s = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const rupees = (paise: unknown) => (typeof paise === "number" ? `₹${(paise / 100).toLocaleString("en-IN")}` : "Not set");
const short = (v: unknown) => String(v ?? "").slice(0, 8);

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

async function setQuota(form: FormData) {
  "use server";
  const a = await adminAccess();
  if (a.mode !== "real" || !a.roles.includes("admin")) return;  // support can view totals but cannot change limits; the database function checks again
  const owner = String(form.get("owner") ?? "");
  const mib = Number(form.get("mib"));
  const reason = String(form.get("reason") ?? "").trim().slice(0, 200);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner) || !Number.isFinite(mib) || mib < 0 || mib > 5120 || reason.length < 3) return;
  await a.db.rpc("admin_set_account_quota", { p_owner: owner, p_bytes: Math.round(mib * 1048576), p_reason: reason }); // audited inside the function
  revalidatePath("/admin/storage");
}
const mib = (b: unknown) => `${(Number(b ?? 0) / 1048576).toFixed(1)} MiB`;

function Toggle({ table, id, available }: { table: "templates" | "products"; id: string; available: boolean }) {
  return (
    <form action={toggleAvailability}>
      <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><input type="hidden" name="available" value={String(!available)} />
      <button className="min-h-11 rounded-full border border-plum/25 px-4 text-sm text-plum">{available ? "Disable" : "Enable"}</button>
    </form>
  );
}

export async function RealSection({ section, access }: { section: string; access: Real }) {
  if (!SECTIONS.some(([id]) => id === section)) notFound();
  if (!access.roles.includes("admin") && !SUPPORT_SECTIONS.has(section)) notFound();
  const db = access.db;
  const err = (e: { message?: string } | null) => (e ? <Notice tone="warn" title="Couldn't load this section">The database refused or failed the query. Check that the role and grants are in place (see the setup guide).</Notice> : null);
  const table = (title: string, cols: { key: string; label: string }[], rows: Row[], empty: string) => <AdminTable title={title} cols={cols} rows={rows} empty={empty} />;

  if (section === "overview") {
    const count = async (t: string, f?: (q: ReturnType<typeof db.from>) => unknown) => { const q = db.from(t).select("id", { count: "exact", head: true }); const r = await (f ? (f(q as never) as typeof q) : q); return r.error ? "unavailable" : String(r.count ?? 0); };
    const [customers, gifts, published, enq, pending] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }).then((r) => (r.error ? "unavailable" : String(r.count ?? 0))),
      count("gifts"),
      db.from("gifts").select("id", { count: "exact", head: true }).eq("status", "published").then((r) => (r.error ? "unavailable" : String(r.count ?? 0))),
      count("enquiries"),
      db.from("notification_outbox").select("id", { count: "exact", head: true }).in("status", ["pending", "failed"]).then((r) => (r.error ? "unavailable" : String(r.count ?? 0))),
    ]);
    const pc = publicCapabilities();
    return (
      <div>
        <h1 className="text-3xl font-medium text-midnight">Overview</h1>
        <ul className="mt-6 grid gap-3 sm:grid-cols-3">
          {([["Customers", customers], ["Gifts", gifts], ["Published", published], ["Enquiries", enq], ["Notifications waiting", pending]] as const).map(([k, v]) => <li key={k} className="rounded-2xl border border-plum/15 bg-white px-4 py-3 text-sm"><span className="text-charcoal/75">{k}</span><br /><strong className="text-2xl">{v}</strong></li>)}
        </ul>
        <p className="mt-6 text-sm text-charcoal/80">Revenue is not shown: online payment is not switched on, so there are no payments to report.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">{(Object.keys(pc) as (keyof typeof pc)[]).map((k) => <li key={k} className="rounded-2xl border border-plum/15 bg-white px-4 py-3 text-sm"><span className="font-medium">{CAPABILITY_LABELS[k]}</span><br />{pc[k] ? "On" : "Off"}</li>)}</ul>
      </div>
    );
  }
  if (section === "customers") {
    const [p, r] = await Promise.all([db.from("profiles").select("id, display_name, created_at").order("created_at", { ascending: false }).limit(500), db.from("user_roles").select("user_id, role")]);
    const roles = new Map<string, string[]>(); for (const x of (r.data ?? []) as { user_id: string; role: string }[]) roles.set(x.user_id, [...(roles.get(x.user_id) ?? []), x.role]);
    const rows = ((p.data ?? []) as { id: string; display_name: string | null; created_at: string }[]).map((x) => ({ n: s(x.display_name), i: short(x.id), r: (roles.get(x.id) ?? []).join(", ") || "customer", j: d(x.created_at) }));
    return <div>{err(p.error)}{table("Customers", [{ key: "n", label: "Display name" }, { key: "i", label: "Account id" }, { key: "r", label: "Roles" }, { key: "j", label: "Joined" }], rows, "No customers yet.")}<p className="mt-3 text-sm text-charcoal/80">Email addresses live in the authentication service and are not copied here. Role changes are made with SQL (see the setup guide).</p></div>;
  }
  if (section === "gifts" || section === "published") {
    let q = db.from("gifts").select("id, owner_id, template_id, status, slug, created_at, updated_at, published_at, expires_at").order("updated_at", { ascending: false }).limit(500);
    if (section === "published") q = q.in("status", ["published", "unpublished"]);
    const r = await q;
    const rows = ((r.data ?? []) as Record<string, string>[]).map((x) => ({ i: short(x.id), o: short(x.owner_id), t: s(x.template_id), s: s(x.status), l: x.slug ? `/g/${x.slug}` : "—", u: d(x.updated_at), p: d(x.published_at), e: d(x.expires_at) }));
    return <div>{err(r.error)}{table(section === "gifts" ? "Gifts" : "Published gifts", [{ key: "i", label: "Gift" }, { key: "o", label: "Owner" }, { key: "t", label: "Template" }, { key: "s", label: "Status" }, ...(section === "published" ? [{ key: "l", label: "Link" }, { key: "p", label: "Published" }, { key: "e", label: "Expires" }] : [{ key: "u", label: "Updated" }])], rows, "Nothing here yet.")}<p className="mt-3 text-sm text-charcoal/80">Gift content, photographs and messages are private to the customer and are deliberately not shown to administrators.</p></div>;
  }
  if (section === "enquiries") {
    const r = await db.from("enquiries").select("id, type, name, email, phone, product_name, message, source_page, created_at, spam_suspected").order("created_at", { ascending: false }).limit(500);
    const rows = ((r.data ?? []) as Record<string, unknown>[]).map((x) => ({ w: d(x.created_at), t: s(x.type), n: s(x.name), e: s(x.email), p: s(x.product_name), m: s(x.message).slice(0, 140), f: x.spam_suspected ? "suspected spam" : "" }));
    return <div>{err(r.error)}{table("Enquiries", [{ key: "w", label: "Received" }, { key: "t", label: "Type" }, { key: "n", label: "Name" }, { key: "e", label: "Email" }, { key: "p", label: "Product" }, { key: "m", label: "Message" }, { key: "f", label: "Flag" }], rows, "No enquiries yet.")}</div>;
  }
  if (section === "notifications") {
    const r = await db.from("notification_outbox").select("id, status, attempts, next_attempt_at, last_http_status, delivered_at, created_at, enquiries(type)").order("created_at", { ascending: false }).limit(500);
    const rows = ((r.data ?? []) as unknown as { id: string; status: string; attempts: number; next_attempt_at: string; last_http_status: number | null; delivered_at: string | null; created_at: string; enquiries: { type: string } | null }[]).map((x) => ({ w: d(x.created_at), t: s(x.enquiries?.type), s: x.status, a: String(x.attempts), h: s(x.last_http_status), n: x.status === "sent" || x.status === "abandoned" ? "—" : d(x.next_attempt_at), v: d(x.delivered_at) }));
    return <div>{err(r.error)}{table("Notification delivery", [{ key: "w", label: "Created" }, { key: "t", label: "Enquiry type" }, { key: "s", label: "Status" }, { key: "a", label: "Attempts" }, { key: "h", label: "Last HTTP" }, { key: "n", label: "Next attempt" }, { key: "v", label: "Delivered" }], rows, "No notifications yet.")}<p className="mt-3 text-sm text-charcoal/80">“Sent” means the provider accepted the request (HTTP 2xx). It does not prove the mailbox received it.</p></div>;
  }
  if (section === "templates") {
    const r = await db.from("templates").select("id, name, available, price_paise").order("name");
    const list = (r.data ?? []) as { id: string; name: string; available: boolean; price_paise: number | null }[];
    return <div>{err(r.error)}<h1 className="text-2xl font-medium text-midnight">Templates</h1><ul className="mt-4 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white">{list.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span><strong>{t.name}</strong> <span className="text-charcoal/75">· {t.available ? "available" : "unavailable"} · {rupees(t.price_paise)}</span></span>{access.roles.includes("admin") && <Toggle table="templates" id={t.id} available={t.available} />}</li>)}</ul></div>;
  }
  if (section === "packs") {
    const [p, m] = await Promise.all([db.from("products").select("id, name, price_paise, available").eq("kind", "pack").order("name"), db.from("pack_members").select("pack_id, template_id, position").order("position")]);
    const mem = new Map<string, string[]>(); for (const x of (m.data ?? []) as { pack_id: string; template_id: string }[]) mem.set(x.pack_id, [...(mem.get(x.pack_id) ?? []), x.template_id]);
    const list = (p.data ?? []) as { id: string; name: string; price_paise: number; available: boolean }[];
    return <div>{err(p.error)}<h1 className="text-2xl font-medium text-midnight">Gift packs</h1><ul className="mt-4 divide-y divide-plum/10 rounded-2xl border border-plum/15 bg-white">{list.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span><strong>{x.name}</strong> <span className="text-charcoal/75">· {x.available ? "available" : "unavailable"} · {rupees(x.price_paise)}<br />{(mem.get(x.id) ?? []).join(" + ")}</span></span>{access.roles.includes("admin") && <Toggle table="products" id={x.id} available={x.available} />}</li>)}</ul></div>;
  }
  if (section === "pricing") {
    const r = await db.from("products").select("id, kind, name, price_paise, available").order("kind").order("name");
    const rows = ((r.data ?? []) as { id: string; kind: string; name: string; price_paise: number; available: boolean }[]).map((x) => ({ n: x.name, k: x.kind, p: rupees(x.price_paise), pp: String(x.price_paise), a: x.available ? "yes" : "no" }));
    return <div>{err(r.error)}{table("Pricing (catalogue)", [{ key: "n", label: "Product" }, { key: "k", label: "Kind" }, { key: "p", label: "Price" }, { key: "pp", label: "Paise" }, { key: "a", label: "Available" }], rows, "No products.")}<p className="mt-3 text-sm text-charcoal/80">Read-only here on purpose. Amounts are integer paise; the server recomputes every amount from this table and never trusts a client value. Price changes are made by an administrator with SQL and are audited.</p></div>;
  }
  if (section === "orders") {
    const r = await db.from("orders").select("id, owner_id, amount_paise, payment_status, razorpay_order_id, created_at").order("created_at", { ascending: false }).limit(500);
    const rows = ((r.data ?? []) as { id: string; owner_id: string; amount_paise: number; payment_status: string; razorpay_order_id: string | null; created_at: string }[]).map((x) => ({ o: short(x.id), c: short(x.owner_id), a: rupees(x.amount_paise), s: x.payment_status === "waived" ? "waived (test grant)" : x.payment_status, w: d(x.created_at) }));
    return <div>{err(r.error)}{table("Orders", [{ key: "o", label: "Order" }, { key: "c", label: "Customer" }, { key: "a", label: "Amount" }, { key: "s", label: "Payment status" }, { key: "w", label: "Created" }], rows, "No orders yet. Online payment is not switched on.")}</div>;
  }
  if (section === "entitlements") {
    const r = await db.from("entitlements").select("id, owner_id, template_id, status, gift_id, consumed_at, created_at").order("created_at", { ascending: false }).limit(500);
    const rows = ((r.data ?? []) as Record<string, string | null>[]).map((x) => ({ i: short(x.id), c: short(x.owner_id), t: s(x.template_id), s: s(x.status), g: x.gift_id ? short(x.gift_id) : "—", w: d(x.created_at) }));
    return <div>{err(r.error)}{table("Entitlements (publish credits)", [{ key: "i", label: "Entitlement" }, { key: "c", label: "Customer" }, { key: "t", label: "Template" }, { key: "s", label: "Status" }, { key: "g", label: "Gift" }, { key: "w", label: "Created" }], rows, "No entitlements yet.")}<p className="mt-3 text-sm text-charcoal/80">Credits come from paid orders (when payment is enabled) or from an audited zero-amount test grant made with SQL. They cannot be created from this screen.</p></div>;
  }
  if (section === "storage") {
    // Totals only. This view lists account ids and byte counts: no file names, no paths, no content, no signed links, so support
    // and admin staff can monitor usage and set limits without being able to browse anyone's private media.
    const r = await db.rpc("admin_storage_overview", { p_limit: 100 });
    const rows = ((r.data ?? []) as { owner_id: string; assets: number | string; library_bytes: number | string; gift_photo_bytes: number | string; quota_bytes: number | string }[]);
    const isAdmin = access.roles.includes("admin");
    return (
      <div>
        {err(r.error)}
        <h1 className="text-2xl font-medium text-midnight">Media storage</h1>
        <p className="mt-2 text-sm text-charcoal/80">Usage per account, largest first. Only totals are shown; private files, names and links are not visible here. Changing a limit is recorded in the audit log.</p>
        {rows.length === 0 ? <p className="mt-4 text-sm">No accounts yet.</p> : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-plum/15 bg-white">
            <table className="w-full text-left text-sm"><thead className="text-xs uppercase tracking-wider text-charcoal/70"><tr><th className="p-3">Account</th><th className="p-3">Items</th><th className="p-3">Library</th><th className="p-3">Photos in gifts</th><th className="p-3">Limit</th>{isAdmin && <th className="p-3">Set limit</th>}</tr></thead>
              <tbody>{rows.map((x) => (
                <tr key={x.owner_id} className="border-t border-plum/10">
                  <td className="p-3 font-mono text-xs">{short(x.owner_id)}</td><td className="p-3">{String(x.assets)}</td><td className="p-3">{mib(x.library_bytes)}</td><td className="p-3">{mib(x.gift_photo_bytes)}</td><td className="p-3">{mib(x.quota_bytes)}</td>
                  {isAdmin && <td className="p-3"><form action={setQuota} className="flex flex-wrap items-center gap-2"><input type="hidden" name="owner" value={x.owner_id} /><label className="sr-only" htmlFor={`q-${x.owner_id}`}>New limit in MiB</label><input id={`q-${x.owner_id}`} name="mib" type="number" min={0} max={5120} step={50} placeholder="MiB" className="h-10 w-24 rounded-lg border border-plum/25 px-2" /><label className="sr-only" htmlFor={`r-${x.owner_id}`}>Reason</label><input id={`r-${x.owner_id}`} name="reason" placeholder="Reason" minLength={3} maxLength={200} className="h-10 w-40 rounded-lg border border-plum/25 px-2" /><button className="min-h-10 rounded-full border border-plum/25 px-4 text-plum">Save</button></form></td>}
                </tr>))}</tbody></table>
          </div>
        )}
        <p className="mt-3 text-xs text-charcoal/75">The default limit, item cap and hourly upload cap are set in the database (media_settings). Account ids are shortened; use the Customers section to identify an account.</p>
      </div>
    );
  }
  if (section === "audit") {
    const r = await db.from("audit_logs").select("id, actor_id, action, entity, entity_id, created_at").order("created_at", { ascending: false }).limit(500);
    const rows = ((r.data ?? []) as Record<string, string | null>[]).map((x) => ({ w: d(x.created_at), a: s(x.action), e: `${s(x.entity)} ${short(x.entity_id)}`, c: short(x.actor_id) || "system" }));
    return <div>{err(r.error)}{table("Audit log", [{ key: "w", label: "When" }, { key: "a", label: "Action" }, { key: "e", label: "Entity" }, { key: "c", label: "Actor" }], rows, "No audit entries yet.")}</div>;
  }
  const sc = serverCapabilities();
  return <div><h1 className="text-3xl font-medium text-midnight">Platform settings</h1><dl className="mt-4 space-y-2 text-sm"><div>Database (server): <strong>{sc.database ? "configured" : "not configured"}</strong></div><div>Payments (server): <strong>{sc.payments ? `configured (${sc.mode})` : "not configured"}</strong></div><div>Missing variables: <strong>{missingEnv().join(", ") || "none"}</strong></div></dl></div>;
}
