// PROTOTYPE Variant A: "Spreadsheet". Filter sidebar + dense sortable table; compact rows + filter sheet on phones.
import { Dialog } from "@base-ui/react/dialog";
import { CaretDown, Check, FunnelSimple, X } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import {
  CompareDialog, OperatorTag, PLANS, type Plan, type SortKey, SORTS, dataLabel, isAddon, perDay, perGB, rupee, sortPlans, useCompare, validityLabel,
} from "./shared";

const OPS: Plan["operator"][] = ["Jio", "Airtel", "Vi", "BSNL"];
const DATA_MIN = [0, 1, 1.5, 2, 3];
const VALIDITY = [
  { label: "Any", test: () => true },
  { label: "~1 month", test: (d: number) => d >= 28 && d <= 31 },
  { label: "2 months", test: (d: number) => d >= 54 && d <= 60 },
  { label: "3 months", test: (d: number) => d >= 70 && d <= 90 },
  { label: "1 year", test: (d: number) => d >= 300 },
];

type F = { ops: Plan["operator"][]; dataMin: number; validity: number; fiveG: boolean; apps: boolean; addons: boolean };

function Filters({ f, set }: { f: F; set: (f: F) => void }) {
  const chip = (on: boolean) =>
    `rounded-md border px-2.5 py-1.5 text-sm ${on ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 hover:border-zinc-400 dark:border-zinc-700"}`;
  return (
    <div className="space-y-6 text-sm">
      <fieldset>
        <legend className="mb-2 font-medium">Operator</legend>
        <div className="space-y-1">
          {OPS.map((op) => {
            const has = PLANS.some((p) => p.operator === op);
            const on = f.ops.includes(op);
            return (
              <label key={op} className={`flex min-h-10 items-center gap-2 ${has ? "" : "opacity-40"}`}>
                <input type="checkbox" className="size-4 accent-zinc-900 dark:accent-white" disabled={!has} checked={on}
                  onChange={() => set({ ...f, ops: on ? f.ops.filter((o) => o !== op) : [...f.ops, op] })} />
                <OperatorTag op={op} />
                {!has && <span className="text-xs text-zinc-500">not in sample</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-medium">Data per day, at least</legend>
        <div className="flex flex-wrap gap-1.5">
          {DATA_MIN.map((d) => (
            <button type="button" key={d} className={chip(f.dataMin === d)} onClick={() => set({ ...f, dataMin: d })}>
              {d === 0 ? "Any" : `${d} GB`}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-medium">Validity</legend>
        <div className="flex flex-wrap gap-1.5">
          {VALIDITY.map((v, i) => (
            <button type="button" key={v.label} className={chip(f.validity === i)} onClick={() => set({ ...f, validity: i })}>
              {v.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="mb-2 font-medium">Extras</legend>
        <label className="flex min-h-10 items-center gap-2">
          <input type="checkbox" className="size-4 accent-zinc-900 dark:accent-white" checked={f.fiveG} onChange={(e) => set({ ...f, fiveG: e.target.checked })} />
          Unlimited 5G
        </label>
        <label className="flex min-h-10 items-center gap-2">
          <input type="checkbox" className="size-4 accent-zinc-900 dark:accent-white" checked={f.apps} onChange={(e) => set({ ...f, apps: e.target.checked })} />
          Includes OTT / apps
        </label>
        <label className="flex min-h-10 items-center gap-2">
          <input type="checkbox" className="size-4 accent-zinc-900 dark:accent-white" checked={f.addons} onChange={(e) => set({ ...f, addons: e.target.checked })} />
          Show add-on packs
        </label>
      </fieldset>
    </div>
  );
}

export function VariantA() {
  const [f, setF] = useState<F>({ ops: ["Jio", "Airtel"], dataMin: 0, validity: 0, fiveG: false, apps: false, addons: false });
  const [sort, setSort] = useState<SortKey>("perDay");
  const [sheet, setSheet] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const cmp = useCompare();

  const rows = useMemo(
    () =>
      sortPlans(
        PLANS.filter(
          (p) =>
            f.ops.includes(p.operator) &&
            (f.dataMin === 0 || (p.dataPerDayGB ?? 0) >= f.dataMin) &&
            (f.validity === 0 || (p.validityDays != null && VALIDITY[f.validity].test(p.validityDays))) &&
            (!f.fiveG || p.unlimited5G) &&
            (!f.apps || p.ott.length > 0) &&
            (f.addons || !isAddon(p)),
        ),
        sort,
      ),
    [f, sort],
  );

  const th = (key: SortKey | null, label: string, cls = "") => (
    <th scope="col" className={`sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs font-medium tracking-wide text-zinc-500 uppercase dark:border-zinc-800 dark:bg-zinc-900 ${cls}`}
      aria-sort={key && sort === key ? "ascending" : undefined}>
      {key ? (
        <button type="button" onClick={() => setSort(key)} className={`inline-flex items-center gap-1 uppercase ${sort === key ? "text-zinc-900 dark:text-white" : ""}`}>
          {label}
          {sort === key && <CaretDown size={12} weight="bold" />}
        </button>
      ) : label}
    </th>
  );

  return (
    <div className="min-h-dvh bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-zinc-200 px-4 pt-16 pb-3 dark:border-zinc-800">
        <h1 className="text-xl font-semibold">Prepaid plans · Delhi</h1>
        <p className="text-sm text-zinc-500">{rows.length} of {PLANS.length} plans · checked 11 Dec 2026</p>
      </header>

      <div className="flex">
        <aside className="hidden w-64 shrink-0 border-r border-zinc-200 p-4 lg:block dark:border-zinc-800">
          <Filters f={f} set={setF} />
        </aside>

        <main className="min-w-0 flex-1 pb-28">
          {/* phone toolbar */}
          <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-zinc-200 bg-white/90 px-4 py-2 backdrop-blur lg:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
            <Dialog.Root open={sheet} onOpenChange={setSheet}>
              <Dialog.Trigger className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-zinc-300 px-3 text-sm dark:border-zinc-700">
                <FunnelSimple size={16} /> Filters
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 bg-black/40 transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
                <Dialog.Popup className="fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full dark:bg-zinc-900">
                  <div className="mb-4 flex items-center justify-between">
                    <Dialog.Title className="text-lg font-semibold">Filters</Dialog.Title>
                    <Dialog.Close className="grid size-10 place-items-center rounded-full" aria-label="Close"><X size={20} /></Dialog.Close>
                  </div>
                  <Filters f={f} set={setF} />
                  <Dialog.Close className="mt-6 min-h-11 w-full rounded-md bg-zinc-900 text-white dark:bg-white dark:text-zinc-900">Show {rows.length} plans</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <label className="ml-auto flex items-center gap-1.5 text-sm">
              <span className="text-zinc-500">Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="min-h-10 rounded-md border border-zinc-300 bg-transparent px-2 text-base dark:border-zinc-700">
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          </div>

          {/* phone rows */}
          <ul className="divide-y divide-zinc-200 lg:hidden dark:divide-zinc-800">
            {rows.map((p) => {
              const on = cmp.ids.includes(p.id);
              return (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-semibold tabular-nums">{rupee(p.price)}</span>
                      <OperatorTag op={p.operator} />
                    </div>
                    <div className="text-sm text-zinc-600 dark:text-zinc-400">
                      {validityLabel(p)} · {dataLabel(p)}{p.unlimited5G && " · 5G"}
                    </div>
                  </div>
                  <div className="text-right text-sm tabular-nums">
                    <div className="font-medium">{rupee(perDay(p), 1)}<span className="text-zinc-500">/day</span></div>
                    <div className="text-zinc-500">{perGB(p) ? `${rupee(perGB(p), 1)}/GB` : ""}</div>
                  </div>
                  <button type="button" onClick={() => cmp.toggle(p.id)} aria-pressed={on} aria-label={`Compare ${p.operator} ${p.price}`}
                    className={`grid size-10 shrink-0 place-items-center rounded-md border ${on ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 dark:border-zinc-700"}`}>
                    {on && <Check weight="bold" />}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* desktop table */}
          <table className="hidden w-full text-sm lg:table">
            <thead>
              <tr>
                {th(null, "", "w-10")}
                {th(null, "Operator")}
                {th("price", "Price", "text-right")}
                {th("validity", "Validity")}
                {th(null, "Data")}
                {th("perDay", "₹ / day", "text-right")}
                {th("perGB", "₹ / GB", "text-right")}
                {th(null, "Calls · SMS")}
                {th(null, "Apps")}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const on = cmp.ids.includes(p.id);
                return (
                  <tr key={p.id} className={`border-b border-zinc-100 hover:bg-zinc-50 dark:border-zinc-900 dark:hover:bg-zinc-900 ${on ? "bg-zinc-50 dark:bg-zinc-900" : ""}`}>
                    <td className="px-3 py-2">
                      <input type="checkbox" checked={on} onChange={() => cmp.toggle(p.id)} aria-label={`Compare ${p.operator} ${p.price}`} className="size-4 accent-zinc-900 dark:accent-white" />
                    </td>
                    <td className="px-3 py-2"><OperatorTag op={p.operator} /></td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupee(p.price)}</td>
                    <td className="px-3 py-2">{validityLabel(p)}</td>
                    <td className="px-3 py-2">{dataLabel(p)}{p.unlimited5G && <span className="ml-1.5 rounded bg-emerald-100 px-1 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">5G</span>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupee(perDay(p), 2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupee(perGB(p), 2)}</td>
                    <td className="max-w-48 truncate px-3 py-2 text-zinc-600 dark:text-zinc-400">{[p.calls, p.sms].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="max-w-56 truncate px-3 py-2 text-zinc-600 dark:text-zinc-400" title={p.ott.join(", ")}>{p.ott.join(", ") || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <div className="p-10 text-center text-zinc-500">
              No plans match. <button type="button" className="underline" onClick={() => setF({ ops: ["Jio", "Airtel"], dataMin: 0, validity: 0, fiveG: false, apps: false, addons: false })}>Clear filters</button>
            </div>
          )}
        </main>
      </div>

      {cmp.picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
              {cmp.picked.map((p) => (
                <button type="button" key={p.id} onClick={() => cmp.toggle(p.id)} className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700">
                  {p.operator} {rupee(p.price)} <X size={12} />
                </button>
              ))}
            </div>
            <button type="button" disabled={cmp.picked.length < 2} onClick={() => setCompareOpen(true)} className="min-h-10 shrink-0 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900">
              Compare {cmp.picked.length}/3
            </button>
          </div>
        </div>
      )}
      <CompareDialog plans={cmp.picked} open={compareOpen} onOpenChange={setCompareOpen} />
    </div>
  );
}
