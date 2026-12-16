// All plans: one-tap chips, the full filter set (sidebar on desktop, bottom sheet on phones),
// sorting, and the cards. Filters and sort live in the URL.
import { Drawer } from '@base-ui/react/drawer'
import { Toggle } from '@base-ui/react/toggle'
import { FunnelIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useMemo } from 'react'
import type { CirclePlans, RemovedPlan } from '../plans/circle-plans.ts'
import {
  APPS,
  countFilters,
  DATA,
  type Filters,
  matches,
  NO_FILTERS,
  SORTS,
  type SortKey,
  sortPlans,
  VALIDITY,
} from '../plans/filters.ts'
import * as format from '../plans/format.ts'
import { OPERATOR_NAMES, type Operator, type Plan } from '../plans/plan.ts'
import type { Compare } from './Compare.tsx'
import { CHIP, FilterFields } from './FilterFields.tsx'
import { cardId, PlanCard } from './PlanCard.tsx'
import { isPresetActive, PRESETS } from './presets.ts'
import { useFilters, useSort } from './url-state.ts'

const label = <K extends string>(list: readonly { key: K; label: string }[], key: K) =>
  list.find((x) => x.key === key)?.label ?? key

/** One removable chip per set filter value, so what's narrowing the list is always visible. */
function activeFilters(f: Filters): { label: string; remove: Partial<Filters> }[] {
  const without = <T,>(list: T[], x: T) => list.filter((y) => y !== x)
  return [
    ...f.operators.map((o) => ({
      label: OPERATOR_NAMES[o],
      remove: { operators: without(f.operators, o) },
    })),
    ...(f.minPrice != null || f.maxPrice != null
      ? [
          {
            label:
              f.minPrice != null && f.maxPrice != null
                ? `${format.price(f.minPrice)}–${format.price(f.maxPrice)}`
                : f.minPrice != null
                  ? `From ${format.price(f.minPrice)}`
                  : `Up to ${format.price(f.maxPrice ?? 0)}`,
            remove: { minPrice: null, maxPrice: null },
          },
        ]
      : []),
    ...f.validity.map((v) => ({
      label: label(VALIDITY, v),
      remove: { validity: without(f.validity, v) },
    })),
    ...f.data.map((d) => ({ label: label(DATA, d), remove: { data: without(f.data, d) } })),
    ...f.apps.map((a) => ({ label: label(APPS, a), remove: { apps: without(f.apps, a) } })),
    ...(f.unlimitedCalls ? [{ label: 'Unlimited calls', remove: { unlimitedCalls: false } }] : []),
    ...(f.unlimited5G ? [{ label: 'Unlimited 5G', remove: { unlimited5G: false } }] : []),
    ...(f.removed ? [{ label: 'Removed plans shown', remove: { removed: false } }] : []),
  ]
}

function FilterSheet({
  count,
  shown,
  clear,
  children,
}: {
  count: number
  shown: number
  clear: () => void
  children: React.ReactNode
}) {
  return (
    <Drawer.Root>
      <Drawer.Trigger className={`${CHIP} lg:hidden`}>
        <FunnelIcon aria-hidden />
        Filters
        {count > 0 && (
          <span className="grid size-5 place-items-center rounded-full bg-zinc-900 text-xs text-white tabular-nums dark:bg-white dark:text-zinc-900">
            {count}
            <span className="sr-only"> set</span>
          </span>
        )}
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 min-h-dvh bg-black opacity-[calc(0.4*(1-var(--drawer-swipe-progress)))] transition-opacity duration-[450ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0 supports-[-webkit-touch-callout:none]:absolute" />
        <Drawer.Viewport className="fixed inset-0 z-40 flex items-end justify-center">
          <Drawer.Popup className="-mb-12 flex max-h-[calc(88dvh+3rem)] w-full flex-col rounded-t-2xl bg-white pb-12 text-zinc-900 shadow-xl outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-[450ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:[transform:translateY(calc(100%-3rem+2px))] data-starting-style:[transform:translateY(calc(100%-3rem+2px))] data-swiping:select-none dark:bg-zinc-900 dark:text-zinc-100">
            <div
              className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-700"
              aria-hidden
            />
            <div className="flex items-center justify-between px-4 pt-2 pb-3">
              <Drawer.Title className="text-lg font-semibold">Filters</Drawer.Title>
              <button
                type="button"
                onClick={clear}
                disabled={count === 0}
                className="min-h-11 px-2 text-sm font-medium underline underline-offset-2 disabled:text-zinc-400 disabled:no-underline"
              >
                Clear all
              </button>
            </div>
            <Drawer.Content className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
              {children}
            </Drawer.Content>
            <div className="border-t border-zinc-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-zinc-800">
              <Drawer.Close className="flex min-h-12 w-full items-center justify-center rounded-xl bg-zinc-900 font-semibold text-white dark:bg-white dark:text-zinc-900">
                {shown === 0 ? 'No plans match' : `Show ${shown} ${shown === 1 ? 'plan' : 'plans'}`}
              </Drawer.Close>
            </div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export function AllPlans({
  plans,
  notes,
  focusId,
  onFocused,
  compare,
  changes,
  removed,
}: {
  plans: Plan[]
  /** Recent changes by plan id, for badges. */
  changes: CirclePlans['changes']
  /** Plans no longer sold here, listed when the toggle is on. */
  removed: RemovedPlan[]
  /** Shown next to an operator's name on its cards, e.g. "Maharashtra circle" for BSNL in Mumbai. */
  notes: CirclePlans['notes']
  /** A plan picked in Best picks: scroll to its card once it's on screen. */
  focusId: string | null
  onFocused: () => void
  compare: Pick<Compare, 'has' | 'toggle'>
}) {
  const [filters, setFilters] = useFilters()
  const [sort, setSort] = useSort()

  const operators = useMemo(() => [...new Set(plans.map((p) => p.operator))] as Operator[], [plans])
  const priceBounds = useMemo((): [number, number] => {
    const prices = plans.filter((p) => p.kind === filters.kind).map((p) => p.price)
    return [Math.min(...prices), Math.max(...prices)]
  }, [plans, filters.kind])

  const removedById = useMemo(() => new Map(removed.map((p) => [p.id, p.removed])), [removed])
  const list = useMemo(
    () =>
      sortPlans(
        [...plans, ...(filters.removed ? removed : [])].filter((p) => matches(p, filters)),
        sort,
      ),
    [plans, removed, filters, sort],
  )
  const current = list.filter((p) => !removedById.has(p.id))
  const bestId = current.length > 1 ? sortPlans(current, 'perDay')[0].id : null
  const removedShown = list.length - current.length
  const active = activeFilters(filters)
  const clear = () => setFilters({ ...NO_FILTERS, kind: filters.kind })

  useEffect(() => {
    if (!focusId) return
    const card = document.getElementById(cardId(focusId))
    if (!card) return
    card.scrollIntoView({ block: 'center' })
    card.focus({ preventScroll: true })
    card.dataset.focused = 'true'
    card.addEventListener('blur', () => delete card.dataset.focused, { once: true })
    onFocused()
  }, [focusId, onFocused])

  const fields = (
    <FilterFields
      filters={filters}
      setFilters={setFilters}
      operators={operators}
      priceBounds={priceBounds}
    />
  )

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
      <aside aria-labelledby="filters-heading" className="hidden lg:block">
        <div className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto pt-3 pr-3 pb-4 [scrollbar-width:thin]">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="filters-heading" className="text-lg font-semibold">
              Filters
            </h2>
            {countFilters(filters) > 0 && (
              <button
                type="button"
                onClick={clear}
                className="text-sm font-medium underline underline-offset-2"
              >
                Clear all
              </button>
            )}
          </div>
          {fields}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-20 -mx-4 bg-stone-50/90 px-4 py-3 backdrop-blur lg:mx-0 lg:px-0 dark:bg-zinc-950/90">
          <div
            className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0"
            role="toolbar"
            aria-label="Quick filters"
          >
            <FilterSheet count={countFilters(filters)} shown={list.length} clear={clear}>
              {fields}
            </FilterSheet>
            <span
              className="h-6 w-px shrink-0 bg-zinc-300 lg:hidden dark:bg-zinc-700"
              aria-hidden
            />
            {PRESETS.map((preset) => {
              const on = isPresetActive(preset, filters)
              return (
                <Toggle
                  key={preset.key}
                  pressed={on}
                  onPressedChange={(pressed) => {
                    setFilters(pressed ? { ...NO_FILTERS, ...preset.filters } : NO_FILTERS)
                    if (pressed && preset.sort) setSort(preset.sort)
                  }}
                  className={CHIP}
                >
                  {preset.label}
                </Toggle>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 py-2">
          <p className="mr-auto text-sm font-medium" aria-live="polite">
            {current.length} {filters.kind === 'addon' ? 'add-on packs' : 'plans'}
            {removedShown > 0 && `, ${removedShown} removed`}
          </p>
          <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
            Sort by
            <select
              name="sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="min-h-11 rounded-lg border border-zinc-300 bg-white px-2 text-base text-zinc-900 sm:min-h-9 sm:text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {active.length > 0 && (
          <ul className="flex flex-wrap gap-2 pb-3" aria-label="Active filters">
            {active.map((a) => (
              <li key={a.label}>
                <button
                  type="button"
                  onClick={() => setFilters(a.remove)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full bg-zinc-200/70 pr-2.5 pl-3 text-sm sm:min-h-8 dark:bg-zinc-800"
                >
                  {a.label}
                  <XIcon size={14} weight="bold" aria-hidden />
                  <span className="sr-only">, remove filter</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {list.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => (
              <li key={p.id} className="flex">
                <PlanCard
                  plan={p}
                  best={p.id === bestId}
                  note={notes[p.operator]}
                  compared={compare.has(p.id)}
                  onCompare={() => compare.toggle(p.id)}
                  change={changes[p.id]}
                  removed={removedById.get(p.id)}
                />
              </li>
            ))}
          </ul>
        ) : plans.length === 0 ? (
          // Every operator here is unavailable; the notice above says why
          <p className="rounded-2xl border border-dashed border-zinc-300 px-4 py-12 text-center font-medium dark:border-zinc-700">
            No plans to show right now
          </p>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 px-4 py-12 text-center dark:border-zinc-700">
            <p className="font-medium">No plans match these filters</p>
            <p className="mt-1 text-sm text-zinc-500">Remove a filter, or start again.</p>
            <button
              type="button"
              onClick={clear}
              className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
