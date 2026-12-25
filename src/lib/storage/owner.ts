/**
 * Whose browser data is being shown right now.
 *
 * Drafts and pack workspaces live in this browser's storage. Browsers are sometimes shared, so every stored draft carries an `owner`
 * (the account id it belongs to, or none for a guest draft) and the app only ever shows the current viewer's own drafts:
 *   - a guest sees guest drafts only;
 *   - a signed-in customer sees only drafts that belong to their account;
 *   - drafts that belong to someone else are kept untouched (never deleted, never shown, never imported) until that person signs in again;
 *   - guest drafts can only join an account through an explicit, confirmed action by the signed-in customer.
 * `undefined` means "not known yet" (accounts are on and the session is still loading): nothing private is shown until it is known.
 */
import { publicCapabilities } from "@/lib/config";

let viewer: string | null | undefined = publicCapabilities().auth ? undefined : null;

export const getViewer = () => viewer;
export const setViewer = (v: string | null | undefined) => { viewer = v; };
/** Is a draft owned by `owner` visible to the current viewer? */
export const isMine = (owner: string | null | undefined): boolean => viewer !== undefined && (owner ?? null) === viewer;
/** A guest draft that a signed-in customer may choose to claim (never claimed automatically). */
export const isClaimable = (owner: string | null | undefined): boolean => typeof viewer === "string" && (owner ?? null) === null;
