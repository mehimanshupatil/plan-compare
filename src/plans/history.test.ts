import { describe, expect, it } from 'vitest'
import { benefitsKey, changedFacts, kindOf, priceChange } from './history.ts'
import { plan } from './plan.fixture.ts'

describe('changedFacts', () => {
  it('lists what a plan gives that changed, and ignores wording', () => {
    const before = plan({ calls: 'Unlimited Local & STD', sms: '100 SMS/Day', dataPerDayGB: 1.5 })
    const reworded = {
      ...before,
      calls: 'Unlimited calls',
      sms: '100/day',
      validityText: '28 days',
    }
    expect(changedFacts(before, reworded)).toEqual([])

    const after = { ...before, dataPerDayGB: 2, unlimited5G: true, benefits: ['Netflix Basic'] }
    expect(changedFacts(before, after).map((f) => f.key)).toEqual(['data', '5g', 'extras'])
  })

  it('catches a change of bonus data on a daily plan', () => {
    const before = plan({ dataPerDayGB: 2, totalDataGB: 56 })
    expect(changedFacts(before, { ...before, totalDataGB: 76 })).toMatchObject([
      { key: 'totalData', from: '56 GB', to: '76 GB' },
    ])
  })
})

describe('kinds and prices', () => {
  const base = {
    type: 'changed' as const,
    operator: 'jio' as const,
    circles: 'all' as const,
    detectedAt: '2026-12-16T00:41:00.000Z',
    previousFetchAt: '2026-12-01T00:40:00.000Z',
  }
  it('tells hikes, cuts and benefit changes apart', () => {
    const p = plan()
    expect(kindOf({ ...base, before: p, after: { ...p, price: 349 } })).toBe('hike')
    expect(kindOf({ ...base, before: p, after: { ...p, price: 249 } })).toBe('cut')
    expect(kindOf({ ...base, before: p, after: { ...p, unlimited5G: true } })).toBe('benefits')
    expect(kindOf({ ...base, type: 'added', after: p })).toBe('added')
  })

  it('shows a price change with its percentage', () => {
    expect(priceChange(299, 349)).toBe('₹299 → ₹349, +17%')
    expect(priceChange(399, 379)).toBe('₹399 → ₹379, −5%')
  })

  it('keys benefits without the price', () => {
    expect(benefitsKey(plan({ price: 299 }))).toBe(benefitsKey(plan({ price: 349 })))
    expect(benefitsKey(plan())).not.toBe(benefitsKey(plan({ dataPerDayGB: 2 })))
  })
})
