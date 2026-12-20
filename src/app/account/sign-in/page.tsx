import type { Metadata } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { AuthForm } from "@/components/account/AccountForms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };
export default function Page() {
  return <AppShell current="/account/settings"><AuthForm mode="sign-in" /></AppShell>;
}
