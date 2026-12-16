import { describe, expect, it } from 'vitest'
import { Plan } from '../../src/plans/plan.ts'
import { mergeCircles } from '../merge.ts'
import mhPopular from './__fixtures__/bsnl/mh-popular.json'
import { normalizeBsnlCircle, parseBsnlData } from './bsnl.ts'

// BSNL's real Popular tab for Maharashtra, saved 2026-12-11.
const rows = mhPopular.ROWSET.ROW
const maharashtra = normalizeBsnlCircle(rows, 'mh')
const find = (price: number) => maharashtra.find((p) => p.price === price)

describe('parseBsnlData', () => {
  it.each([
    ['Unlimited data (speed restricted to 40 kbps after 1.5 GB/day).', 330, [1.5, 495, false]],
    ['Unlimited Data with speed restricted to 40Kbps after 2 GB Data/day', 365, [2, 730, false]],
    ['Unlimited data with speed reduced to 40kbps after 32GB', 300, [null, 32, false]],
    ['Unlimited data with speed reduced to 40kbps after 50MB', 14, [null, 50 / 1024, false]],
    ['5GB/day', 28, [5, 140, false]],
    ['Unlimited', 28, [null, null, true]],
    ['', 30, [null, null, false]],
  ] as const)('%s', (text, days, [perDay, total, unlimited]) =>
    expect(parseBsnlData(text, days)).toEqual({
      dataPerDayGB: perDay,
      totalDataGB: total,
      unlimitedData: unlimited,
    }),
  )
})

describe('normalizeBsnlCircle', () => {
  it('gives valid plans, each once', () => {
    for (const p of maharashtra) expect(() => Plan.parse(p)).not.toThrow()
    expect(maharashtra).toHaveLength(rows.length)
  })

  it('reads a daily data plan', () =>
    expect(find(2399)).toMatchObject({
      validityDays: 365,
      validityText: '365 days',
      dataPerDayGB: 2,
      totalDataGB: 730,
      calls: 'Unlimited',
      sms: '100 SMS/day',
      kind: 'plan',
      categories: ['Unlimited'],
      rechargeUrl: 'https://www.bsnl.co.in/mobile/recharge',
    }))

  it('reads a validity given in words', () =>
    expect(find(229)).toMatchObject({ validityDays: 30, validityText: '1 Month' }))

  it('keeps a data-only pack as an add-on', () =>
    expect(find(198)).toMatchObject({ calls: null, sms: null, totalDataGB: 40, kind: 'addon' }))

  it('sells Maharashtra plans in Mumbai too, unless they say they are not for Mumbai', () => {
    expect(find(229)?.circles).toEqual(['mh', 'mum'])
    expect(find(1499)?.circles).toEqual(['mh']) // "Not Applicable for Mumbai."
  })

  it('reads a validity of 0 as none, as BSNL sends for its talktime packs', () => {
    const talktime = { ...rows[0], TAB_NAME: 'TRAI_MANDATED_PACKS', DENOMINATION: 10, VALIDITY: 0 }
    const [plan] = normalizeBsnlCircle([talktime], 'ap')
    expect(plan).toMatchObject({ validityDays: null, validityText: '' })
    expect(() => Plan.parse(plan)).not.toThrow()
  })

  it('leaves out first recharge coupons, which only a new SIM can buy', () => {
    const frc = {
      ...rows[0],
      DENOMINATION: 1,
      HEADER_TEXT: 'FRC ONLY',
      DESCRIPTION: 'This is FRC Plan only.Unlimited voice calls.',
    }
    const plans = normalizeBsnlCircle([...rows, frc], 'ap')
    expect(plans).toHaveLength(rows.length)
    expect(plans.find((p) => p.price === 1)).toBeUndefined()
  })

  it('keeps other circles to themselves', () =>
    expect(normalizeBsnlCircle(rows, 'ka')[0].circles).toEqual(['ka']))

  it('lists a plan shown in several tabs once', () => {
    const twice = [...rows, { ...rows[0], TAB_NAME: 'RECOMMENDED' }]
    const plans = normalizeBsnlCircle(twice, 'mh')
    expect(plans).toHaveLength(rows.length)
    expect(plans.find((p) => p.price === rows[0].DENOMINATION)?.categories).toEqual([
      'Voice',
      'Recommended',
    ])
  })
})

it('merges the same plan from two of BSNL circles into one of ours', () => {
  const plans = mergeCircles([
    normalizeBsnlCircle(rows, 'br'),
    normalizeBsnlCircle(rows, 'br'),
    normalizeBsnlCircle(rows, 'ka'),
  ])
  expect(plans).toHaveLength(rows.length)
  expect(plans[0].circles).toEqual(['br', 'ka'])
})
