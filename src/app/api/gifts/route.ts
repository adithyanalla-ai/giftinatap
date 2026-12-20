import { serverCapabilities } from "@/lib/server/env";
import { unavailable } from "@/lib/server/http";

/** POST /api/gifts  publish. Requires auth, a verified paid order and storage. None exist yet, so it refuses honestly. */
export function POST() {
  const c = serverCapabilities();
  return unavailable(c.database ? "not_implemented" : "database_unconfigured", "Publishing is not enabled yet. No link was created.");
}
