import { describe, expect, it } from 'vitest'
import {
  costPerDay,
  costPerGB,
  countFilters,
  DATA,
  type Filters,
  matches,
  NO_FILTERS,
  sortPlans,
  VALIDITY,
} from './filters.ts'
import { plan } from './plan.fixture.ts'

const only = (over: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...over })
const bucketOf = (buckets: readonly { key: string; test: (p: never) => boolean }[], p: never) =>
  buckets.filter((b) => b.test(p)).map((b) => b.key)

describe('cost', () => {
  it('per day divides price by validity', () =>
    expect(costPerDay(plan({ price: 299, validityDays: 28 }))).toBeCloseTo(10.68))
  it('per day is null for packs without validity', () =>
    expect(costPerDay(plan({ validityDays: null }))).toBeNull())
  it('per GB uses total data, and is null when unlimited', () => {
    expect(costPerGB(plan({ price: 299, totalDataGB: 42 }))).toBeCloseTo(7.12)
    expect(costPerGB(plan({ totalDataGB: 42, unlimitedData: true }))).toBeNull()
  })
})

describe('buckets', () => {
  it.each([
    [22, ['short']],
    [28, ['1m']],
    [30, ['1m']],
    [56, ['2m']],
    [84, ['3m']],
    [98, ['3m']],
    [200, ['long']],
    [365, ['1y']],
    [null, []],
  ])('validity %s days → %o', (validityDays, keys) =>
    expect(bucketOf(VALIDITY, plan({ validityDays }) as never)).toEqual(keys),
  )

  it.each([
    [{ dataPerDayGB: null }, ['low']],
    [{ dataPerDayGB: 0.5 }, ['low']],
    [{ dataPerDayGB: 1.5 }, ['1.5']],
    [{ dataPerDayGB: 2 }, ['2']],
    [{ dataPerDayGB: 3.5 }, ['3']],
    [{ unlimitedData: true }, ['3']],
  ])('data %o → %o', (over, keys) => expect(bucketOf(DATA, plan(over) as never)).toEqual(keys))
})

describe('matches', () => {
  it('shows plans, not add-ons, by default', () => {
    expect(matches(plan(), NO_FILTERS)).toBe(true)
    expect(matches(plan({ kind: 'addon' }), NO_FILTERS)).toBe(false)
    expect(matches(plan({ kind: 'addon' }), only({ kind: 'addon' }))).toBe(true)
  })

  it('treats options within a filter as alternatives', () => {
    const f = only({ operators: ['jio', 'airtel'], validity: ['1m', '3m'] })
    expect(matches(plan({ operator: 'airtel', validityDays: 84 }), f)).toBe(true)
    expect(matches(plan({ operator: 'vi', validityDays: 84 }), f)).toBe(false)
    expect(matches(plan({ validityDays: 56 }), f)).toBe(false)
  })

  it('keeps the price range inclusive', () => {
    const f = only({ minPrice: 200, maxPrice: 299 })
    expect(matches(plan({ price: 299 }), f)).toBe(true)
    expect(matches(plan({ price: 300 }), f)).toBe(false)
    expect(matches(plan({ price: 199 }), f)).toBe(false)
  })

  it('matches streaming apps by name, whatever the operator calls them', () => {
    const f = only({ apps: ['netflix', 'prime'] })
    expect(matches(plan({ benefits: ['Netflix(Basic)', 'JioTV'] }), f)).toBe(true)
    expect(matches(plan({ benefits: ['Amazon Prime Lite'] }), f)).toBe(true)
    expect(matches(plan({ benefits: ['JioTV', 'JioAICloud'] }), f)).toBe(false)
  })

  it('needs unlimited calls and 5G when asked', () => {
    expect(matches(plan({ calls: '100 mins' }), only({ unlimitedCalls: true }))).toBe(false)
    expect(matches(plan({ calls: 'Unlimited' }), only({ unlimitedCalls: true }))).toBe(true)
    expect(matches(plan(), only({ unlimited5G: true }))).toBe(false)
  })
})

describe('sortPlans', () => {
  const a = plan({ id: 'a', price: 299, validityDays: 28, totalDataGB: 42 }) // 10.7/day, 7.1/GB
  const b = plan({ id: 'b', price: 349, validityDays: 30, totalDataGB: 60 }) // 11.6/day, 5.8/GB
  const c = plan({ id: 'c', price: 899, validityDays: 90, unlimitedData: true }) // 10.0/day
  const ids = (key: Parameters<typeof sortPlans>[1]) => sortPlans([a, b, c], key).map((p) => p.id)

  it.each([
    ['perDay', ['c', 'a', 'b']],
    ['price', ['a', 'b', 'c']],
    ['perGB', ['b', 'a', 'c']],
    ['validity', ['c', 'b', 'a']],
  ] as const)('by %s', (key, order) => expect(ids(key)).toEqual(order))

  it('puts packs without validity last', () =>
    expect(sortPlans([plan({ id: 'x', validityDays: null }), a], 'perDay')[0].id).toBe('a'))
})

it('counts set filters, not the plans/add-ons switch', () => {
  expect(countFilters(NO_FILTERS)).toBe(0)
  expect(countFilters(only({ kind: 'addon' }))).toBe(0)
  expect(countFilters(only({ operators: ['jio', 'vi'], maxPrice: 500, unlimited5G: true }))).toBe(3)
})
