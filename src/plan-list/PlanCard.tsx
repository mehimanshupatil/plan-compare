import { Toggle } from '@base-ui/react/toggle'
import {
  ArrowDownIcon,
  ArrowSquareOutIcon,
  ArrowUpIcon,
  ChatTextIcon,
  CheckIcon,
  LightningIcon,
  PhoneIcon,
  PlusIcon,
  SparkleIcon,
} from '@phosphor-icons/react'
import type { PlanChange } from '../plans/circle-plans.ts'
import { costPerDay, costPerGB } from '../plans/filters.ts'
import * as format from '../plans/format.ts'
import { OPERATOR_NAMES, type Plan } from '../plans/plan.ts'
import { planPath } from '../plans/plan-pages.ts'
import { windowText } from '../plans/timeline.ts'
import { OPERATOR_STYLE } from './operator-style.ts'

/** DOM id of a plan's card, so Best picks can jump to it. */
export const cardId = (planId: string) => `plan-${planId}`

const MAX_APPS = 4

const BADGE = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold'

/** "New", "₹299 → ₹349" or "Removed": what changed lately, in words, not only colour. */
function ChangeBadge({ plan: p, change, removed }: Pick<Props, 'plan' | 'change' | 'removed'>) {
  if (removed)
    return (
      <span className={`${BADGE} bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200`}>
        Removed
      </span>
    )
  if (!change) return null
  const when = windowText(change.previousFetchAt, change.detectedAt)
  if (change.type === 'added')
    return (
      <span
        className={`${BADGE} bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300`}
      >
        New<span className="sr-only"> plan, added {when}</span>
      </span>
    )
  const up = (change.oldPrice ?? 0) < p.price
  const Arrow = up ? ArrowUpIcon : ArrowDownIcon
  return (
    <span
      className={`${BADGE} ${up ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'}`}
    >
      <Arrow weight="bold" size={12} aria-hidden />
      <span className="sr-only">Price {up ? 'raised' : 'cut'} from </span>
      {format.price(change.oldPrice ?? 0)}
      <span aria-hidden> → </span>
      <span className="sr-only"> to </span>
      {format.price(p.price)}
      <span className="sr-only">, {when}</span>
    </span>
  )
}

type Props = {
  plan: Plan
  best: boolean
  note?: string
  /** Picked for the comparison. */
  compared: boolean
  onCompare: () => void
  /** Its change in the last 30 days, if any. */
  change?: PlanChange
  /** Set when it's no longer sold: shown only when asked for, and can't be recharged or compared. */
  removed?: { from: string; to: string }
}

export function PlanCard({ plan: p, best, note, compared, onCompare, change, removed }: Props) {
  const operator = OPERATOR_NAMES[p.operator]
  const apps = p.benefits
  const tiles = [
    { label: 'Data', value: format.data(p) },
    { label: 'Per day', value: format.rate(costPerDay(p)) },
    { label: 'Per GB', value: format.rate(costPerGB(p)) },
  ]
  const facts = [
    { label: 'Calls', value: format.calls(p), Icon: PhoneIcon },
    { label: 'SMS', value: format.sms(p), Icon: ChatTextIcon },
  ]
  const titleId = `${cardId(p.id)}-title`

  return (
    <article
      id={cardId(p.id)}
      data-removed={removed ? true : undefined}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex w-full scroll-mt-40 flex-col rounded-2xl bg-white p-4 ring-1 ring-zinc-200 data-[removed=true]:bg-stone-50 data-[removed=true]:dark:bg-zinc-900/50 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 data-[focused=true]:ring-2 data-[focused=true]:ring-zinc-900 dark:bg-zinc-900 dark:ring-zinc-800 dark:focus-visible:ring-white dark:data-[focused=true]:ring-white"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${OPERATOR_STYLE[p.operator].tag}`}
          >
            {operator}
            {note && <span className="font-normal"> · {note}</span>}
          </span>
          <ChangeBadge plan={p} change={change} removed={removed} />
        </div>
        {best && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            <SparkleIcon weight="fill" size={12} aria-hidden />
            Lowest cost per day
          </span>
        )}
      </div>

      <h3 id={titleId} className="mt-3">
        {/* The plan's own page: benefits, circles and price history */}
        <a
          href={planPath(import.meta.env.BASE_URL, p)}
          className="group flex items-baseline gap-2 rounded-lg outline-offset-2 focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-white"
        >
          <span className="text-3xl font-bold tracking-tight tabular-nums underline-offset-4 group-hover:underline">
            {format.price(p.price)}
          </span>
          <span className="text-zinc-500">
            <span className="sr-only">{operator}, </span>
            {format.validity(p)}
          </span>
        </a>
      </h3>
      {removed && (
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          No longer sold: removed {windowText(removed.from, removed.to)}.
        </p>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-1.5">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="min-w-0 rounded-xl bg-stone-100 px-1.5 py-1.5 dark:bg-zinc-800/60"
          >
            <dt className="text-[11px] tracking-wide text-zinc-500 uppercase">{t.label}</dt>
            <dd
              className={`text-sm font-semibold tabular-nums ${t.value === format.NONE ? 'text-zinc-400 dark:text-zinc-600' : ''}`}
            >
              {t.value}
            </dd>
          </div>
        ))}
      </dl>

      <dl className="mt-3 space-y-1 text-sm">
        {facts.map(({ label, value, Icon }) => (
          <div key={label} className="flex items-center gap-1.5">
            <Icon aria-hidden className="text-zinc-400" />
            <dt className="text-zinc-500">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
        {p.unlimited5G && !p.unlimitedData && (
          <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
            <LightningIcon weight="fill" aria-hidden />
            <dt className="sr-only">5G</dt>
            <dd>Unlimited 5G</dd>
          </div>
        )}
      </dl>

      {apps.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1" aria-label="Included apps">
          {apps.slice(0, MAX_APPS).map((a) => (
            <li key={a} className="rounded-md bg-stone-100 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
              {a}
            </li>
          ))}
          {apps.length > MAX_APPS && (
            <li
              className="px-1 py-0.5 text-xs text-zinc-500"
              title={apps.slice(MAX_APPS).join(', ')}
            >
              +{apps.length - MAX_APPS} more
            </li>
          )}
        </ul>
      )}

      {removed ? (
        <div className="mt-auto pt-4">
          <a
            href={planPath(import.meta.env.BASE_URL, p)}
            className="flex min-h-11 items-center justify-center rounded-xl border border-zinc-300 text-sm font-semibold hover:bg-stone-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            See its price history
            <span className="sr-only">
              : {operator} {format.price(p.price)}
            </span>
          </a>
        </div>
      ) : (
        <div className="@container mt-auto flex gap-2 pt-4">
          <a
            href={p.rechargeUrl}
            target="_blank"
            rel="noopener"
            className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-sm font-semibold whitespace-nowrap text-white outline-offset-2 hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-zinc-900 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:focus-visible:outline-white"
          >
            {/* The operator is on the card's tag; a narrow card shows just "Recharge" */}
            <span>
              Recharge
              <span className="sr-only @min-[18rem]:not-sr-only @min-[18rem]:whitespace-nowrap">
                {' '}
                on {operator}
              </span>
            </span>
            <ArrowSquareOutIcon aria-hidden className="shrink-0" />
            <span className="sr-only">(opens {operator}'s site)</span>
          </a>
          <Toggle
            pressed={compared}
            onPressedChange={onCompare}
            aria-label={`Compare ${format.price(p.price)} ${operator}, ${format.validity(p)}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-300 px-3 text-sm font-semibold outline-offset-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-zinc-900 data-pressed:border-zinc-900 data-pressed:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 dark:focus-visible:outline-white dark:data-pressed:border-white dark:data-pressed:bg-zinc-800"
          >
            {compared ? (
              <CheckIcon weight="bold" aria-hidden />
            ) : (
              <PlusIcon weight="bold" aria-hidden />
            )}
            Compare
          </Toggle>
        </div>
      )}
    </article>
  )
}
