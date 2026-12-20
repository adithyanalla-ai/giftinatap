import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { AuthForm } from "@/components/account/AccountForms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } };
export default function Page() {
  return <AppShell current="/account/settings"><AuthForm mode="forgot-password" /></AppShell>;
}
