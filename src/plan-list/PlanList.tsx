// The plan list island: Best picks and All plans for the visitor's circle, with the circle, view,
// filters and sort in the URL.
import { Tabs } from '@base-ui/react/tabs'
import { CaretDownIcon, MapPinIcon } from '@phosphor-icons/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { NuqsAdapter } from 'nuqs/adapters/react'
import { useCallback, useEffect, useState } from 'react'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'
import {
  type CirclePlans,
  type Notice,
  recentChanges,
  withFreshness,
} from '../plans/circle-plans.ts'
import { circleName } from '../plans/circles.ts'
import { NO_FILTERS } from '../plans/filters.ts'
import { OPERATOR_NAMES, type Operator } from '../plans/plan.ts'
import { AllPlans } from './AllPlans.tsx'
import { BestPicks, type OpenBox } from './BestPicks.tsx'
import { CirclePicker } from './CirclePicker.tsx'
import { CompareDialog, CompareTray, useCompare } from './Compare.tsx'
import { useCircle, useCirclePlans } from './circle.ts'
import { useFilters, useSort, useView } from './url-state.ts'

const VIEW_TAB =
  'min-h-11 rounded-lg px-4 text-sm font-medium text-zinc-600 outline-offset-2 focus-visible:outline-2 focus-visible:outline-zinc-900 data-active:bg-white data-active:text-zinc-900 data-active:shadow-sm sm:min-h-10 dark:text-zinc-400 dark:focus-visible:outline-white dark:data-active:bg-zinc-950 dark:data-active:text-zinc-100'

type Props = {
  /** National plans, built into the page: shown until the visitor's circle has loaded. */
  national: CirclePlans
}

/** "Jio, Airtel · prices checked 12 Dec 2026" (the oldest check, to be safe). */
function describe(checkedAt: CirclePlans['checkedAt']): string | null {
  const operators = Object.keys(checkedAt) as Operator[]
  if (operators.length === 0) return null
  const oldest = Object.values(checkedAt).sort()[0]
  return `${operators.map((o) => OPERATOR_NAMES[o]).join(', ')} · prices checked ${dayjs(oldest).format('D MMM YYYY')}`
}

function Views({ national }: Props) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [circle, setCircle] = useCircle(() => setPickerOpen(true))
  const query = useCirclePlans(circle)
  const shown = query.data ?? national
  // Freshness depends on today, so it's worked out only in the browser: the page is built earlier
  const now = useNow()
  const fresh = now
    ? withFreshness(shown, now)
    : { plans: shown.plans, notices: [], checkedAt: shown.checkedAt }
  const plans = fresh.plans
  // Badges last 30 days from when a change was found, so they too are worked out in the browser
  const changes = now ? recentChanges(shown.changes, now) : {}
  const operatorsShown = new Set(plans.map((p) => p.operator))
  const removed = shown.removed.filter((p) => operatorsShown.has(p.operator))
  // Until the circle's plans are in, picked circle plans aren't missing, just not loaded yet
  const compare = useCompare(plans, circle ? query.isSuccess : true)

  const [view, setView] = useView()
  const [, setFilters] = useFilters()
  const [, setSort] = useSort()
  const [focusId, setFocusId] = useState<string | null>(null)

  // Best picks hands over to All plans narrowed to the box, optionally pointing at one plan
  const open: OpenBox = (cell, planId) => {
    setFilters({ ...NO_FILTERS, validity: [cell.validity], data: [cell.data] })
    setSort('perDay')
    setFocusId(planId ?? null)
    void setView('all')
    if (!planId) window.scrollTo({ top: 0 })
  }
  const onFocused = useCallback(() => setFocusId(null), [])

  return (
    <Tabs.Root value={view} onValueChange={(v) => void setView(v)}>
      <header className="mx-auto max-w-6xl px-4 pt-8 pb-4">
        <div className="flex flex-wrap items-center gap-x-2 text-sm text-zinc-500">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-medium text-zinc-900 outline-offset-1 hover:bg-zinc-200/60 focus-visible:outline-2 focus-visible:outline-zinc-900 sm:min-h-9 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-white"
          >
            <MapPinIcon aria-hidden />
            {circle ? circleName(circle) : 'Choose your circle'}
            <span className="sr-only">{circle ? ', change circle' : ''}</span>
            <CaretDownIcon size={12} weight="bold" aria-hidden />
          </button>
          <span>{describe(fresh.checkedAt)}</span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {view === 'picks' ? 'How much data, for how long?' : 'All prepaid plans'}
        </h1>
        <Tabs.List
          aria-label="View"
          className="mt-4 inline-flex rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800"
        >
          <Tabs.Tab value="picks" className={VIEW_TAB}>
            Best picks
          </Tabs.Tab>
          <Tabs.Tab value="all" className={VIEW_TAB}>
            All plans
          </Tabs.Tab>
        </Tabs.List>
        <CircleStatus circle={circle} query={query} onChoose={() => setPickerOpen(true)} />
        <FreshnessNotices notices={fresh.notices} />
      </header>
      <CirclePicker
        circle={circle}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(c) => {
          void setCircle(c)
          setPickerOpen(false)
        }}
      />
      <Tabs.Panel value="picks" className="outline-none">
        <BestPicks plans={plans} open={open} />
      </Tabs.Panel>
      <Tabs.Panel value="all" className="outline-none">
        <AllPlans
          plans={plans}
          notes={shown.notes}
          focusId={focusId}
          onFocused={onFocused}
          compare={compare}
          changes={changes}
          removed={removed}
        />
      </Tabs.Panel>
      <CompareTray compare={compare} />
      {/* Room for the tray, so it never covers the last plans */}
      {(compare.picked.length > 0 || compare.missing > 0) && <div className="h-24" aria-hidden />}
      <CompareDialog compare={compare} notes={shown.notes} />
    </Tabs.Root>
  )
}

/** Why the list may be national-only right now: no circle yet, loading, or failed to load. */
/** Today's date once the page is running in the browser; null while it's being built. */
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => setNow(new Date()), [])
  return now
}

const listFormat = new Intl.ListFormat('en-IN', { type: 'conjunction' })

/**
 * One line for operators whose prices may be out of date, one for those taken out after a week
 * without a successful fetch, each with the oldest last-checked date among them.
 */
function FreshnessNotices({ notices }: { notices: Notice[] }) {
  const lines = (['stale', 'unavailable'] as const).flatMap((state) => {
    const these = notices.filter((n) => n.state === state)
    if (these.length === 0) return []
    const who = listFormat.format(these.map((n) => OPERATOR_NAMES[n.operator]))
    const when = dayjs(these.map((n) => n.checkedAt).sort()[0]).format('D MMM YYYY')
    return [
      {
        state,
        text:
          state === 'stale'
            ? `${who} prices may be out of date: we couldn't check them on schedule. Last checked ${when}.`
            : `${who} plans are hidden: we haven't been able to check them since ${when}.`,
      },
    ]
  })
  if (lines.length === 0) return null
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {lines.map(({ state, text }) => (
        <li
          key={state}
          className={`rounded-xl px-3 py-2 text-pretty ${state === 'stale' ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200' : 'bg-zinc-200/60 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}
        >
          {text}
        </li>
      ))}
    </ul>
  )
}

function CircleStatus({
  circle,
  query,
  onChoose,
}: {
  circle: ReturnType<typeof useCircle>[0]
  query: ReturnType<typeof useCirclePlans>
  onChoose: () => void
}) {
  const box = 'mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm'
  if (!circle)
    return (
      <p className={`${box} bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200`}>
        Showing Jio's national plans. Choose your circle to add Airtel, Vi and BSNL.
        <button
          type="button"
          onClick={onChoose}
          className="min-h-11 font-semibold underline underline-offset-2 sm:min-h-0"
        >
          Choose circle
        </button>
      </p>
    )
  if (query.isPending)
    return (
      <p role="status" className={`${box} bg-zinc-200/60 dark:bg-zinc-800`}>
        Loading {circleName(circle)} plans…
      </p>
    )
  if (query.isError)
    return (
      <div
        role="alert"
        className={`${box} bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-200`}
      >
        Couldn't load {circleName(circle)} plans, so only national plans are shown.
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="min-h-11 font-semibold underline underline-offset-2 sm:min-h-0"
        >
          Try again
        </button>
      </div>
    )
  return null
}

function Fallback(_: FallbackProps) {
  return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-16 text-center">
      <p className="text-lg font-semibold">Something went wrong showing the plans</p>
      <p className="mt-1 text-sm text-zinc-500">
        Starting again clears the filters, which fixes most problems.
      </p>
      <button
        type="button"
        // A fresh load without the query string, in case a hand-edited URL caused it
        onClick={() => location.assign(location.pathname)}
        className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
      >
        Start again
      </button>
    </div>
  )
}

const queryClient = new QueryClient()

export function PlanList(props: Props) {
  return (
    <ErrorBoundary
      FallbackComponent={Fallback}
      onError={(error) => console.error('Plan list crashed', error)}
    >
      <QueryClientProvider client={queryClient}>
        <NuqsAdapter>
          <Views {...props} />
        </NuqsAdapter>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
