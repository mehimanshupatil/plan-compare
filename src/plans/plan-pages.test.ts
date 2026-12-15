import { describe, expect, it } from 'vitest'
import type { ChangeEvent, PlanFacts } from './history.ts'
import { plan } from './plan.fixture.ts'
import type { Plan } from './plan.ts'
import { planRecords, planSlug } from './plan-pages.ts'

const START = '2026-12-01T00:40:00.000Z'
const airtel = (over: Partial<Plan>) =>
  plan({ operator: 'airtel', circles: ['dl'], dataPerDayGB: 1.5, totalDataGB: 42, ...over })
const facts = ({ circles: _, ...rest }: Plan): PlanFacts => rest
const event = (over: Partial<ChangeEvent>): ChangeEvent => ({
  type: 'changed',
  operator: 'airtel',
  circles: ['dl'],
  detectedAt: '2026-12-16T00:41:00.000Z',
  previousFetchAt: START,
  ...over,
})

describe('planSlug', () => {
  it('reads as price, data and validity, with a stable fingerprint', () => {
    const p = airtel({ id: 'airtel:349-abc', price: 349 })
    expect(planSlug(p)).toMatch(/^349-1\.5gb-day-28d-[0-9a-z]{6}$/)
    expect(planSlug(p)).toBe(planSlug({ ...p }))
    expect(planSlug(p)).not.toBe(planSlug({ ...p, id: 'airtel:349-abd' }))
    expect(planSlug(airtel({ unlimitedData: true }))).toContain('-unlimited-data-')
    expect(planSlug(airtel({ dataPerDayGB: null, totalDataGB: 0.5, validityDays: null }))).toMatch(
      /^299-512mb-no-validity-/,
    )
  })
})

describe('planRecords', () => {
  it('gives a plan with no history one price since history starts', () => {
    const [r] = planRecords('airtel', [airtel({ id: 'airtel:299-a' })], [], START)
    expect(r).toMatchObject({
      removed: null,
      circles: ['dl'],
      prices: [{ price: 299, since: { at: START } }],
    })
  })

  it('follows a price change to the new id, and redirects the old URL', () => {
    const was = airtel({ id: 'airtel:299-a', price: 299 })
    const now = airtel({ id: 'airtel:349-b', price: 349 })
    const records = planRecords(
      'airtel',
      [now],
      [event({ before: facts(was), after: facts(now) })],
      START,
    )
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({
      slug: planSlug(now),
      aliases: [planSlug(was)],
      prices: [
        { price: 299, since: { at: START } },
        { price: 349, since: { from: START, to: '2026-12-16T00:41:00.000Z' } },
      ],
    })
  })

  it('keeps a removed plan, with when it went and where it was sold', () => {
    const gone = airtel({ id: 'airtel:199-a', price: 199 })
    const [r] = planRecords(
      'airtel',
      [],
      [event({ type: 'removed', circles: ['dl', 'kl'], before: facts(gone) })],
      START,
    )
    expect(r).toMatchObject({
      removed: { from: START, to: '2026-12-16T00:41:00.000Z' },
      circles: ['dl', 'kl'],
      plan: { price: 199 },
    })
  })

  it('is current again when re-added, and current if still sold in other circles', () => {
    const p = airtel({ id: 'airtel:199-a', price: 199, circles: ['kl'] })
    const [r] = planRecords(
      'airtel',
      [p],
      [event({ type: 'removed', circles: ['dl'], before: facts(p) })],
      START,
    )
    expect(r).toMatchObject({ removed: null, circles: ['kl'] })
  })

  it('dates a plan added later from its window', () => {
    const p = airtel({ id: 'airtel:399-n', price: 399 })
    const [r] = planRecords('airtel', [p], [event({ type: 'added', after: facts(p) })], START)
    expect(r?.prices).toEqual([
      { price: 399, since: { from: START, to: '2026-12-16T00:41:00.000Z' } },
    ])
  })

  it('ignores other operators', () => {
    const p = plan({ id: 'jio:1' })
    expect(
      planRecords(
        'airtel',
        [],
        [event({ operator: 'jio', type: 'removed', before: facts(p) })],
        START,
      ),
    ).toEqual([])
  })
})
