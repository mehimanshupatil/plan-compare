import { describe, expect, it } from 'vitest'
import type { ChangeEvent, PlanFacts } from './history.ts'
import { plan } from './plan.fixture.ts'
import { between, circlesText, eventTitle, istDay, timeline, windowText } from './timeline.ts'

const facts = (over: Partial<PlanFacts> = {}): PlanFacts => {
  const { circles: _, ...rest } = plan(over)
  return rest
}
const event = (over: Partial<ChangeEvent>): ChangeEvent => ({
  type: 'changed',
  operator: 'vi',
  circles: ['dl'],
  detectedAt: '2026-12-16T00:41:00.000Z',
  previousFetchAt: '2026-12-01T00:40:00.000Z',
  ...over,
})

describe('timeline', () => {
  it('groups by day in India, newest first', () => {
    const late = event({ detectedAt: '2026-12-15T19:00:00.000Z', after: facts(), before: facts() })
    const early = event({ detectedAt: '2026-12-01T00:41:00.000Z', after: facts(), before: facts() })
    // 19:00 UTC on the 15th is past midnight in India
    expect(istDay(late.detectedAt)).toBe('2026-12-16')
    expect(timeline([early, late]).map((d) => d.day)).toEqual(['2026-12-16', '2026-12-01'])
  })

  it('pairs a removed and an added plan as possibly replaced, closest price first', () => {
    const removed = event({ type: 'removed', before: facts({ id: 'vi:299', price: 299 }) })
    const far = event({ type: 'added', after: facts({ id: 'vi:599', price: 599 }) })
    const near = event({ type: 'added', after: facts({ id: 'vi:319', price: 319 }) })
    const [day] = timeline([removed, far, near])
    expect(day?.items).toEqual([
      { kind: 'replaced', removed, added: near },
      { kind: 'event', event: far },
    ])
  })

  it('does not pair across operators, circles or validity', () => {
    const removed = event({ type: 'removed', before: facts({ price: 299 }) })
    const others = [
      event({ type: 'added', operator: 'airtel', after: facts() }),
      event({ type: 'added', circles: ['kl'], after: facts() }),
      event({ type: 'added', after: facts({ validityDays: 84, validityText: '84 Days' }) }),
    ]
    const [day] = timeline([removed, ...others])
    expect(day?.items.every((i) => i.kind === 'event')).toBe(true)
  })
})

describe('wording', () => {
  it('never claims an exact date', () => {
    expect(between(event({}))).toBe('between 1 Dec 2026 and 16 Dec 2026')
  })

  it('names few circles, counts many', () => {
    expect(circlesText('all')).toBe('All circles')
    expect(circlesText(['dl', 'kl'])).toBe('Delhi NCR, Kerala')
    expect(circlesText(['dl', 'kl', 'mum', 'tn'])).toBe('4 circles')
  })

  it('titles a price change with the difference', () => {
    const e = event({
      operator: 'airtel',
      before: facts({ price: 299, dataPerDayGB: 1.5 }),
      after: facts({ price: 349, dataPerDayGB: 1.5 }),
    })
    expect(eventTitle(e)).toBe('Airtel ₹299 → ₹349, +17% (28 days · 1.5 GB/day)')
  })
})

describe('windowText', () => {
  it('names the day when both checks fall on it', () => {
    expect(windowText('2026-12-14T00:40:00.000Z', '2026-12-14T04:00:00.000Z')).toBe(
      'on 14 Dec 2026',
    )
  })
})
