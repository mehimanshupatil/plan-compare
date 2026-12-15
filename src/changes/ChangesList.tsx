// The /changes timeline, filterable by operator and kind of change (kept in the URL).
import { Toggle } from '@base-ui/react/toggle'
import { ArrowRightIcon } from '@phosphor-icons/react'
import { parseAsArrayOf, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { NuqsAdapter } from 'nuqs/adapters/react'
import { CHIP } from '../plan-list/FilterFields.tsx'
import { OPERATOR_STYLE } from '../plan-list/operator-style.ts'
import * as format from '../plans/format.ts'
import {
  CHANGE_KINDS,
  type ChangeEvent,
  type ChangeKind,
  changedFacts,
  kindOf,
  type PlanFacts,
  priceChange,
} from '../plans/history.ts'
import { OPERATOR_NAMES, Operator } from '../plans/plan.ts'
import { planPath } from '../plans/plan-pages.ts'
import {
  between,
  circlesText,
  eventId,
  istDate,
  planSummary,
  type TimelineDay,
  type TimelineItem,
  whenText,
} from '../plans/timeline.ts'

type Props = {
  days: TimelineDay[]
  /** The earliest fetch: no change before it can be known. */
  since: string | null
}

const listOf = <const T extends string>(values: readonly T[]) =>
  parseAsArrayOf(parseAsStringLiteral(values)).withDefault([])

const KIND_STYLE: Record<ChangeKind, string> = {
  hike: 'bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  cut: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  benefits: 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  added: 'bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
  removed: 'bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
}
const kindLabel = (k: ChangeKind) => CHANGE_KINDS.find((c) => c.key === k)?.label ?? k

function Tag({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${className}`}>
      {children}
    </span>
  )
}

/** "+ Netflix Basic, − JioCinema": a list's change reads better as what came and went. */
function extrasChange(before: PlanFacts, after: PlanFacts) {
  const added = after.benefits.filter((b) => !before.benefits.includes(b))
  const dropped = before.benefits.filter((b) => !after.benefits.includes(b))
  return [
    ...added.map((b) => ({ b, sign: '+', label: 'added' })),
    ...dropped.map((b) => ({ b, sign: '−', label: 'dropped' })),
  ]
}

/** Each fact that moved, "Data 1.5 GB/day → 2 GB/day"; the price has its own line. */
function FactChanges({ before, after }: { before: PlanFacts; after: PlanFacts }) {
  const facts = changedFacts(before, after).filter((f) => f.key !== 'price')
  if (facts.length === 0) return null
  return (
    <dl className="mt-2 space-y-1 text-sm">
      {facts.map((f) => (
        <div key={f.key} className="flex flex-wrap gap-x-2">
          <dt className="text-zinc-500">{f.label}</dt>
          {f.key === 'extras' ? (
            extrasChange(before, after).map(({ b, sign, label }) => (
              <dd key={b}>
                <span aria-hidden>{sign} </span>
                <span className="sr-only">{label}: </span>
                {b}
              </dd>
            ))
          ) : (
            <dd>
              {f.from} <span aria-hidden>→</span>
              <span className="sr-only"> to </span>{' '}
              <strong className="font-semibold">{f.to}</strong>
            </dd>
          )}
        </div>
      ))}
    </dl>
  )
}

function EventCard({ event: e }: { event: ChangeEvent }) {
  const kind = kindOf(e)
  const plan = e.after ?? e.before
  if (!plan) return null
  const priceMoved = e.before && e.after && e.before.price !== e.after.price
  return (
    <article
      id={eventId(e)}
      className="scroll-mt-4 rounded-2xl bg-white p-4 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Tag className={OPERATOR_STYLE[e.operator].tag}>{OPERATOR_NAMES[e.operator]}</Tag>
        <Tag className={KIND_STYLE[kind]}>{kindLabel(kind)}</Tag>
        <span className="text-xs text-zinc-500">{circlesText(e.circles)}</span>
      </div>
      <h3 className="mt-2 text-lg font-semibold tabular-nums">
        <a
          href={planPath(import.meta.env.BASE_URL, { ...plan, operator: e.operator })}
          className="underline-offset-4 hover:underline"
        >
          {priceMoved && e.before
            ? priceChange(e.before.price, plan.price)
            : format.price(plan.price)}
          <span className="ml-2 text-sm font-normal text-zinc-500">{planSummary(plan)}</span>
        </a>
      </h3>
      {e.before && e.after && <FactChanges before={e.before} after={e.after} />}
      <p className="mt-2 text-sm text-zinc-500">{whenText(e)}</p>
    </article>
  )
}

function ReplacedCard({ removed, added }: { removed: ChangeEvent; added: ChangeEvent }) {
  const [was, now] = [removed.before, added.after]
  if (!was || !now) return null
  return (
    <article
      id={eventId(removed)}
      className="scroll-mt-4 rounded-2xl bg-white p-4 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Tag className={OPERATOR_STYLE[removed.operator].tag}>
          {OPERATOR_NAMES[removed.operator]}
        </Tag>
        <Tag className={KIND_STYLE.benefits}>Possibly replaced</Tag>
        <span className="text-xs text-zinc-500">{circlesText(removed.circles)}</span>
      </div>
      <h3 className="mt-2 flex flex-wrap items-baseline gap-x-2 text-lg font-semibold tabular-nums">
        <span className="text-zinc-500 line-through decoration-1">
          <span className="sr-only">Removed </span>
          {format.price(was.price)}
        </span>
        <ArrowRightIcon aria-hidden className="self-center text-zinc-400" size={16} />
        <a
          href={planPath(import.meta.env.BASE_URL, { ...now, operator: added.operator })}
          className="underline-offset-4 hover:underline"
        >
          <span className="sr-only">, added </span>
          {format.price(now.price)}
        </a>
        <span className="text-sm font-normal text-zinc-500">{planSummary(now)}</span>
      </h3>
      <FactChanges before={was} after={now} />
      <p className="mt-2 text-sm text-zinc-500">
        One removed and one added {between(added)}. They may not be the same plan.
      </p>
    </article>
  )
}

const itemKinds = (item: TimelineItem): ChangeKind[] =>
  item.kind === 'event' ? [kindOf(item.event)] : ['added', 'removed']
const itemOperator = (item: TimelineItem) =>
  item.kind === 'event' ? item.event.operator : item.removed.operator

function Changes({ days, since }: Props) {
  const [filters, setFilters] = useQueryStates(
    {
      op: listOf(Operator.options),
      type: listOf(CHANGE_KINDS.map((k) => k.key)),
    },
    { history: 'replace' },
  )
  const shown = days
    .map((d) => ({
      ...d,
      items: d.items.filter(
        (item) =>
          (filters.op.length === 0 || filters.op.includes(itemOperator(item))) &&
          (filters.type.length === 0 || itemKinds(item).some((k) => filters.type.includes(k))),
      ),
    }))
    .filter((d) => d.items.length > 0)
  const total = days.reduce((n, d) => n + d.items.length, 0)
  const toggle = <T,>(list: T[], x: T, on: boolean) =>
    on ? [...list, x] : list.filter((y) => y !== x)

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      {total > 0 && (
        <div className="space-y-2 py-4">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Operator</legend>
            {Operator.options.map((o) => (
              <Toggle
                key={o}
                pressed={filters.op.includes(o)}
                onPressedChange={(on) => void setFilters({ op: toggle(filters.op, o, on) })}
                className={CHIP}
              >
                {OPERATOR_NAMES[o]}
              </Toggle>
            ))}
          </fieldset>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Kind of change</legend>
            {CHANGE_KINDS.map((k) => (
              <Toggle
                key={k.key}
                pressed={filters.type.includes(k.key)}
                onPressedChange={(on) => void setFilters({ type: toggle(filters.type, k.key, on) })}
                className={CHIP}
              >
                {k.label}
              </Toggle>
            ))}
          </fieldset>
        </div>
      )}

      {total === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 px-4 py-12 text-center text-pretty dark:border-zinc-700">
          <span className="block font-medium">No changes yet</span>
          <span className="mt-1 block text-sm text-zinc-500">
            {since
              ? `We've been checking plans since ${istDate(since)}. Changes show up here after the next check that finds one.`
              : 'Changes show up here once plans have been checked twice.'}
          </span>
        </p>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 px-4 py-12 text-center dark:border-zinc-700">
          <p className="font-medium">No changes match these filters</p>
          <button
            type="button"
            onClick={() => void setFilters({ op: null, type: null })}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
          >
            Clear filters
          </button>
        </div>
      ) : (
        shown.map((d) => (
          <section key={d.day} aria-labelledby={`day-${d.day}`} className="mt-6">
            <h2 id={`day-${d.day}`} className="mb-2 text-sm font-semibold text-zinc-500">
              Found on {istDate(`${d.day}T12:00:00+05:30`)}
            </h2>
            <ul className="space-y-3">
              {d.items.map((item) => (
                <li key={item.kind === 'event' ? eventId(item.event) : eventId(item.removed)}>
                  {item.kind === 'event' ? (
                    <EventCard event={item.event} />
                  ) : (
                    <ReplacedCard removed={item.removed} added={item.added} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

export function ChangesList(props: Props) {
  return (
    <NuqsAdapter>
      <Changes {...props} />
    </NuqsAdapter>
  )
}
