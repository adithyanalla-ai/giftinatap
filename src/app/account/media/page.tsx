import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { MediaLibrary } from "@/components/media/MediaLibrary";
export const metadata: Metadata = { title: "My Media", robots: { index: false, follow: false } };
export default function Page() {
  return <AccountShell section="media" title="My Media" intro="Upload once, reuse in any gift. Private to your account."><MediaLibrary /></AccountShell>;
}
