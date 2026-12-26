import "server-only";
import { fixturesAllowed, fixtureRepository, unconfiguredRepository, type GiftRepository } from "@/lib/gifts/repository";
import { supabaseRepository } from "./supabase-repository";

/** Real data whenever the server holds credentials AND the owner switched the database on. Fixtures are only a development fallback. */
export function recipientRepository(): GiftRepository {
  if (process.env.NEXT_PUBLIC_DATABASE_ENABLED === "true" && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return supabaseRepository;
  return fixturesAllowed() ? fixtureRepository : unconfiguredRepository;
}
