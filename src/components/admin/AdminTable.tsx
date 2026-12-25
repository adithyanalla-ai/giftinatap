"use client";

import { useMemo, useState } from "react";

export interface Col { key: string; label: string }
const PAGE = 5;

/** Searchable, paginated table. Used with fixtures in demonstration mode and with repository rows later. */
export function AdminTable({ title, cols, rows, empty }: { title: string; cols: Col[]; rows: Record<string, string>[]; empty: string }) {
  const [q, setQ] = useState("");
  const [st, setSt] = useState("all");
  const [page, setPage] = useState(0);
  const statusKey = cols.find((c) => /status/i.test(c.label))?.key;
  const statuses = useMemo(() => (statusKey ? [...new Set(rows.map((r) => r[statusKey] ?? "").filter((v) => v && v !== "—"))].sort() : []), [rows, statusKey]);
  const filtered = useMemo(() => rows.filter((r) => (!q || Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase())) && (st === "all" || !statusKey || r[statusKey] === st)), [rows, q, st, statusKey]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const p = Math.min(page, pages - 1);
  const slice = filtered.slice(p * PAGE, p * PAGE + PAGE);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-medium text-midnight">{title}</h2>
        <div className="flex flex-wrap gap-2">
        {statuses.length > 1 && <div><label htmlFor="adm-st" className="sr-only">Filter by status</label><select id="adm-st" data-testid="adm-status" value={st} onChange={(e) => { setSt(e.target.value); setPage(0); }} className="h-11 rounded-xl border border-plum/20 bg-white px-3 text-base"><option value="all">All statuses</option>{statuses.map((v) => <option key={v} value={v}>{v}</option>)}</select></div>}
        <div><label htmlFor="adm-q" className="sr-only">Search {title}</label><input id="adm-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search" className="h-11 rounded-xl border border-plum/20 bg-white px-3 text-sm" /></div>
        </div>
      </div>
      {filtered.length === 0 ? <p className="mt-4 rounded-2xl border border-dashed border-plum/25 px-4 py-8 text-center text-sm text-charcoal/75">{empty}</p> : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-plum/15 bg-white">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="bg-lavender/30 text-xs uppercase tracking-wider text-charcoal/80"><tr>{cols.map((c) => <th key={c.key} scope="col" className="px-4 py-3 font-medium">{c.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-plum/10">{slice.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.key} className="px-4 py-3">{c.key === statusKey && r[c.key] && r[c.key] !== "—" ? <Pill v={r[c.key]!} /> : r[c.key]}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-sm text-charcoal/80">
        <span aria-live="polite">{filtered.length} result{filtered.length === 1 ? "" : "s"} · page {p + 1} of {pages}</span>
        <span className="flex gap-2"><button type="button" disabled={p === 0} onClick={() => setPage(p - 1)} className="min-h-11 rounded-full border border-plum/20 px-4 disabled:opacity-40">Previous</button><button type="button" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} className="min-h-11 rounded-full border border-plum/20 px-4 disabled:opacity-40">Next</button></span>
      </div>
    </div>
  );
}

const TONE = (v: string) => /fail|error|denied|refund/i.test(v) ? "bg-red-50 text-[#9b2c3f]" : /pending|queued|retry|unused|draft/i.test(v) ? "bg-peach/40 text-midnight" : /paid|publish|sent|ready|active|attached|consumed|ok/i.test(v) ? "bg-[#e3f1e6] text-[#255c34]" : "bg-lavender/50 text-plum";
function Pill({ v }: { v: string }) { return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE(v)}`}>{v}</span>; }
