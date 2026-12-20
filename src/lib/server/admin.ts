import "server-only";
import { fixturesAllowed } from "@/lib/gifts/repository";

/**
 * Admin gate. Real authorisation (Supabase session + `admin` role + ADMIN_EMAILS) is NOT built yet, so the ONLY
 * non-denied outcome is a clearly labelled demonstration view, and only where fixtures are allowed (never production).
 * When auth goes live, replace this with a server-side session check and keep "denied" as the default.
 */
export type AdminAccess = "denied" | "demo";
export const adminAccess = (): AdminAccess => (fixturesAllowed() ? "demo" : "denied");
