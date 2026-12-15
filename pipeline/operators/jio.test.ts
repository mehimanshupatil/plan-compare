import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Plan } from '../../src/plans/plan.ts'
import { parseValidityDays } from '../parse.ts'
import { normalizeJio } from './jio.ts'

// Real response saved 2026-12-11 from jio.com
const raw = JSON.parse(readFileSync(new URL('./__fixtures__/jio.json', import.meta.url), 'utf8'))
const plans = normalizeJio(raw)
const byId = (voucherId: string) => plans.find((p) => p.id === `jio:${voucherId}`)
const byPrice = (price: number) => plans.filter((p) => p.price === price)

describe('normalizeJio', () => {
  it('turns every plan into a valid Plan', () => {
    for (const plan of plans) expect(() => Plan.parse(plan)).not.toThrow()
  })

  it('lists each plan once, with every category it appears under', () => {
    expect(new Set(plans.map((p) => p.id)).size).toBe(plans.length)
    const p349 = byPrice(349).find((p) => p.dataPerDayGB === 2)
    expect(p349?.categories).toEqual(['Popular Plans', 'Unlimited Plans'])
  })

  it('leaves out roaming, in-flight, ISD, JioLink, feature-phone and JioSaavn packs', () => {
    const excluded = /roaming|in-flight|wi-fi|^isd$|jiolink|feature phone|jiosaavn/i
    expect(plans.flatMap((p) => p.categories).filter((c) => excluded.test(c))).toEqual([])
  })

  it('reads a daily-data plan', () => {
    expect(byPrice(299)[0]).toMatchObject({
      validityDays: 28,
      dataPerDayGB: 1.5,
      totalDataGB: 42,
      calls: 'Unlimited',
      sms: '100 SMS/Day',
      kind: 'plan',
      circles: 'all',
    })
  })

  it('adds a one-off bonus to the daily quota ("2 GB/Day + 20 GB")', () => {
    const p = plans.find((p) => p.price === 749)
    expect(p).toMatchObject({ validityDays: 72, dataPerDayGB: 2, totalDataGB: 164 })
  })

  it('reads a calendar-month plan as 30 days, keeping Jio’s wording', () => {
    expect(byPrice(319)[0]).toMatchObject({ validityDays: 30, validityText: 'Calendar Month' })
  })

  it('reads unlimited 4G and 5G data', () => {
    expect(byPrice(399)[0]).toMatchObject({
      unlimitedData: true,
      unlimited5G: true,
      dataPerDayGB: null,
      totalDataGB: null,
    })
  })

  it('reads a voice-only plan with its bundled apps', () => {
    expect(byId('1019968')).toMatchObject({
      price: 448,
      validityDays: 84,
      dataPerDayGB: null,
      totalDataGB: null,
      calls: 'Unlimited',
      sms: '1000',
      benefits: ['JioTV', 'JioAICloud'],
    })
  })

  it('marks packs without calls as add-ons', () => {
    const dataPack = byPrice(19)[0]
    expect(dataPack).toMatchObject({ kind: 'addon', calls: null, totalDataGB: 1, validityDays: 1 })
    expect(byPrice(51)[0]).toMatchObject({ kind: 'addon', validityDays: null, unlimited5G: true })
  })

  it('rejects a response that is not Jio’s plan list', () => {
    expect(() => normalizeJio({ error: 'blocked' })).toThrow()
  })
})

describe('parseValidityDays', () => {
  it.each([
    ['28 Days', 28],
    ['84 days', 84],
    ['Calendar Month', 30],
    ['3 Years', 1095],
    ['1 Hour', null],
    ['Active Plan', null],
    ['', null],
  ])('%s → %s', (text, days) => expect(parseValidityDays(text)).toBe(days))
})
