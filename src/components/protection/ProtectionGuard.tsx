"use client";
import { useEffect } from "react";
import { inProtectedArea, isBlockedShortcut, isEditable } from "@/lib/protection/guard-logic";

/**
 * Scoped deterrents, mounted once. Everything is delegated and gated on `[data-protect]` (template preview images and sample previews),
 * so right-click, selection, typing, forms and shortcuts behave normally everywhere else on the site.
 *  - context menu and image dragging are refused inside protected areas (never on inputs);
 *  - Ctrl/Cmd+S, U, P, Ctrl+Shift+I, Cmd+Alt+I and F12 are refused only while a sample preview (`[data-protect-keys]`) is on screen and the target is not a form field.
 * These measures discourage casual copying. They cannot prevent screenshots, screen recording, or developer tools.
 */
export function ProtectionGuard() {
  useEffect(() => {
    const ctx = (e: MouseEvent) => { if (inProtectedArea(e.target) && !isEditable(e.target)) e.preventDefault(); };
    const drag = (e: DragEvent) => { if (inProtectedArea(e.target)) e.preventDefault(); };
    const key = (e: KeyboardEvent) => {
      if (!document.querySelector("[data-protect-keys]") || isEditable(e.target) || !isBlockedShortcut(e)) return;
      e.preventDefault();
    };
    document.addEventListener("contextmenu", ctx);
    document.addEventListener("dragstart", drag);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("contextmenu", ctx); document.removeEventListener("dragstart", drag); document.removeEventListener("keydown", key); };
  }, []);
  return null;
}
