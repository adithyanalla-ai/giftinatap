import "server-only";
import { createHash } from "node:crypto";

/**
 * A short, opaque account reference for watermarks and download logs. It is a truncated SHA-256 of the account id plus an
 * optional deployment salt (CONTENT_PROTECTION_SALT), so it identifies an account to the site owner on request but reveals
 * neither the email address nor the account id, and cannot be reversed by a viewer.
 */
export function safeRef(userId: string): string {
  const salt = process.env.CONTENT_PROTECTION_SALT || "tap-for-surprise";
  return "TFS-" + createHash("sha256").update(`${salt}:${userId}`).digest("hex").slice(0, 8).toUpperCase();
}
