"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cloudDeps } from "@/lib/cloud/client";
import { filterRows, parseRsvpRows, tally, toCsv, type RsvpRow } from "@/lib/rsvp-export";

/** Owner-only view of RSVP replies. Read through the customer's own session, so row-level security decides what comes back. */
export function ResponsesPanel({ giftId, giftName }: { giftId: string; giftName: string }) {
  const [rows, setRows] = useState<RsvpRow[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [att, setAtt] = useState<"all" | "yes" | "maybe" | "no">("all");

  const load = useCallback(async () => {
    const d = cloudDeps({ storage: false }); if (!d) return setErr("Replies aren't available right now.");
    const r = await d.db.from("responses").select("id, created_at, payload").eq("gift_id", giftId).eq("kind", "rsvp").order("created_at", { ascending: false }).limit(1000);
    if (r.error) return setErr("We couldn't load the replies. Please try again.");
    setErr(""); setRows(parseRsvpRows((r.data ?? []) as { id: string; created_at: string; payload: unknown }[]));
  }, [giftId]);
  useEffect(() => { void load(); }, [load]);

  const t = useMemo(() => tally(rows ?? []), [rows]);
  const shown = useMemo(() => filterRows(rows ?? [], q, att), [rows, q, att]);
  const exportCsv = () => {
    const blob = new Blob([toCsv(shown)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${giftName.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 40) || "replies"}-rsvp.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  if (err) return <p role="alert" className="mt-3 rounded-xl bg-white px-3 py-2 text-sm text-red-700">{err} <button type="button" className="underline" onClick={() => void load()}>Try again</button></p>;
  if (!rows) return <div className="mt-3 h-16 animate-pulse rounded-xl bg-lavender/30" aria-busy aria-label="Loading replies" />;
  return (
    <div data-testid="responses-panel" className="mt-3 rounded-2xl border border-plum/15 bg-white p-4">
      <p className="text-sm font-medium text-midnight" data-testid="rsvp-counts">{t.replies === 0 ? "No replies yet." : `${t.replies} repl${t.replies === 1 ? "y" : "ies"}: ${t.yes} yes (${t.guestsYes} guest${t.guestsYes === 1 ? "" : "s"}), ${t.maybe} maybe, ${t.no} no`}</p>
      {rows.length > 0 && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="sr-only" htmlFor={`rq-${giftId}`}>Search replies by name</label>
            <input id={`rq-${giftId}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="h-11 min-w-0 flex-1 rounded-xl border border-plum/25 px-3 text-base" />
            <label className="sr-only" htmlFor={`ra-${giftId}`}>Filter by answer</label>
            <select id={`ra-${giftId}`} value={att} onChange={(e) => setAtt(e.target.value as typeof att)} className="h-11 rounded-xl border border-plum/25 px-3 text-base">
              <option value="all">All answers</option><option value="yes">Yes</option><option value="maybe">Maybe</option><option value="no">No</option>
            </select>
            <button type="button" className="btn btn-ghost !min-h-11 text-sm" onClick={exportCsv}>Download CSV</button>
          </div>
          <ul className="mt-3 divide-y divide-plum/10 text-sm" aria-label="Replies">
            {shown.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span className="font-medium">{r.name}</span><span className="text-charcoal/80">{r.attending === "yes" ? "Yes" : r.attending === "no" ? "No" : "Maybe"} · {r.guests} guest{r.guests === 1 ? "" : "s"} · {new Date(r.createdAt).toLocaleDateString()}</span></li>)}
            {shown.length === 0 && <li className="py-2 text-charcoal/70">No replies match.</li>}
          </ul>
        </>
      )}
      <p className="mt-2 text-xs text-charcoal/70">Only you can see these replies. They are kept until you delete the gift. Guests are asked for a name, whether they will come and how many people.</p>
    </div>
  );
}
