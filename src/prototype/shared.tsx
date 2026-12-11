// PROTOTYPE: throwaway helpers shared by the UI variants. Not production code.
import { Dialog } from "@base-ui/react/dialog";
import { X } from "@phosphor-icons/react";
import { useState } from "react";
import raw from "./plans-data.json";

export type Plan = {
  id: string;
  operator: "Jio" | "Airtel" | "Vi" | "BSNL";
  price: number;
  validityDays: number | null;
  dataPerDayGB: number | null;
  totalDataGB: number | null;
  unlimited5G: boolean;
  calls: string | null;
  sms: string | null;
  ott: string[];
  category: string;
};

export const PLANS = raw as Plan[];

export const OPERATOR_STYLE: Record<Plan["operator"], { dot: string; text: string; soft: string }> = {
  Jio: { dot: "bg-indigo-500", text: "text-indigo-700 dark:text-indigo-300", soft: "bg-indigo-50 dark:bg-indigo-950/60" },
  Airtel: { dot: "bg-rose-500", text: "text-rose-700 dark:text-rose-300", soft: "bg-rose-50 dark:bg-rose-950/60" },
  Vi: { dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-300", soft: "bg-amber-50 dark:bg-amber-950/60" },
  BSNL: { dot: "bg-teal-500", text: "text-teal-700 dark:text-teal-300", soft: "bg-teal-50 dark:bg-teal-950/60" },
};

/** Add-on packs (data top-ups, 5G upgrades, talktime) have no calls of their own. */
export const isAddon = (p: Plan) => !p.calls;
export const perDay = (p: Plan) => (p.validityDays ? p.price / p.validityDays : null);
export const perGB = (p: Plan) => (p.totalDataGB ? p.price / p.totalDataGB : null);
export const rupee = (n: number | null, digits = 0) =>
  n == null ? "—" : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits })}`;
export const dataLabel = (p: Plan) =>
  p.dataPerDayGB ? `${p.dataPerDayGB} GB/day` : p.totalDataGB ? `${+p.totalDataGB.toFixed(1)} GB` : "No data";
export const validityLabel = (p: Plan) => (p.validityDays ? `${p.validityDays} days` : "Base pack");

export type SortKey = "price" | "perDay" | "perGB" | "validity";
export const SORTS: { key: SortKey; label: string }[] = [
  { key: "perDay", label: "Cost / day" },
  { key: "price", label: "Price" },
  { key: "perGB", label: "Cost / GB" },
  { key: "validity", label: "Validity" },
];
export function sortPlans(plans: Plan[], key: SortKey) {
  const v = (p: Plan) =>
    key === "price" ? p.price : key === "perDay" ? perDay(p) : key === "perGB" ? perGB(p) : -(p.validityDays ?? 0);
  return [...plans].sort((a, b) => (v(a) ?? Infinity) - (v(b) ?? Infinity));
}

export function OperatorTag({ op }: { op: Plan["operator"] }) {
  const s = OPERATOR_STYLE[op];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${s.text}`}>
      <span className={`size-2 rounded-full ${s.dot}`} aria-hidden />
      {op}
    </span>
  );
}

/** Side-by-side comparison of picked plans. Shared so every variant opens the same comparison. */
export function CompareDialog({
  plans,
  open,
  onOpenChange,
}: { plans: Plan[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const rows: { label: string; get: (p: Plan) => string; best?: (p: Plan) => number | null }[] = [
    { label: "Price", get: (p) => rupee(p.price), best: (p) => p.price },
    { label: "Validity", get: validityLabel, best: (p) => (p.validityDays ? -p.validityDays : null) },
    { label: "Cost / day", get: (p) => rupee(perDay(p), 2), best: perDay },
    { label: "Data", get: dataLabel, best: (p) => (p.totalDataGB ? -p.totalDataGB : null) },
    { label: "Cost / GB", get: (p) => rupee(perGB(p), 2), best: perGB },
    { label: "Calls", get: (p) => p.calls ?? "—" },
    { label: "SMS", get: (p) => p.sms ?? "—" },
    { label: "5G", get: (p) => (p.unlimited5G ? "Unlimited 5G" : "—") },
    { label: "Apps", get: (p) => p.ott.join(", ") || "—" },
  ];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-black/40 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(52rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:data-[ending-style]:translate-y-[-45%] sm:data-[ending-style]:opacity-0 sm:data-[starting-style]:translate-y-[-45%] sm:data-[starting-style]:opacity-0 dark:bg-zinc-900">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-lg font-semibold">Compare {plans.length} plans</Dialog.Title>
            <Dialog.Close className="grid size-10 place-items-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close">
              <X size={20} />
            </Dialog.Close>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-sm">
              <thead>
                <tr>
                  <th className="w-24" />
                  {plans.map((p) => (
                    <th key={p.id} className="px-2 pb-2 text-left align-bottom">
                      <OperatorTag op={p.operator} />
                      <div className="text-xl font-semibold tabular-nums">{rupee(p.price)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const scores = r.best ? plans.map(r.best) : [];
                  const valid = scores.filter((s): s is number => s != null);
                  const min = valid.length > 1 ? Math.min(...valid) : null;
                  return (
                    <tr key={r.label} className="border-t border-zinc-200 dark:border-zinc-800">
                      <th className="py-2 pr-2 text-left font-normal text-zinc-500">{r.label}</th>
                      {plans.map((p, i) => (
                        <td key={p.id} className={`px-2 py-2 tabular-nums ${min != null && scores[i] === min ? "font-semibold text-emerald-700 dark:text-emerald-400" : ""}`}>
                          {r.get(p)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function useCompare() {
  // prototype: plain state, max 3
  const [ids, setIds] = useState<string[]>([]);
  const toggle = (id: string) =>
    setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? cur : [...cur, id]));
  const picked = ids.map((id) => PLANS.find((p) => p.id === id)!).filter(Boolean);
  return { ids, toggle, picked, clear: () => setIds([]) };
}

