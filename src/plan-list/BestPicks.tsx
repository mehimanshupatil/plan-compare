// Best picks: how much data, for how long. Each box shows the lowest cost per day from each
// operator; tapping a plan or "See all" opens All plans narrowed to that box.
import { Tabs } from '@base-ui/react/tabs'
import { ArrowRightIcon, TrophyIcon } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { bestPicks, PICK_COLUMNS, PICK_ROWS, type PickCell } from '../plans/best-picks.ts'
import { costPerDay } from '../plans/filters.ts'
import * as format from '../plans/format.ts'
import type { Plan } from '../plans/plan.ts'
import { OPERATOR_NAMES } from '../plans/plan.ts'
import { OPERATOR_STYLE } from './operator-style.ts'

export type OpenBox = (cell: PickCell, planId?: string) => void

const SEGMENT =
  'min-h-11 rounded-lg px-3 text-sm font-medium text-zinc-600 outline-offset-2 focus-visible:outline-2 focus-visible:outline-zinc-900 data-active:bg-white data-active:text-zinc-900 data-active:shadow-sm sm:min-h-10 dark:text-zinc-400 dark:focus-visible:outline-white dark:data-active:bg-zinc-950 dark:data-active:text-zinc-100'

function Cell({ cell, open }: { cell: PickCell; open: OpenBox }) {
  if (cell.picks.length === 0)
    return <p className="grid min-h-16 place-items-center text-xs text-zinc-400">No plans</p>
  return (
    <div>
      <ul className="space-y-1">
        {cell.picks.map((p: Plan) => {
          const best = p.id === cell.bestId
          const operator = OPERATOR_NAMES[p.operator]
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => open(cell, p.id)}
                aria-label={`${operator} ${format.price(p.price)}, ${format.validity(p)}, ${format.rate(costPerDay(p))} a day${best ? ', lowest cost per day here' : ''}. Show plan`}
                className={`flex min-h-11 w-full items-center gap-1.5 rounded-lg px-2 text-left text-sm outline-offset-1 focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-white ${best ? 'bg-emerald-50 ring-1 ring-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:ring-emerald-800 dark:hover:bg-emerald-950' : 'hover:bg-stone-100 dark:hover:bg-zinc-800'}`}
              >
                <span
                  className={`size-2 shrink-0 rounded-full ${OPERATOR_STYLE[p.operator].dot}`}
                  aria-hidden
                />
                <span className="w-10 shrink-0 text-xs">{operator}</span>
                <span className="font-semibold tabular-nums">{format.price(p.price)}</span>
                <span className="ml-auto text-xs text-zinc-500 tabular-nums">
                  {format.rate(costPerDay(p))}/day
                </span>
                {best ? (
                  <TrophyIcon
                    size={14}
                    weight="fill"
                    className="shrink-0 text-emerald-600"
                    aria-hidden
                  />
                ) : (
                  <span className="w-3.5 shrink-0" aria-hidden />
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        onClick={() => open(cell)}
        className="mt-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-zinc-600 outline-offset-1 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-900 sm:min-h-9 dark:text-zinc-400 dark:hover:text-white dark:focus-visible:outline-white"
      >
        See all {cell.total}
        <span className="sr-only">
          {' '}
          plans with {PICK_ROWS.find((r) => r.key === cell.data)?.label},{' '}
          {PICK_COLUMNS.find((c) => c.key === cell.validity)?.label}
        </span>
        <ArrowRightIcon size={12} weight="bold" aria-hidden />
      </button>
    </div>
  )
}

export function BestPicks({ plans, open }: { plans: Plan[]; open: OpenBox }) {
  const grid = useMemo(() => bestPicks(plans), [plans])

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <p className="pb-3 text-sm text-pretty text-zinc-600 dark:text-zinc-400">
        The lowest cost per day from each operator, for each mix of data and validity.{' '}
        <TrophyIcon
          weight="fill"
          className="inline align-[-2px] text-emerald-600"
          aria-label="Trophy"
        />{' '}
        marks the best value in a box.
      </p>

      {/* Phones: one validity at a time, data levels stacked */}
      <Tabs.Root defaultValue={PICK_COLUMNS[0].key} className="xl:hidden">
        <div className="sticky top-0 z-20 -mx-4 bg-stone-50/90 px-4 py-2 backdrop-blur dark:bg-zinc-950/90">
          <Tabs.List
            aria-label="Validity"
            className="grid grid-cols-4 rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800"
          >
            {PICK_COLUMNS.map((c) => (
              <Tabs.Tab key={c.key} value={c.key} className={`${SEGMENT} px-1`}>
                {c.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </div>
        {PICK_COLUMNS.map((c, ci) => (
          <Tabs.Panel key={c.key} value={c.key} className="space-y-3 pt-2 outline-none">
            <p className="text-xs text-zinc-500">{c.hint}</p>
            {PICK_ROWS.map((r, ri) => (
              <section
                key={r.key}
                aria-labelledby={`pick-${c.key}-${r.key}`}
                className="rounded-2xl bg-white p-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
              >
                <h3 id={`pick-${c.key}-${r.key}`} className="mb-2 text-sm font-semibold">
                  {r.label}
                </h3>
                <Cell cell={grid[ri][ci]} open={open} />
              </section>
            ))}
          </Tabs.Panel>
        ))}
      </Tabs.Root>

      {/* Wider screens: the whole grid */}
      <div className="hidden overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 xl:block dark:bg-zinc-900 dark:ring-zinc-800">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">Best value plans by data per day and validity</caption>
          <thead>
            <tr>
              <td className="w-32 border-b border-zinc-200 dark:border-zinc-800" />
              {PICK_COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className="border-b border-l border-zinc-200 p-3 text-left dark:border-zinc-800"
                >
                  <div className="font-semibold">{c.label}</div>
                  <div className="text-xs font-normal text-zinc-500">{c.hint}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PICK_ROWS.map((r, ri) => (
              <tr key={r.key}>
                <th
                  scope="row"
                  className="border-b border-zinc-200 p-3 text-left align-top text-sm font-semibold dark:border-zinc-800"
                >
                  {r.label}
                </th>
                {PICK_COLUMNS.map((c, ci) => (
                  <td
                    key={c.key}
                    className="border-b border-l border-zinc-200 p-2 align-top dark:border-zinc-800"
                  >
                    <Cell cell={grid[ri][ci]} open={open} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
