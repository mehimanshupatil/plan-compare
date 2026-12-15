// The changes timeline: events grouped by the day they were found, with a removed and an added plan
// on the same day shown together as "possibly replaced". Used by /changes and /changes.xml.
import { CIRCLES, circleName } from './circles.ts'
import * as format from './format.ts'
import { type ChangeEvent, kindOf, type PlanFacts, priceChange } from './history.ts'
import { OPERATOR_NAMES } from './plan.ts'

const IST = 'Asia/Kolkata'

/** The day in India, "2026-12-16": runs happen early morning IST, late evening UTC the day before. */
export const istDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: IST })

/** "16 Dec 2026" in India's time zone. */
export const istDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/** A stable anchor for an event, for links and the feed's guid. */
export const eventId = (e: ChangeEvent) =>
  [e.operator, e.type, e.before?.id ?? '', e.after?.id ?? '', istDay(e.detectedAt)]
    .join('-')
    .replace(/[^a-zA-Z0-9-]+/g, '-')

/**
 * "between 1 Dec 2026 and 16 Dec 2026": we only know a change happened between two checks. When
 * both checks fall on the same day, "on 14 Dec 2026".
 */
export function windowText(from: string, to: string): string {
  const [a, b] = [istDate(from), istDate(to)]
  return a === b ? `on ${b}` : `between ${a} and ${b}`
}

export const between = (e: ChangeEvent) => windowText(e.previousFetchAt, e.detectedAt)

/** "Changed between 1 Dec 2026 and 16 Dec 2026", "Added between …" */
export const whenText = (e: ChangeEvent) =>
  `${e.type === 'changed' ? 'Changed' : e.type === 'added' ? 'Added' : 'Removed'} ${between(e)}`

/** "All circles", "Delhi NCR and Kerala", "18 circles". */
export function circlesText(circles: ChangeEvent['circles']): string {
  if (circles === 'all' || circles.length === CIRCLES.length) return 'All circles'
  if (circles.length <= 3) return circles.map(circleName).join(', ')
  return `${circles.length} circles`
}

/** "28 days · 1.5 GB/day" */
export const planSummary = (p: PlanFacts) =>
  [format.validity(p), format.data(p)].filter((s) => s !== format.NONE).join(' · ')

/** One line for a feed item or a heading: "Airtel ₹299 → ₹349, +17% (28 days · 1.5 GB/day)". */
export function eventTitle(e: ChangeEvent): string {
  const op = OPERATOR_NAMES[e.operator]
  const plan = e.after ?? e.before
  if (!plan) return op
  const what = `(${planSummary(plan)})`
  switch (kindOf(e)) {
    case 'hike':
    case 'cut':
      return `${op} ${priceChange(e.before?.price ?? 0, plan.price)} ${what}`
    case 'benefits':
      return `${op} ${format.price(plan.price)} benefits changed ${what}`
    case 'added':
      return `New: ${op} ${format.price(plan.price)} ${what}`
    case 'removed':
      return `Removed: ${op} ${format.price(plan.price)} ${what}`
  }
}

export type TimelineItem =
  | { kind: 'event'; event: ChangeEvent }
  | { kind: 'replaced'; removed: ChangeEvent; added: ChangeEvent }

export type TimelineDay = { day: string; items: TimelineItem[] }

const sameCircles = (a: ChangeEvent['circles'], b: ChangeEvent['circles']) =>
  JSON.stringify(a) === JSON.stringify(b)

/**
 * Newest day first. On each day, a removed plan is paired with an added one from the same operator,
 * in the same circles, with the same validity (the closest price wins): likely the same plan
 * relaunched with other benefits, but we can't be sure, so it says "possibly".
 */
export function timeline(events: ChangeEvent[]): TimelineDay[] {
  const byDay = Map.groupBy(events, (e) => istDay(e.detectedAt))
  return [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, dayEvents]) => {
      const added = dayEvents.filter((e) => e.type === 'added')
      const used = new Set<ChangeEvent>()
      const items: TimelineItem[] = []
      for (const e of dayEvents) {
        if (used.has(e)) continue
        if (e.type === 'removed' && e.before) {
          const was = e.before
          const match = added
            .filter(
              (a) =>
                !used.has(a) &&
                a.after &&
                a.operator === e.operator &&
                sameCircles(a.circles, e.circles) &&
                format.validity(a.after) === format.validity(was),
            )
            .sort(
              (x, y) =>
                Math.abs((x.after?.price ?? 0) - was.price) -
                Math.abs((y.after?.price ?? 0) - was.price),
            )[0]
          if (match) {
            used.add(match)
            items.push({ kind: 'replaced', removed: e, added: match })
            continue
          }
        }
        items.push({ kind: 'event', event: e })
      }
      return { day, items }
    })
}
