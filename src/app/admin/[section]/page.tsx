import { notFound } from "next/navigation";
import { AdminTable } from "@/components/admin/AdminTable";
import { Notice } from "@/components/shell/AppShell";
import { publicCapabilities, CAPABILITY_LABELS } from "@/lib/config";
import { missingEnv, serverCapabilities } from "@/lib/server/env";
import { TEMPLATES } from "@/lib/templates/registry";
import { displayPricePaise } from "@/lib/pricing";
import { SECTIONS } from "@/lib/admin-sections";
import { adminAccess } from "@/lib/server/admin";
import { RealSection } from "./real";

const DEMO = "Fixture rows for demonstration only. No customer records exist.";
const fixtures: Record<string, { cols: { key: string; label: string }[]; rows: Record<string, string>[] }> = {
  customers: { cols: [{ key: "n", label: "Name" }, { key: "e", label: "Email" }, { key: "j", label: "Joined" }], rows: Array.from({ length: 8 }, (_, i) => ({ n: `Fixture customer ${i + 1}`, e: `fixture${i + 1}@example.invalid`, j: `2026-01-${String(i + 10)}` })) },
  gifts: { cols: [{ key: "n", label: "Gift" }, { key: "t", label: "Template" }, { key: "s", label: "Status" }], rows: Array.from({ length: 7 }, (_, i) => ({ n: `Fixture gift ${i + 1}`, t: TEMPLATES[i % 12]!.name, s: ["draft", "published", "unpublished", "archived"][i % 4]! })) },
  orders: { cols: [{ key: "o", label: "Order" }, { key: "a", label: "Amount" }, { key: "s", label: "Status" }], rows: Array.from({ length: 6 }, (_, i) => ({ o: `FIXTURE-${i + 1}`, a: "fixture", s: ["paid", "failed", "pending", "refunded"][i % 4]! })) },
  payments: { cols: [{ key: "p", label: "Payment" }, { key: "o", label: "Order" }, { key: "s", label: "Status" }], rows: Array.from({ length: 6 }, (_, i) => ({ p: `fixture-pay-${i + 1}`, o: `FIXTURE-${i + 1}`, s: ["captured", "failed"][i % 2]! })) },
  responses: { cols: [{ key: "g", label: "Gift" }, { key: "k", label: "Kind" }, { key: "w", label: "When" }], rows: Array.from({ length: 5 }, (_, i) => ({ g: `Fixture gift ${i + 1}`, k: ["rsvp", "reaction", "proposal"][i % 3]!, w: "2026-02-01" })) },
  discounts: { cols: [{ key: "c", label: "Code" }, { key: "k", label: "Kind" }, { key: "v", label: "Value" }], rows: [{ c: "FIXTURE10", k: "percent", v: "10" }] },
};

export default async function Section({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { section } = await params;
  const sp = await searchParams;
  if (!SECTIONS.some(([id]) => id === section)) notFound();
  const access = await adminAccess();
  if (access.mode === "real") return <RealSection section={section} access={access} sp={sp} />;
  if (access.mode !== "demo") notFound(); // the layout already refused; this keeps the page safe on its own
  const sc = serverCapabilities();
  const pc = publicCapabilities();
  if (section === "overview") return (
    <div>
      <h1 className="text-3xl font-medium text-midnight">Overview</h1>
      <div className="mt-4"><Notice>Operational metrics (customers, gifts, revenue) are derived from the database once it is connected. None are shown here because none exist.</Notice></div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {(Object.keys(pc) as (keyof typeof pc)[]).map((k) => <li key={k} className="rounded-2xl border border-plum/15 bg-white px-4 py-3 text-sm"><span className="font-medium">{CAPABILITY_LABELS[k]}</span><br />{pc[k] ? "Configured" : "Not configured"}</li>)}
      </ul>
    </div>
  );
  if (section === "templates") return (
    <div><AdminTable title="Templates" empty="No templates." cols={[{ key: "n", label: "Template" }, { key: "c", label: "Category" }, { key: "a", label: "Availability" }]} rows={TEMPLATES.map((t) => ({ n: t.name, c: t.occasionLabel, a: "Available (set in code; editable in the database later)" }))} /></div>
  );
  if (section === "pricing") return (
    <div><AdminTable title="Pricing" empty="No templates." cols={[{ key: "n", label: "Template" }, { key: "p", label: "Display price (paise)" }]} rows={TEMPLATES.map((t) => ({ n: t.name, p: displayPricePaise(t.id)?.toString() ?? "Not set" }))} />
      <p className="mt-3 text-sm text-charcoal/80">Prices are integer paise. The server recomputes every amount from its own table; a client amount is never trusted.</p></div>
  );
  if (section === "settings") return (
    <div><h1 className="text-3xl font-medium text-midnight">Platform settings</h1>
      <dl className="mt-4 space-y-2 text-sm"><div>Database (server): <strong>{sc.database ? "configured" : "not configured"}</strong></div><div>Payments (server): <strong>{sc.payments ? `configured (${sc.mode})` : "not configured"}</strong></div><div>Missing variables: <strong>{missingEnv().join(", ") || "none"}</strong></div></dl></div>
  );
  const f = fixtures[section];
  if (!f) return <div><div className="mb-4"><Notice tone="demo" title="Demonstration data">{DEMO}</Notice></div><p className="text-sm text-charcoal/80">No demonstration rows for this section.</p></div>;
  return (
    <div><div className="mb-4"><Notice tone="demo" title="Demonstration data">{DEMO}</Notice></div>
      <AdminTable title={SECTIONS.find(([id]) => id === section)![1]} cols={f.cols} rows={f.rows} empty="Nothing matches that search." /></div>
  );
}
