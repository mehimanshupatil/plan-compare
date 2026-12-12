import { createCipheriv } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { plan } from '../../src/plans/plan.fixture.ts'
import { Plan } from '../../src/plans/plan.ts'
import ap from './__fixtures__/airtel/ap.json'
import dl from './__fixtures__/airtel/dl.json'
import jk from './__fixtures__/airtel/jk.json'
import { decryptAirtel, mergeCircles, normalizeAirtel, normalizeAirtelCircle } from './airtel.ts'

// Real decrypted responses for Delhi, Andhra Pradesh and J&K, saved 2026-12-12.
const delhi = normalizeAirtelCircle(dl, 'dl')
const find = (plans: Plan[], price: number, validityText?: string) =>
  plans.filter((p) => p.price === price && (!validityText || p.validityText === validityText))

describe('decryptAirtel', () => {
  it('reverses DES-ECB keyed by the first 8 bytes of googleCookie', () => {
    const key = Buffer.from('abcdefgh')
    const cipher = createCipheriv('des-ede-ecb', Buffer.concat([key, key]), null)
    const body = Buffer.concat([cipher.update('{"ok":true}'), cipher.final()]).toString('base64')
    expect(decryptAirtel(body, 'abcdefghXYZ')).toBe('{"ok":true}')
  })
})

describe('normalizeAirtelCircle', () => {
  it('gives valid plans, each once', () => {
    for (const p of delhi) expect(() => Plan.parse(p)).not.toThrow()
    expect(new Set(delhi.map((p) => p.id)).size).toBe(delhi.length)
    expect(delhi.length).toBeGreaterThan(40)
  })

  it('merges a plan listed under several categories', () => {
    const [p] = find(delhi, 3599)
    expect(p.categories).toEqual(['Truly Unlimited', 'Plan Vouchers'])
  })

  it('leaves out roaming and ISD packs', () => {
    const categories = new Set(delhi.flatMap((p) => p.categories))
    expect([...categories].some((c) => /roaming|other packs/i.test(c))).toBe(false)
    expect(find(delhi, 18)).toEqual([])
  })

  it('reads "Unlimited 5G + 2.5GB/day" as a daily quota with unlimited 5G', () => {
    const [p] = find(delhi, 1199)
    expect(p).toMatchObject({
      validityDays: 84,
      dataPerDayGB: 2.5,
      totalDataGB: 210,
      unlimitedData: false,
      unlimited5G: true,
      sms: '100 per day',
      kind: 'plan',
    })
    expect(p.benefits).toEqual(
      expect.arrayContaining(['Amazon Prime Lite', 'Adobe Express Premium']),
    )
    expect(p.benefits.join()).not.toMatch(/hellotunes|safe|unlimited 5g/i)
  })

  it('reads "Unlimited" data and total data packs', () => {
    expect(find(delhi, 399)[0]).toMatchObject({ unlimitedData: true, unlimited5G: true })
    expect(find(delhi, 355)[0]).toMatchObject({ totalDataGB: 25, dataPerDayGB: null })
  })

  it('names apps from the catalogue so the OTT filter finds them', () => {
    expect(find(delhi, 1798)[0].benefits).toContain('Netflix Basic')
  })

  it('marks data and talktime packs as add-ons', () => {
    expect(find(delhi, 49)[0]).toMatchObject({
      kind: 'addon',
      unlimitedData: true,
      validityDays: 1,
    })
    expect(find(delhi, 120)[0]).toMatchObject({ kind: 'addon', validityDays: null })
  })
})

describe('across circles', () => {
  const merged = normalizeAirtel({ dl, ap, jk })

  it('stores a plan sold in several circles once, with all of them', () => {
    const plans = find(merged, 1849)
    expect(plans).toHaveLength(1)
    expect(plans[0].circles).toEqual(['dl', 'ap', 'jk'])
  })

  it('treats different wording of the same benefits as the same plan', () => {
    // J&K says "Unlimited local & STD" where Delhi says "Unlimited local, STD & Roaming"
    expect(find(merged, 185)).toHaveLength(1)
  })

  it('keeps regional versions apart', () => {
    const p449 = find(merged, 449)
    expect(p449.length).toBeGreaterThan(1)
    const aha = p449.find((p) => p.benefits.some((b) => /aha/i.test(b)))
    expect(aha?.circles).toEqual(['ap'])
  })

  it('gives the same plan the same id on every fetch', () =>
    expect(normalizeAirtel({ dl }).map((p) => p.id)).toEqual(delhi.map((p) => p.id)))
})

describe('mergeCircles', () => {
  it('unions circles and categories', () => {
    const a = plan({ id: 'airtel:1', circles: ['dl'], categories: ['Data'] })
    const b = plan({ id: 'airtel:1', circles: ['mum'], categories: ['Popular'] })
    expect(mergeCircles([[a], [b]])).toEqual([
      { ...a, circles: ['dl', 'mum'], categories: ['Data', 'Popular'] },
    ])
  })
})
