import { serverCapabilities, missingEnv } from "@/lib/server/env";
import { json } from "@/lib/server/http";

/** Honest feature availability. Reports names of missing variables, never values. */
export function GET() {
  const c = serverCapabilities();
  return json({ database: c.database, payments: c.payments, razorpayMode: c.mode, publishing: c.database && c.payments, missing: missingEnv() });
}
