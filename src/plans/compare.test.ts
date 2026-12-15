import { describe, expect, it } from 'vitest'
import { COMPARE_ROWS, toggle, winners } from './compare.ts'
import { plan } from './plan.fixture.ts'

const row = (label: string) => {
  const r = COMPARE_ROWS.find((x) => x.label === label)
  if (!r) throw new Error(`no row ${label}`)
  return r
}

const a = plan({ id: 'a', price: 299, validityDays: 28, totalDataGB: 42, dataPerDayGB: 1.5 })
const b = plan({ id: 'b', price: 349, validityDays: 28, totalDataGB: 56, dataPerDayGB: 2 })
const c = plan({ id: 'c', price: 899, validityDays: 90, totalDataGB: 180, dataPerDayGB: 2 })

describe('winners', () => {
  it('picks the lowest price and cost per day', () => {
    expect(winners([a, b, c], row('Price').score)).toEqual(new Set(['a']))
    expect(winners([a, b, c], row('Cost per day').score)).toEqual(new Set(['c']))
    expect(winners([a, b, c], row('Validity').score)).toEqual(new Set(['c']))
  })

  it('picks the most data, with unlimited beating any amount', () => {
    expect(winners([a, b, c], row('Total data').score)).toEqual(new Set(['c']))
    const u = plan({ id: 'u', unlimitedData: true, totalDataGB: null })
    expect(winners([c, u], row('Total data').score)).toEqual(new Set(['u']))
  })

  it('keeps ties', () => {
    const e = plan({ id: 'e', price: 299 })
    expect(winners([a, e, b], row('Price').score)).toEqual(new Set(['a', 'e']))
  })

  it('highlights nothing when all are equal, or only one plan has the fact', () => {
    expect(winners([a, b], row('Calls').score)).toEqual(new Set())
    const addon = plan({ id: 'x', validityDays: null })
    expect(winners([a, addon], row('Cost per day').score)).toEqual(new Set())
    expect(winners([a, b], row('SMS').score)).toEqual(new Set())
  })

  it('prefers unlimited calls', () => {
    const limited = plan({ id: 'l', calls: '100 mins' })
    expect(winners([a, limited], row('Calls').score)).toEqual(new Set(['a']))
  })
})

describe('toggle', () => {
  it('adds, removes, and refuses a fourth', () => {
    expect(toggle([], 'a')).toEqual(['a'])
    expect(toggle(['a', 'b'], 'a')).toEqual(['b'])
    expect(toggle(['a', 'b', 'c'], 'd')).toBeNull()
    expect(toggle(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})
