// PROTOTYPE Variant D: C's matrix as "Best picks" + B's cards as "All plans", one light visual language.
// Tapping "See all" on a matrix box opens All plans filtered to that box. View kept in ?view=.
import { ArrowRight, ArrowsLeftRight, ChatText, Check, Lightning, Phone, Plus, Sparkle, Trophy, X } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { CompareDialog, OPERATOR_STYLE, PLANS, type Plan, type SortKey, SORTS, isAddon, perDay, perGB, rupee, sortPlans, useCompare } from "./shared";
import { PRESETS } from "./VariantB";
import { COLS, ROWS, base } from "./VariantC";

type View = "picks" | "all";
type Box = { r: number; c: number } | null;

const readView = (): View => (new URLSearchParams(location.search).get("view") === "all" ? "all" : "picks");
const writeView = (v: View) => {
  const u = new URL(location.href);
  u.searchParams.set("view", v);
  history.replaceState(null, "", u);
};

function PlanCard({ p, on, best, toggle }: { p: Plan; on: boolean; best: boolean; toggle: () => void }) {
  const s = OPERATOR_STYLE[p.operator];
  return (
    <article className={`relative flex flex-col rounded-2xl bg-white p-4 ring-1 dark:bg-zinc-900 ${on ? "ring-2 ring-zinc-900 dark:ring-white" : "ring-zinc-200 dark:ring-zinc-800"}`}>
      <div className="flex items-start justify-between">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.soft} ${s.text}`}>{p.operator}</span>
        {best && (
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
        {[
          ["Data", p.dataPerDayGB ? `${p.dataPerDayGB}GB` : p.totalDataGB ? `${+p.totalDataGB.toFixed(1)}GB` : "—", p.dataPerDayGB ? "per day" : p.totalDataGB ? "total" : ""],
          ["Per day", rupee(perDay(p), 1), ""],
          ["Per GB", rupee(perGB(p), 1), ""],
        ].map(([k, v, sub]) => (
          <div key={k} className="rounded-xl bg-stone-100 p-2 dark:bg-zinc-800/60">
            <dt className="text-[11px] text-zinc-500 uppercase">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
            {sub && <dd className="text-[11px] text-zinc-500">{sub}</dd>}
          </div>
        ))}
      </dl>
      <ul className="mt-3 space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
        {p.calls && <li className="flex items-center gap-1.5"><Phone aria-hidden /> {p.calls} calls</li>}
        {p.sms && <li className="flex items-center gap-1.5"><ChatText aria-hidden /> {p.sms}</li>}
        {p.unlimited5G && <li className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400"><Lightning weight="fill" aria-hidden /> Unlimited 5G</li>}
      </ul>
      {p.ott.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {p.ott.slice(0, 4).map((o) => <span key={o} className="rounded-md bg-stone-100 px-1.5 py-0.5 text-xs dark:bg-zinc-800">{o}</span>)}
          {p.ott.length > 4 && <span className="px-1 text-xs text-zinc-500">+{p.ott.length - 4}</span>}
        </div>
      )}
      <div className="mt-auto flex gap-2 pt-4">
        <a href="#" className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-zinc-900 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">Recharge on {p.operator}</a>
        <button type="button" onClick={toggle} aria-pressed={on} aria-label={on ? "Remove from compare" : "Add to compare"}
          className={`grid size-11 place-items-center rounded-xl border ${on ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 dark:border-zinc-700"}`}>
          {on ? <Check weight="bold" /> : <Plus weight="bold" />}
        </button>
      </div>
    </article>
  );
}

export function VariantD() {
  const [view, setViewState] = useState<View>(readView);
  const [col, setCol] = useState(0);
  const [box, setBox] = useState<Box>(null);
  const [preset, setPreset] = useState("all");
  const [op, setOp] = useState<Plan["operator"] | "All">("All");
  const [sort, setSort] = useState<SortKey>("perDay");
  const [compareOpen, setCompareOpen] = useState(false);
  const cmp = useCompare();

  const setView = (v: View) => { setViewState(v); writeView(v); window.scrollTo(0, 0); };
  const openBox = (r: number, c: number) => { setBox({ r, c }); setPreset("all"); setView("all"); };

  const list = useMemo(() => {
    const pr = PRESETS.find((p) => p.key === preset)!;
    return sortPlans(
      PLANS.filter((p) =>
        (box ? base.includes(p) && ROWS[box.r].test(p) && COLS[box.c].test(p.validityDays!) : pr.test(p) && (preset === "data" || !isAddon(p))) &&
        (op === "All" || p.operator === op)),
      sort,
    );
  }, [box, preset, op, sort]);
  const bestId = list.length > 1 ? sortPlans(list, "perDay")[0]?.id : null;

  const Cell = ({ r, c }: { r: number; c: number }) => {
    // cheapest per operator by cost per day (not sticker price), so 30-day plans aren't penalised vs 28-day
    const inBox = base.filter((p) => ROWS[r].test(p) && COLS[c].test(p.validityDays!));
    const plans = (["Jio", "Airtel", "Vi", "BSNL"] as const)
      .map((o) => inBox.filter((p) => p.operator === o).sort((a, b) => perDay(a)! - perDay(b)!)[0])
      .filter(Boolean);
    const total = inBox.length;
    if (!plans.length) return <div className="grid h-full min-h-16 place-items-center text-xs text-zinc-400">No plans</div>;
    const winner = Math.min(...plans.map((p) => perDay(p)!));
    return (
      <div>
        <ul className="space-y-1">
          {plans.map((p) => {
            const on = cmp.ids.includes(p.id);
            const win = plans.length > 1 && perDay(p) === winner;
            return (
              <li key={p.id}>
                <button type="button" onClick={() => cmp.toggle(p.id)} aria-pressed={on}
                  aria-label={`${p.operator} ${rupee(p.price)}, ${p.validityDays} days${on ? ", selected for compare" : ""}`}
                  className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors ${on ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : win ? "bg-emerald-50 ring-1 ring-emerald-300 dark:bg-emerald-950/50 dark:ring-emerald-800" : "hover:bg-stone-100 dark:hover:bg-zinc-800"}`}>
                  <span className={`size-2 shrink-0 rounded-full ${OPERATOR_STYLE[p.operator].dot}`} aria-hidden />
                  <span className="w-12 text-xs">{p.operator}</span>
                  <span className="font-semibold tabular-nums">{rupee(p.price)}</span>
                  <span className={`ml-auto text-xs tabular-nums ${on ? "" : "text-zinc-500"}`}>{rupee(perDay(p), 1)}/d</span>
                  {on ? <Check size={14} weight="bold" /> : win ? <Trophy size={14} weight="fill" className="text-emerald-600" aria-label="cheapest" /> : <span className="w-3.5" />}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={() => openBox(r, c)} className="mt-1 inline-flex min-h-9 items-center gap-1 px-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">
          See all {total} <ArrowRight size={12} weight="bold" />
        </button>
      </div>
    );
  };

  const tab = (v: View, label: string) => (
    <button type="button" role="tab" aria-selected={view === v} onClick={() => { if (v === "all") setBox(null); setView(v); }}
      className={`min-h-10 rounded-lg px-4 text-sm font-medium ${view === v ? "bg-white shadow-sm dark:bg-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}>
      {label}
    </button>
  );

  return (
    <div className="min-h-dvh bg-stone-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="mx-auto max-w-6xl px-4 pt-16 pb-3">
        <p className="text-sm text-zinc-500">Delhi · prices checked 11 Dec 2026</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {view === "picks" ? "How much data, for how long?" : "All prepaid plans"}
        </h1>
        <div className="mt-4 inline-flex rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800" role="tablist" aria-label="View">
          {tab("picks", "Best picks")}
          {tab("all", `All plans`)}
        </div>
      </header>

      {view === "picks" ? (
        <>
          <p className="mx-auto max-w-6xl px-4 pb-3 text-sm text-zinc-600 dark:text-zinc-400">
            Lowest cost per day from each operator for every mix of data and validity. Trophy = best value overall. Tap plans to compare.
          </p>
          {/* phone */}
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
          {/* desktop */}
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
                    <div key={c.label} className="border-b border-l border-zinc-200 p-2 dark:border-zinc-800"><Cell r={ri} c={ci} /></div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="sticky top-0 z-20 border-y border-zinc-200 bg-stone-50/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
            <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
              {box ? (
                <button type="button" onClick={() => setBox(null)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 text-sm font-medium text-white dark:bg-white dark:text-zinc-900">
                  {ROWS[box.r].label} · {COLS[box.c].label} <X size={14} weight="bold" aria-label="Clear" />
                </button>
              ) : (
                PRESETS.map((p) => (
                  <button type="button" key={p.key} aria-pressed={preset === p.key}
                    onClick={() => { setPreset(p.key); if (p.sort) setSort(p.sort); }}
                    className={`min-h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap ${preset === p.key ? "border-transparent bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"}`}>
                    {p.label}
                  </button>
                ))
              )}
              <span className="mx-1 h-6 w-px shrink-0 bg-zinc-300 dark:bg-zinc-700" aria-hidden />
              <select value={op} onChange={(e) => setOp(e.target.value as Plan["operator"] | "All")} aria-label="Operator"
                className="min-h-9 shrink-0 rounded-full border border-zinc-300 bg-white px-3 text-base sm:text-sm dark:border-zinc-700 dark:bg-zinc-900">
                {["All", "Jio", "Airtel", "Vi", "BSNL"].map((o) => <option key={o} value={o}>{o === "All" ? "All operators" : o}</option>)}
              </select>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort by"
                className="min-h-9 shrink-0 rounded-full border border-zinc-300 bg-white px-3 text-base sm:text-sm dark:border-zinc-700 dark:bg-zinc-900">
                {SORTS.map((s) => <option key={s.key} value={s.key}>Sort: {s.label}</option>)}
              </select>
            </div>
          </div>
          <p className="mx-auto max-w-6xl px-4 pt-3 text-sm text-zinc-500">{list.length} plans</p>
          <main className="mx-auto grid max-w-6xl gap-3 px-4 pt-2 pb-32 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((p) => <PlanCard key={p.id} p={p} on={cmp.ids.includes(p.id)} best={p.id === bestId} toggle={() => cmp.toggle(p.id)} />)}
            {list.length === 0 && <p className="col-span-full py-16 text-center text-zinc-500">No plans match. Try another filter.</p>}
          </main>
        </>
      )}

      {cmp.picked.length > 0 && (
        <button type="button" onClick={() => setCompareOpen(true)} disabled={cmp.picked.length < 2}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 inline-flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-5 font-semibold whitespace-nowrap text-white shadow-xl disabled:bg-zinc-600 dark:bg-white dark:text-zinc-900">
          <ArrowsLeftRight weight="bold" />
          {cmp.picked.length < 2 ? "Pick one more to compare" : `Compare ${cmp.picked.length} plans`}
        </button>
      )}
      <CompareDialog plans={cmp.picked} open={compareOpen} onOpenChange={setCompareOpen} />
    </div>
  );
}
