// PROTOTYPE Variant C: "Matrix". Data-per-day × validity grid; each cell shows the cheapest plan per operator.
// Phone: pick a validity tab, rows stack vertically.
import { Check, Trophy } from "@phosphor-icons/react";
import { useState } from "react";
import { CompareDialog, OPERATOR_STYLE, PLANS, type Plan, isAddon, perDay, rupee, useCompare } from "./shared";

export const COLS = [
  { label: "1 month", sub: "28–30 days", test: (d: number) => d >= 28 && d <= 31 },
  { label: "2 months", sub: "54–60 days", test: (d: number) => d >= 54 && d <= 60 },
  { label: "3 months", sub: "70–90 days", test: (d: number) => d >= 70 && d <= 90 },
  { label: "1 year", sub: "300+ days", test: (d: number) => d >= 300 },
];
export const ROWS: { label: string; test: (p: Plan) => boolean }[] = [
  { label: "Calls only / low data", test: (p) => !p.dataPerDayGB },
  { label: "1 GB/day", test: (p) => p.dataPerDayGB === 1 },
  { label: "1.5 GB/day", test: (p) => p.dataPerDayGB === 1.5 },
  { label: "2 GB/day", test: (p) => p.dataPerDayGB === 2 },
  { label: "2.5 GB/day", test: (p) => p.dataPerDayGB === 2.5 },
  { label: "3 GB/day +", test: (p) => (p.dataPerDayGB ?? 0) >= 3 },
];
const OPS: Plan["operator"][] = ["Jio", "Airtel", "Vi", "BSNL"];
export const base = PLANS.filter((p) => p.validityDays && !isAddon(p) && /unlimited|popular|trai|truly|value|entertain|annual|youth|plan voucher/i.test(p.category));

export function cheapestPerOp(plans: Plan[]) {
  return OPS.map((op) => plans.filter((p) => p.operator === op).sort((a, b) => a.price - b.price)[0]).filter(Boolean) as Plan[];
}

export function VariantC() {
  const [col, setCol] = useState(0);
  const [compareOpen, setCompareOpen] = useState(false);
  const cmp = useCompare();

  const Cell = ({ r, c }: { r: number; c: number }) => {
    const plans = cheapestPerOp(base.filter((p) => ROWS[r].test(p) && COLS[c].test(p.validityDays!)));
    if (!plans.length) return <div className="grid h-full min-h-16 place-items-center text-xs text-zinc-400">—</div>;
    const winner = Math.min(...plans.map((p) => p.price));
    return (
      <ul className="space-y-1">
        {plans.map((p) => {
          const on = cmp.ids.includes(p.id);
          const s = OPERATOR_STYLE[p.operator];
          const win = plans.length > 1 && p.price === winner;
          return (
            <li key={p.id}>
              <button type="button" onClick={() => cmp.toggle(p.id)} aria-pressed={on}
                aria-label={`${p.operator} ${rupee(p.price)}, ${p.validityDays} days${on ? ", selected for compare" : ""}`}
                className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors ${on ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : win ? "bg-emerald-50 ring-1 ring-emerald-300 dark:bg-emerald-950/50 dark:ring-emerald-800" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}>
                <span className={`size-2 shrink-0 rounded-full ${s.dot}`} aria-hidden />
                <span className="w-12 text-xs">{p.operator}</span>
                <span className="font-semibold tabular-nums">{rupee(p.price)}</span>
                <span className={`ml-auto text-xs tabular-nums ${on ? "" : "text-zinc-500"}`}>{rupee(perDay(p), 1)}/d</span>
                {on ? <Check size={14} weight="bold" /> : win ? <Trophy size={14} weight="fill" className="text-emerald-600" aria-label="cheapest" /> : <span className="w-3.5" />}
              </button>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="min-h-dvh bg-stone-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="mx-auto max-w-6xl px-4 pt-16 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">How much data, for how long?</h1>
        <p className="mt-1 max-w-prose text-sm text-zinc-600 dark:text-zinc-400">
          Each box shows the cheapest plan from every operator for that combination. The trophy marks the cheapest overall. Tap plans to compare them.
        </p>
      </header>

      {/* phone: validity tabs */}
      <div className="sticky top-0 z-20 bg-stone-50/90 px-4 py-2 backdrop-blur md:hidden dark:bg-zinc-950/90">
        <div className="grid grid-cols-4 rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800" role="tablist" aria-label="Validity">
          {COLS.map((c, i) => (
            <button type="button" role="tab" aria-selected={col === i} key={c.label} onClick={() => setCol(i)}
              className={`min-h-10 rounded-lg text-sm font-medium ${col === i ? "bg-white shadow-sm dark:bg-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-3 px-4 pt-2 pb-32 md:hidden">
        {ROWS.map((r, ri) => (
          <section key={r.label} className="rounded-2xl bg-white p-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
            <h2 className="mb-2 text-sm font-semibold">{r.label}</h2>
            <Cell r={ri} c={col} />
          </section>
        ))}
      </div>

      {/* desktop: matrix */}
      <div className="mx-auto hidden max-w-6xl px-4 pb-32 md:block">
        <div className="grid grid-cols-[9rem_repeat(4,minmax(0,1fr))] overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="border-b border-zinc-200 p-3 dark:border-zinc-800" />
          {COLS.map((c) => (
            <div key={c.label} className="border-b border-l border-zinc-200 p-3 dark:border-zinc-800">
              <div className="font-semibold">{c.label}</div>
              <div className="text-xs text-zinc-500">{c.sub}</div>
            </div>
          ))}
          {ROWS.map((r, ri) => (
            <div key={r.label} className="contents">
              <div className="border-b border-zinc-200 p-3 text-sm font-semibold dark:border-zinc-800">{r.label}</div>
              {COLS.map((c, ci) => (
                <div key={c.label} className="border-b border-l border-zinc-200 p-2 dark:border-zinc-800">
                  <Cell r={ri} c={ci} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-zinc-500">Delhi circle · Jio and Airtel sample data · checked 11 Dec 2026. Add-on packs and vouchers are left out of the grid.</p>
      </div>

      {cmp.picked.length > 0 && (
        <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center gap-2 rounded-2xl bg-zinc-900 p-2 pl-4 text-white shadow-xl dark:bg-white dark:text-zinc-900">
          <span className="flex-1 truncate text-sm">{cmp.picked.map((p) => `${p.operator} ${rupee(p.price)}`).join(" · ")}</span>
          <button type="button" onClick={cmp.clear} className="min-h-10 rounded-xl px-3 text-sm opacity-70 hover:opacity-100">Clear</button>
          <button type="button" disabled={cmp.picked.length < 2} onClick={() => setCompareOpen(true)}
            className="min-h-10 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-900 disabled:opacity-40 dark:bg-zinc-900 dark:text-white">
            Compare
          </button>
        </div>
      )}
      <CompareDialog plans={cmp.picked} open={compareOpen} onOpenChange={setCompareOpen} />
    </div>
  );
}
