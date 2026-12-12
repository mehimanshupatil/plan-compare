// The plan list island: Best picks and All plans, with the view, filters and sort in the URL.
import { Tabs } from '@base-ui/react/tabs'
import { NuqsAdapter } from 'nuqs/adapters/react'
import { useCallback, useState } from 'react'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'
import { NO_FILTERS } from '../plans/filters.ts'
import type { Plan } from '../plans/plan.ts'
import { AllPlans } from './AllPlans.tsx'
import { BestPicks, type OpenBox } from './BestPicks.tsx'
import { useFilters, useSort, useView } from './url-state.ts'

const VIEW_TAB =
  'min-h-11 rounded-lg px-4 text-sm font-medium text-zinc-600 outline-offset-2 focus-visible:outline-2 focus-visible:outline-zinc-900 data-active:bg-white data-active:text-zinc-900 data-active:shadow-sm sm:min-h-10 dark:text-zinc-400 dark:focus-visible:outline-white dark:data-active:bg-zinc-950 dark:data-active:text-zinc-100'

type Props = { plans: Plan[]; summary: string }

function Views({ plans, summary }: Props) {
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
        <p className="text-sm text-zinc-500">{summary}</p>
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
      </header>
      <Tabs.Panel value="picks" className="outline-none">
        <BestPicks plans={plans} open={open} />
      </Tabs.Panel>
      <Tabs.Panel value="all" className="outline-none">
        <AllPlans plans={plans} focusId={focusId} onFocused={onFocused} />
      </Tabs.Panel>
    </Tabs.Root>
  )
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

export function PlanList(props: Props) {
  return (
    <ErrorBoundary
      FallbackComponent={Fallback}
      onError={(error) => console.error('Plan list crashed', error)}
    >
      <NuqsAdapter>
        <Views {...props} />
      </NuqsAdapter>
    </ErrorBoundary>
  )
}
