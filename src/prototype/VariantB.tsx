// PROTOTYPE Variant B: "Shop". Preset chips + big plan cards in a grid; floating compare pill.
import { ArrowsLeftRight, ChatText, Check, Lightning, Phone, Plus, Sparkle } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { CompareDialog, OPERATOR_STYLE, PLANS, type Plan, type SortKey, SORTS, isAddon, perDay, perGB, rupee, sortPlans, useCompare } from "./shared";

export const PRESETS: { key: string; label: string; test: (p: Plan) => boolean; sort?: SortKey }[] = [
  { key: "all", label: "All plans", test: (p) => !isAddon(p) },
  { key: "month", label: "Monthly, cheapest", test: (p) => !!p.validityDays && p.validityDays >= 28 && p.validityDays <= 31, sort: "price" },
  { key: "2gb", label: "2 GB+/day", test: (p) => (p.dataPerDayGB ?? 0) >= 2 },
  { key: "long", label: "84 days or more", test: (p) => (p.validityDays ?? 0) >= 84, sort: "perDay" },
  { key: "ott", label: "With OTT", test: (p) => p.ott.some((o) => /hotstar|netflix|prime|zee|sony|xstream/i.test(o)) },
  { key: "5g", label: "Unlimited 5G", test: (p) => p.unlimited5G },
  { key: "data", label: "Add-on packs", test: isAddon },
];

export function VariantB() {
  const [preset, setPreset] = useState("all");
  const [op, setOp] = useState<Plan["operator"] | "All">("All");
  const [sort, setSort] = useState<SortKey>("perDay");
  const [compareOpen, setCompareOpen] = useState(false);
  const cmp = useCompare();

  const pr = PRESETS.find((p) => p.key === preset)!;
  const list = useMemo(
    () => sortPlans(PLANS.filter((p) => pr.test(p) && (preset === "data" || !isAddon(p)) && (op === "All" || p.operator === op)), sort),
    [preset, op, sort, pr],
  );
  const bestId = list.length ? sortPlans(list, "perDay")[0]?.id : null;

  return (
    <div className="min-h-dvh bg-zinc-100 text-zinc-900 dark:bg-black dark:text-zinc-100">
      <header className="bg-gradient-to-b from-zinc-900 to-zinc-800 px-4 pt-16 pb-6 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="text-sm text-zinc-400">Delhi · prices checked 11 Dec</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-balance">Find the plan that fits</h1>
          <div className="mt-4 inline-flex rounded-full bg-white/10 p-1" role="radiogroup" aria-label="Operator">
            {(["All", "Jio", "Airtel", "Vi", "BSNL"] as const).map((o) => (
              <button type="button" role="radio" aria-checked={op === o} key={o} onClick={() => setOp(o)}
                className={`min-h-9 rounded-full px-3.5 text-sm font-medium transition-colors ${op === o ? "bg-white text-zinc-900" : "text-zinc-300 hover:text-white"}`}>
                {o}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-20 border-b border-zinc-200 bg-zinc-100/90 backdrop-blur dark:border-zinc-800 dark:bg-black/90">
        <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
          {PRESETS.map((p) => (
            <button type="button" key={p.key} aria-pressed={preset === p.key}
              onClick={() => { setPreset(p.key); if (p.sort) setSort(p.sort); }}
              className={`min-h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap ${preset === p.key ? "border-transparent bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"}`}>
              {p.label}
            </button>
          ))}
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort by"
            className="ml-auto min-h-9 shrink-0 rounded-full border border-zinc-300 bg-white px-3 text-base sm:text-sm dark:border-zinc-700 dark:bg-zinc-900">
            {SORTS.map((s) => <option key={s.key} value={s.key}>Sort: {s.label}</option>)}
          </select>
        </div>
      </div>

      <main className="mx-auto grid max-w-6xl gap-3 px-4 pt-4 pb-32 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => {
          const on = cmp.ids.includes(p.id);
          const s = OPERATOR_STYLE[p.operator];
          return (
            <article key={p.id} className={`relative flex flex-col rounded-2xl bg-white p-4 shadow-sm ring-1 dark:bg-zinc-900 ${on ? "ring-2 ring-zinc-900 dark:ring-white" : "ring-zinc-200 dark:ring-zinc-800"}`}>
              <div className="flex items-start justify-between">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.soft} ${s.text}`}>{p.operator}</span>
                {p.id === bestId && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    <Sparkle weight="fill" size={12} /> Best value here
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-4xl font-bold tracking-tight tabular-nums">{rupee(p.price)}</span>
                {p.validityDays && <span className="text-zinc-500">/ {p.validityDays} days</span>}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
                  <dt className="text-[11px] text-zinc-500 uppercase">Data</dt>
                  <dd className="font-semibold">{p.dataPerDayGB ? `${p.dataPerDayGB}GB` : p.totalDataGB ? `${+p.totalDataGB.toFixed(1)}GB` : "—"}</dd>
                  <dd className="text-[11px] text-zinc-500">{p.dataPerDayGB ? "per day" : p.totalDataGB ? "total" : ""}</dd>
                </div>
                <div className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
                  <dt className="text-[11px] text-zinc-500 uppercase">Per day</dt>
                  <dd className="font-semibold tabular-nums">{rupee(perDay(p), 1)}</dd>
                </div>
                <div className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
                  <dt className="text-[11px] text-zinc-500 uppercase">Per GB</dt>
                  <dd className="font-semibold tabular-nums">{rupee(perGB(p), 1)}</dd>
                </div>
              </dl>
              <ul className="mt-3 space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                {p.calls && <li className="flex items-center gap-1.5"><Phone aria-hidden /> {p.calls} calls</li>}
                {p.sms && <li className="flex items-center gap-1.5"><ChatText aria-hidden /> {p.sms}</li>}
                {p.unlimited5G && <li className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400"><Lightning weight="fill" aria-hidden /> Unlimited 5G</li>}
              </ul>
              {p.ott.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {p.ott.slice(0, 4).map((o) => <span key={o} className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-xs dark:bg-zinc-800">{o}</span>)}
                  {p.ott.length > 4 && <span className="px-1 text-xs text-zinc-500">+{p.ott.length - 4}</span>}
                </div>
              )}
              <div className="mt-auto flex gap-2 pt-4">
                <a href="#" className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-zinc-900 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">Recharge on {p.operator}</a>
                <button type="button" onClick={() => cmp.toggle(p.id)} aria-pressed={on} aria-label={on ? "Remove from compare" : "Add to compare"}
                  className={`grid size-11 place-items-center rounded-xl border ${on ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 dark:border-zinc-700"}`}>
                  {on ? <Check weight="bold" /> : <Plus weight="bold" />}
                </button>
              </div>
            </article>
          );
        })}
        {list.length === 0 && <p className="col-span-full py-16 text-center text-zinc-500">Nothing here for {op}. Try another preset.</p>}
      </main>

      {cmp.picked.length > 0 && (
        <button type="button" onClick={() => setCompareOpen(true)} disabled={cmp.picked.length < 2}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 inline-flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-5 font-semibold text-white shadow-xl disabled:bg-zinc-600 dark:bg-white dark:text-zinc-900">
          <ArrowsLeftRight weight="bold" />
          {cmp.picked.length < 2 ? "Pick one more to compare" : `Compare ${cmp.picked.length} plans`}
        </button>
      )}
      <CompareDialog plans={cmp.picked} open={compareOpen} onOpenChange={setCompareOpen} />
    </div>
  );
}
