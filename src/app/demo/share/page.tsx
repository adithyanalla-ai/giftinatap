import { AppShell, Notice } from "@/components/shell/AppShell";
import { SharePanel } from "@/components/commerce/SharePanel";
import { FIXTURE_SLUGS } from "@/lib/gifts/repository";
import { siteConfig } from "@/lib/site-config";

export default function DemoShare() {
  return (
    <AppShell>
      <h1 className="text-3xl font-medium">Sharing panel (fixture)</h1>
      <div className="my-4"><Notice tone="demo" title="Demonstration data">This link points at a test fixture, not a customer gift.</Notice></div>
      <SharePanel url={`${siteConfig.url}/g/${FIXTURE_SLUGS.published}`} />
      <div className="mt-6"><SharePanel url={`${siteConfig.url}/preview/royal-vows`} /></div>
    </AppShell>
  );
}
