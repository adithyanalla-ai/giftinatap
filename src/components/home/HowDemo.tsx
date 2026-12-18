"use client";

import { useState } from "react";

/** Tiny, non-persistent taste of personalisation. Nothing typed here is stored or sent. */
export function HowDemo() {
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const input = "w-full rounded-xl border border-plum/20 bg-white px-4 py-3 text-base text-charcoal placeholder:text-charcoal/40 focus:border-plum focus:outline-none";
  return (
    <div className="mt-14 grid items-center gap-8 rounded-[2rem] border border-plum/10 bg-white/60 p-6 sm:p-8 lg:grid-cols-2">
      <div>
        <h3 className="text-2xl font-medium text-midnight">Try it right here</h3>
        <p className="mt-1 text-sm text-charcoal/70">A quick preview only. Nothing you type is saved or sent anywhere.</p>
        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="demo-name" className="mb-1 block text-sm font-medium text-midnight">Their name</label>
            <input id="demo-name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Meera" className={input} />
          </div>
          <div>
            <label htmlFor="demo-msg" className="mb-1 block text-sm font-medium text-midnight">A line from you</label>
            <textarea id="demo-msg" rows={3} value={msg} maxLength={120} onChange={(e) => setMsg(e.target.value)} placeholder="You make every ordinary day feel special." className={input} />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-xs rounded-[1.5rem] bg-gradient-to-b from-blush to-lavender p-6 text-center shadow-soft" aria-live="polite">
        <p className="font-hand text-2xl text-plum">for {name.trim() || "Meera"}</p>
        <p className="mt-3 font-heading text-2xl text-midnight">Happy <em className="italic text-plum">Birthday</em></p>
        <p className="mt-4 rounded-xl bg-ivory/80 px-4 py-3 text-sm text-charcoal">{msg.trim() || "You make every ordinary day feel special."}</p>
        <p className="mt-3 text-[0.7rem] uppercase tracking-[0.16em] text-plum/60">Demo preview</p>
      </div>
    </div>
  );
}
