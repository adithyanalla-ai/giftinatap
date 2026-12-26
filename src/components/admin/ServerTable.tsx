import Link from "next/link";
import type { ReactNode } from "react";
import { PAGE_SIZE } from "@/lib/server/admin-query";

export interface SCol { key: string; label: string }
export type SRow = Record<string, ReactNode>;

/** Server-rendered table + pager. The page of rows was already fetched with a bounded range; nothing here holds a full dataset. */
export function ServerTable({ title, cols, rows, empty, total, page, basePath, params }: { title: string; cols: SCol[]; rows: SRow[]; empty: string; total: number | null; page: number; basePath: string; params: Record<string, string> }) {
  const pages = total === null ? null : Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => { const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), page: String(p) }); return `${basePath}?${q.toString()}`; };
  const hasNext = pages === null ? rows.length === PAGE_SIZE : page < pages;
  return (
    <div>
      <h1 className="text-2xl font-medium text-midnight">{title}</h1>
      {rows.length === 0 ? <p className="mt-4 rounded-2xl border border-dashed border-plum/25 px-4 py-8 text-center text-sm text-charcoal/75" data-testid="admin-empty">{empty}</p> : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-plum/15 bg-white">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="bg-lavender/30 text-xs uppercase tracking-wider text-charcoal/80"><tr>{cols.map((c) => <th key={c.key} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{c.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-plum/10">{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.key} className="px-4 py-3 align-top">{r[c.key] ?? "—"}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-charcoal/80">
        <span aria-live="polite" data-testid="admin-count">{total === null ? `Page ${page}` : `${total} result${total === 1 ? "" : "s"} · page ${Math.min(page, pages ?? 1)} of ${pages}`}</span>
        <span className="flex gap-2">
          {page > 1 ? <Link href={href(page - 1)} rel="prev" className="inline-flex min-h-11 items-center rounded-full border border-plum/20 px-4">Previous</Link> : <span aria-disabled className="inline-flex min-h-11 items-center rounded-full border border-plum/10 px-4 opacity-40">Previous</span>}
          {hasNext ? <Link href={href(page + 1)} rel="next" className="inline-flex min-h-11 items-center rounded-full border border-plum/20 px-4">Next</Link> : <span aria-disabled className="inline-flex min-h-11 items-center rounded-full border border-plum/10 px-4 opacity-40">Next</span>}
        </span>
      </nav>
    </div>
  );
}

export type FilterField = { name: string; label: string; kind: "text" | "date"; value: string } | { name: string; label: string; kind: "select"; value: string; options: readonly (readonly [string, string])[] };
/** Plain GET form: filters live in the address, so a page is linkable and works without scripts. */
export function FilterBar({ action, fields }: { action: string; fields: FilterField[] }) {
  const cls = "h-11 w-full rounded-xl border border-plum/20 bg-white px-3 text-sm";
  return (
    <form method="get" action={action} className="mb-4 flex flex-wrap items-end gap-3" role="search" data-testid="admin-filters">
      {fields.map((f) => (
        <div key={f.name} className="min-w-[8rem] flex-1 sm:flex-none">
          <label htmlFor={`f-${f.name}`} className="mb-1 block text-xs font-medium text-charcoal/80">{f.label}</label>
          {f.kind === "select"
            ? <select id={`f-${f.name}`} name={f.name} defaultValue={f.value} className={cls}><option value="">All</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : <input id={`f-${f.name}`} name={f.name} type={f.kind === "date" ? "date" : "search"} defaultValue={f.value} maxLength={80} className={cls} />}
        </div>
      ))}
      <button className="min-h-11 rounded-full bg-plum px-5 text-sm font-medium text-ivory">Apply</button>
      <a href={action} className="inline-flex min-h-11 items-center px-2 text-sm text-plum underline-offset-4 hover:underline">Clear</a>
    </form>
  );
}
