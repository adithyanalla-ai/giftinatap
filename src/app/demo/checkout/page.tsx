import { AppShell } from "@/components/shell/AppShell";
import { CheckoutSummary } from "@/components/commerce/Checkout";
import { computeQuote } from "@/lib/pricing";
import { getTemplate } from "@/lib/templates/registry";

export default function DemoCheckout() {
  const t = getTemplate("will-you-be-mine")!;
  const q = computeQuote(49900, "Fixture price (not a real offer)", { code: "FIXTURE10", kind: "percent", value: 10 });
  return (
    <AppShell>
      <h1 className="mb-4 text-3xl font-medium">Checkout states (fixtures)</h1>
      <div className="space-y-6">
        {(["idle", "processing", "success", "failed", "unavailable"] as const).map((s) => <div key={s} data-state={s}><CheckoutSummary demo template={t} quote={q} state={s} discountCode="FIXTURE10" error="Fixture error message." /></div>)}
      </div>
    </AppShell>
  );
}
