// The compare tray and the side-by-side comparison. The picked plans live in the URL, so a shared
// link opens the same comparison.
import { Dialog } from '@base-ui/react/dialog'
import { ArrowSquareOutIcon, ArrowsLeftRightIcon, XIcon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { COMPARE_ROWS, MAX_COMPARE, toggle, winners } from '../plans/compare.ts'
import * as format from '../plans/format.ts'
import { OPERATOR_NAMES, type Plan } from '../plans/plan.ts'
import { OPERATOR_STYLE } from './operator-style.ts'
import { useCompareIds, useCompareOpen } from './url-state.ts'

/** "₹299 Jio, 28 days": how a picked plan is named to screen readers and in the tray. */
const planName = (p: Plan) =>
  `${format.price(p.price)} ${OPERATOR_NAMES[p.operator]}, ${format.validity(p)}`

export type Compare = ReturnType<typeof useCompare>

/**
 * The picked plans among `plans`. Ids that aren't (the circle is still loading, or the plan isn't
 * sold here) are kept in the URL; `missing` counts them once `settled`.
 */
export function useCompare(plans: Plan[], settled: boolean) {
  const [ids, setIds] = useCompareIds()
  const [open, setOpen] = useCompareOpen()
  const [refused, setRefused] = useState(false)

  const byId = new Map(plans.map((p) => [p.id, p]))
  const picked = ids.flatMap((id) => byId.get(id) ?? [])
  // Once loaded, a plan that isn't sold here doesn't take one of the places
  const live = settled ? picked.map((p) => p.id) : ids
  const save = (next: string[]) => {
    setRefused(false)
    void setIds(next.length ? next : null)
    if (next.length === 0) void setOpen(null)
  }
  return {
    picked,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => {
      const next = toggle(live, id)
      if (next) save(next)
      else setRefused(true)
    },
    clear: () => save([]),
    missing: settled ? ids.length - picked.length : 0,
    dropMissing: () => save(live),
    refused,
    open: open && picked.length > 0,
    setOpen: (o: boolean) => void setOpen(o || null),
  }
}

function Missing({ compare: c }: { compare: Compare }) {
  if (c.missing === 0) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-amber-900 dark:text-amber-200">
      {c.missing === 1 ? '1 plan' : `${c.missing} plans`} in this link{' '}
      {c.missing === 1 ? "isn't" : "aren't"} sold in this circle any more.
      <button
        type="button"
        onClick={c.dropMissing}
        className="min-h-11 font-semibold underline underline-offset-2 sm:min-h-0"
      >
        Remove {c.missing === 1 ? 'it' : 'them'}
      </button>
    </p>
  )
}

/** Fixed to the bottom while any plan is picked: what's picked, and the way into the comparison. */
export function CompareTray({ compare: c }: { compare: Compare }) {
  const n = c.picked.length
  if (n === 0 && c.missing === 0) return null
  return (
    <section
      aria-label="Compare plans"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95"
    >
      <div className="mx-auto max-w-6xl space-y-2 px-4 py-3">
        <p
          role="status"
          className="text-sm font-medium text-amber-900 empty:hidden dark:text-amber-200"
        >
          {c.refused && `You can compare up to ${MAX_COMPARE} plans. Remove one to add another.`}
        </p>
        <Missing compare={c} />
        {n > 0 && (
          <div className="flex items-center gap-2">
            {/* Phones: a count; wider screens: each plan, removable */}
            <p className="mr-auto text-sm sm:hidden">
              {n} of {MAX_COMPARE} picked
            </p>
            <ul
              aria-label="Picked plans"
              className="mr-auto hidden min-w-0 flex-wrap gap-2 sm:flex"
            >
              {c.picked.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => c.toggle(p.id)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-stone-100 pr-2.5 pl-3 text-sm hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    <span
                      className={`size-2 rounded-full ${OPERATOR_STYLE[p.operator].dot}`}
                      aria-hidden
                    />
                    {planName(p)}
                    <XIcon size={14} weight="bold" aria-hidden />
                    <span className="sr-only">, remove from compare</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={c.clear}
              className="min-h-11 px-2 text-sm font-medium underline underline-offset-2 sm:min-h-9"
            >
              Clear
            </button>
            {n < 2 ? (
              <p className="text-sm text-zinc-500">Pick one more to compare</p>
            ) : (
              <button
                type="button"
                onClick={() => c.setOpen(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white outline-offset-2 hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-zinc-900 sm:min-h-10 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:focus-visible:outline-white"
              >
                <ArrowsLeftRightIcon weight="bold" aria-hidden />
                Compare {n} plans
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** The plans side by side, the best in each row highlighted. A bottom sheet on phones. */
export function CompareDialog({
  compare: c,
  notes,
}: {
  compare: Compare
  notes: Partial<Record<Plan['operator'], string>>
}) {
  const plans = c.picked
  // A removed plan's button goes with it, so focus moves to Close rather than to the page
  const closeRef = useRef<HTMLButtonElement>(null)
  const remove = (id: string) => {
    c.toggle(id)
    closeRef.current?.focus()
  }
  return (
    <Dialog.Root open={c.open} onOpenChange={c.setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-white text-zinc-900 shadow-xl outline-none transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:translate-y-full data-starting-style:translate-y-full sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(56rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:data-ending-style:translate-y-[-48%] sm:data-ending-style:opacity-0 sm:data-starting-style:translate-y-[-48%] sm:data-starting-style:opacity-0 dark:bg-zinc-900 dark:text-zinc-100">
          <div className="flex items-start justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
            <div>
              <Dialog.Title className="text-lg font-semibold">
                Compare {plans.length} {plans.length === 1 ? 'plan' : 'plans'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {plans.length < 2
                  ? 'Add another plan from the list to compare it.'
                  : 'The best in each row is highlighted.'}
              </Dialog.Description>
            </div>
            <Dialog.Close
              ref={closeRef}
              aria-label="Close"
              className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full outline-offset-1 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-zinc-900 dark:hover:bg-zinc-800 dark:focus-visible:outline-white"
            >
              <XIcon size={20} aria-hidden />
            </Dialog.Close>
          </div>
          <div className="px-4 sm:px-6">
            <Missing compare={c} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[4.5rem] sm:w-32" />
              </colgroup>
              <thead>
                <tr>
                  <td />
                  {plans.map((p) => (
                    <th
                      key={p.id}
                      scope="col"
                      className="px-1.5 pb-3 text-left align-top font-normal sm:px-3"
                    >
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${OPERATOR_STYLE[p.operator].tag}`}
                      >
                        {OPERATOR_NAMES[p.operator]}
                        <span className="sr-only">
                          {' '}
                          {format.price(p.price)}, {format.validity(p)}
                        </span>
                      </span>
                      {notes[p.operator] && (
                        <span className="mt-1 block text-xs text-zinc-500">
                          {notes[p.operator]}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => remove(p.id)}
                        className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-xs font-medium text-zinc-600 underline underline-offset-2 sm:min-h-8 dark:text-zinc-400"
                      >
                        Remove<span className="sr-only"> {planName(p)}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((row) => {
                  const won = plans.length > 1 ? winners(plans, row.score) : new Set<string>()
                  return (
                    <tr key={row.label} className="border-t border-zinc-200 dark:border-zinc-800">
                      <th
                        scope="row"
                        className="py-2 pr-2 text-left align-top font-normal text-zinc-500"
                      >
                        {row.label}
                      </th>
                      {plans.map((p) => (
                        <td
                          key={p.id}
                          className={`px-1.5 py-2 align-top break-words tabular-nums sm:px-3 ${won.has(p.id) ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : ''}`}
                        >
                          {row.show(p)}
                          {won.has(p.id) && <span className="sr-only"> (best)</span>}
                        </td>
                      ))}
                    </tr>
                  )
                })}
                <tr>
                  <td />
                  {plans.map((p) => (
                    <td key={p.id} className="px-1.5 pt-3 align-top sm:px-3">
                      <a
                        href={p.rechargeUrl}
                        target="_blank"
                        rel="noopener"
                        className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-zinc-900 px-2 text-center text-xs font-semibold text-white outline-offset-2 hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-zinc-900 sm:text-sm dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:focus-visible:outline-white"
                      >
                        Recharge
                        <span className="sr-only">
                          {' '}
                          {planName(p)} on {OPERATOR_NAMES[p.operator]}'s site
                        </span>
                        <ArrowSquareOutIcon aria-hidden className="shrink-0" />
                      </a>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
