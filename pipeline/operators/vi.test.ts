import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Plan } from '../../src/plans/plan.ts'
import { extractCategorizedData, normalizeVi, normalizeViCircle } from './vi.ts'

// Real Vi prepaid pages for Delhi and Kerala, saved 2026-12-12 (cut to the scripts with the data).
const page = (circle: string) =>
  readFileSync(new URL(`./__fixtures__/vi/${circle}.html`, import.meta.url), 'utf8')
const dlData = extractCategorizedData(page('dl'))
const klData = extractCategorizedData(page('kl'))
const delhi = normalizeViCircle(dlData, 'dl')
const find = (plans: Plan[], price: number) => plans.filter((p) => p.price === price)

describe('extractCategorizedData', () => {
  it('finds the plans by category in the page data', () => {
    expect(Object.keys(dlData)).toContain('Unlimited')
    expect(dlData.Unlimited.length).toBeGreaterThan(20)
  })

  it('fails clearly when the page no longer carries the plans', () =>
    expect(() => extractCategorizedData('<html><body>Maintenance</body></html>')).toThrow(
      /no "categorizedData"/,
    ))

  it('fails when every category is empty', () =>
    expect(() =>
      extractCategorizedData(
        `<script>self.__next_f.push([1,${JSON.stringify('"categorizedData":{"a":[],"b":[]}')}])</script>`,
      ),
    ).toThrow(/no plans/))

  it('fails clearly when the data is cut off', () =>
    expect(() =>
      extractCategorizedData(
        `<script>self.__next_f.push([1,${JSON.stringify('"categorizedData":{"a":[')}])</script>`,
      ),
    ).toThrow(/cut off/))
})

describe('normalizeViCircle', () => {
  it('gives valid plans, each once', () => {
    for (const p of delhi) expect(() => Plan.parse(p)).not.toThrow()
    expect(new Set(delhi.map((p) => p.id)).size).toBe(delhi.length)
    expect(delhi.filter((p) => p.kind === 'plan').length).toBeGreaterThan(40)
  })

  it('lists a plan shown in several categories once', () => {
    // ₹349 is written out once and referenced from popular, unlimited, 5G and others
    const references = Object.values(dlData)
      .flat()
      .filter((e) => typeof e === 'string')
    expect(references.length).toBeGreaterThan(50)
    expect(find(delhi, 349)).toHaveLength(1)
  })

  it('leaves out roaming, ISD, caller tunes and alerts', () => {
    expect(find(delhi, 695)).toEqual([]) // international roaming
    expect(find(delhi, 47)).toEqual([]) // caller tunes
    expect(find(delhi, 45)).toEqual([]) // missed call alerts
  })

  it('reads a daily data plan', () =>
    expect(find(delhi, 1749)[0]).toMatchObject({
      validityDays: 180,
      dataPerDayGB: 1.5,
      totalDataGB: 270,
      unlimitedData: false,
      unlimited5G: true,
      calls: 'Unlimited',
      sms: '100 SMS/Day',
      kind: 'plan',
      rechargeUrl: 'https://www.myvi.in/prepaid/online-mobile-recharge',
    }))

  it('reads unlimited data and months', () => {
    expect(find(delhi, 379)[0]).toMatchObject({
      validityDays: 30,
      validityText: '1 Month',
      unlimitedData: true,
      totalDataGB: null,
    })
  })

  it('treats night-only and weekend-only data as a benefit, not unlimited data', () => {
    expect(find(delhi, 51)[0]).toMatchObject({
      unlimitedData: false,
      kind: 'addon',
      benefits: ['Unlimited night data (12–6 am)'],
    })
    expect(find(delhi, 97)[0].benefits).toEqual(['Unlimited weekend data'])
  })

  it('names bundled apps so the app filters find them', () => {
    expect(find(delhi, 1599)[0].benefits).toContain('Netflix Basic')
    expect(find(delhi, 696)[0].benefits).toContain('Amazon Prime Lite')
    expect(find(delhi, 200)[0].benefits).toEqual([
      'Vi Movies & TV Super',
      'JioHotstar',
      'Sony LIV',
      'ZEE5',
    ])
  })

  it('keeps talktime packs as add-ons without validity', () =>
    expect(find(delhi, 100)[0]).toMatchObject({ validityDays: null, kind: 'addon', calls: null }))
})

describe('across circles', () => {
  const merged = normalizeVi([
    { circle: 'dl', categorized: dlData },
    { circle: 'kl', categorized: klData },
  ])

  it('stores a plan sold in both circles once, with both circles', () => {
    const p1749 = find(merged, 1749)
    expect(p1749).toHaveLength(1)
    expect(p1749[0].circles).toEqual(['dl', 'kl'])
  })

  it('keeps a price that gives different things in different circles apart', () => {
    // Delhi's ₹408 has unlimited data; Kerala's has 2 GB/day
    const p408 = find(merged, 408)
    expect(p408.map((p) => [p.circles, p.unlimitedData])).toEqual([
      [['dl'], true],
      [['kl'], false],
    ])
  })

  it('gives the same plan the same id on every fetch', () =>
    expect(normalizeViCircle(dlData, 'dl').map((p) => p.id)).toEqual(delhi.map((p) => p.id)))
})
