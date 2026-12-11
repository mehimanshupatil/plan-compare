import { describe, expect, it } from 'vitest'
import { calls, data, extras, NONE, price, sms, validity } from './format.ts'
import type { Plan } from './plan.ts'

const plan = (over: Partial<Plan>): Plan => ({
  id: 'jio:1',
  operator: 'jio',
  circles: 'all',
  price: 299,
  validityDays: 28,
  validityText: '28 Days',
  dataPerDayGB: null,
  totalDataGB: null,
  unlimitedData: false,
  unlimited5G: false,
  calls: 'Unlimited',
  sms: null,
  benefits: [],
  categories: ['Popular Plans'],
  kind: 'plan',
  rechargeUrl: 'https://www.jio.com/',
  ...over,
})

describe('plan formatting', () => {
  it('formats price in Indian grouping', () => expect(price(10000)).toBe('₹10,000'))

  it.each([
    [{ validityDays: 28, validityText: '28 Days' }, '28 days'],
    [{ validityDays: 30, validityText: 'Calendar Month' }, 'Calendar month'],
    [{ validityDays: null, validityText: '1 Hour', kind: 'addon' as const }, '1 Hour'],
    [{ validityDays: null, validityText: '', kind: 'addon' as const }, 'Active plan'],
  ])('validity %o → %s', (over, out) => expect(validity(plan(over))).toBe(out))

  it.each([
    [{ dataPerDayGB: 1.5, totalDataGB: 42 }, '1.5 GB/day'],
    [{ totalDataGB: 25 }, '25 GB total'],
    [{ totalDataGB: 10 / 1024 }, '10 MB total'],
    [{ unlimitedData: true }, 'Unlimited'],
    [{}, NONE],
  ])('data %o → %s', (over, out) => expect(data(plan(over))).toBe(out))

  it.each([
    ['Unlimited', 'Unlimited'],
    ['Unlimited local, STD & Roaming', 'Unlimited'],
    ['100 mins', '100 mins'],
    [null, NONE],
  ])('calls %s → %s', (text, out) => expect(calls(plan({ calls: text }))).toBe(out))

  it.each([
    ['100 SMS/Day', '100/day'],
    ['100 SMS/day', '100/day'],
    ['1000', '1,000 total'],
    ['50 SMS', '50 total'],
    [null, NONE],
  ])('sms %s → %s', (text, out) => expect(sms(plan({ sms: text }))).toBe(out))

  it('tags unlimited 5G only when data is not already unlimited', () => {
    expect(extras(plan({ unlimited5G: true, benefits: ['JioTV'] }))).toEqual([
      'Unlimited 5G',
      'JioTV',
    ])
    expect(extras(plan({ unlimited5G: true, unlimitedData: true }))).toEqual([])
  })
})
