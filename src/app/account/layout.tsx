import type { Metadata } from "next";
import { ViewerReady } from "@/components/account/AccountProvider";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ViewerReady>{children}</ViewerReady>;
}
