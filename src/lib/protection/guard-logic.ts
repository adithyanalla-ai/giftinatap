/** Pure decision helpers for the browser-side deterrents (unit-tested). Deterrents only: they cannot stop a determined copier. */
export const EDITABLE = 'input,textarea,select,[contenteditable=""],[contenteditable="true"],[role="textbox"]';

export const isEditable = (t: EventTarget | null): boolean => typeof Element !== "undefined" && t instanceof Element && !!t.closest(EDITABLE);
export const inProtectedArea = (t: EventTarget | null): boolean => typeof Element !== "undefined" && t instanceof Element && !!t.closest("[data-protect]");

/** Save, view-source, print and the two common developer-tools shortcuts. Everything else (typing, Tab, arrows, Ctrl+C, find) is untouched. */
export function isBlockedShortcut(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  const k = e.key.toLowerCase();
  if (e.key === "F12") return true;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (k === "s" || k === "u" || k === "p")) return true;
  if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && k === "i") return true;
  if (e.metaKey && e.altKey && !e.ctrlKey && k === "i") return true;
  return false;
}
