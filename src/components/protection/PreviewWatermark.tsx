"use client";
import { useEffect, useState } from "react";

/**
 * Repeated brand watermark over a SAMPLE preview. It sits in a closed shadow root (so page CSS and querySelector cannot reach its
 * contents), inherits the site's display typeface, never intercepts input, scales with the viewport, and is restored if it is removed
 * or restyled. Signed-in visitors also get an opaque account reference (never an email address). It is a deterrent: browser developer
 * tools can always remove it, which is why original assets are served watermarked from the server as well.
 */
const HOST_CSS = "position:fixed;inset:0;pointer-events:none;z-index:70;contain:strict;display:block;opacity:1;visibility:visible;overflow:hidden";

export function PreviewWatermark() {
  const [ref, setRef] = useState<string | null>(null);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_AUTH_ENABLED !== "true") return;
    let live = true;
    fetch("/api/protection/ref", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && j?.ref) setRef(String(j.ref)); }).catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const label = ref ? `Tap For Surprise · Sample · ${ref}` : "Tap For Surprise · Sample";
    let host: HTMLDivElement | null = null;
    let root: ShadowRoot | null = null;
    const build = () => {
      host?.remove();
      host = document.createElement("div");
      host.setAttribute("aria-hidden", "true");
      host.setAttribute("data-tfs-wm", "");
      host.style.cssText = HOST_CSS;
      root = host.attachShadow({ mode: "closed" });
      const vw = window.innerWidth, vh = window.innerHeight;
      const cols = vw < 640 ? 2 : vw < 1100 ? 3 : 5;
      const cw = Math.ceil((vw * 1.6) / cols), rh = Math.max(64, Math.round(cw * 0.34));
      const rows = Math.ceil((vh * 1.6) / rh) + 1;
      const fs = Math.max(11, Math.min(20, Math.round(cw * 0.085)));
      const style = document.createElement("style");
      style.textContent = `.f{position:absolute;left:-30%;top:-30%;width:160%;height:160%;transform:rotate(-24deg);display:grid;grid-template-columns:repeat(${cols},1fr);grid-auto-rows:${rh}px;user-select:none;-webkit-user-select:none}
.t{display:flex;align-items:center;justify-content:center;white-space:nowrap;font-family:var(--font-fraunces),Georgia,serif;font-style:italic;letter-spacing:.12em;font-size:${fs}px;color:rgba(107,54,87,.2);text-shadow:0 0 2px rgba(255,248,240,.55)}
@media print{.f{display:none}}`;
      const field = document.createElement("div"); field.className = "f";
      for (let i = 0; i < cols * rows; i++) { const t = document.createElement("span"); t.className = "t"; t.textContent = label; field.appendChild(t); }
      root.append(style, field);
      document.body.appendChild(host);
    };
    const intact = () => !!host && host.isConnected && host.style.cssText.replace(/\s/g, "") === HOST_CSS.replace(/\s/g, "") && !!root && root.childElementCount === 2;
    build();
    const mo = new MutationObserver(() => { if (!intact()) build(); });
    mo.observe(document.body, { childList: true });
    mo.observe(document.documentElement, { attributes: true, subtree: false });
    const hostMo = new MutationObserver(() => { if (!intact()) build(); });
    hostMo.observe(host!, { attributes: true });
    const tick = window.setInterval(() => { if (!intact()) { build(); hostMo.disconnect(); hostMo.observe(host!, { attributes: true }); } }, 1500);
    let t = 0;
    const onResize = () => { window.clearTimeout(t); t = window.setTimeout(() => { build(); hostMo.disconnect(); hostMo.observe(host!, { attributes: true }); }, 200); };
    window.addEventListener("resize", onResize);
    document.documentElement.classList.add("tfs-protect-print");
    return () => { mo.disconnect(); hostMo.disconnect(); window.clearInterval(tick); window.clearTimeout(t); window.removeEventListener("resize", onResize); host?.remove(); document.documentElement.classList.remove("tfs-protect-print"); };
  }, [ref]);
  return null;
}
