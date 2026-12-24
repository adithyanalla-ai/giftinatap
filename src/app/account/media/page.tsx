import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { MediaLibrary } from "@/components/media/MediaLibrary";
export const metadata: Metadata = { title: "My Media", robots: { index: false, follow: false } };
export default function Page() {
  return <AccountShell section="media" title="My Media" intro="Upload a photo, video or voice message once and reuse it in any of your gifts. Everything here is private to your account."><MediaLibrary /></AccountShell>;
}
