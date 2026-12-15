import { describe, expect, it } from 'vitest'
import { plansFor, withFreshness } from './circle-plans.ts'
import { plan } from './plan.fixture.ts'

const data = {
  operators: {
    jio: {
      fetchedAt: { all: '2026-12-11T00:00:00.000Z' },
      plans: [plan({ id: 'jio:1', circles: 'all' })],
    },
    airtel: {
      fetchedAt: {
        dl: '2026-12-12T00:00:00.000Z',
        mum: '2026-11-02T00:00:00.000Z',
        ap: '2026-12-12T00:00:00.000Z',
      },
      plans: [
        plan({ id: 'airtel:dl', operator: 'airtel', circles: ['dl', 'mum'] }),
        plan({ id: 'airtel:ap', operator: 'airtel', circles: ['ap'] }),
      ],
    },
    bsnl: {
      fetchedAt: { mh: '2026-12-12T00:00:00.000Z', mum: '2026-11-20T00:00:00.000Z' },
      plans: [plan({ id: 'bsnl:1', operator: 'bsnl', circles: ['mh', 'mum'] })],
    },
  },
}
const ids = (circle: Parameters<typeof plansFor>[1]) =>
  plansFor(data, circle).plans.map((p) => p.id)

describe('plansFor', () => {
  it('gives a circle the national plans and its own', () =>
    expect(ids('mum')).toEqual(['jio:1', 'airtel:dl', 'bsnl:1']))

  it("notes that Mumbai's BSNL plans are Maharashtra's", () => {
    expect(plansFor(data, 'mum').notes).toEqual({ bsnl: 'Maharashtra circle' })
    expect(plansFor(data, 'mh').notes).toEqual({})
  })

  it('gives only national plans before a circle is picked', () =>
    expect(ids(null)).toEqual(['jio:1']))

  it('lists checked times only for operators it shows', () => {
    expect(Object.keys(plansFor(data, null).checkedAt)).toEqual(['jio'])
    expect(Object.keys(plansFor(data, 'ap').checkedAt)).toEqual(['jio', 'airtel'])
  })
})

it("uses each operator's fetch time for the circle", () =>
  expect(plansFor(data, 'mum').checkedAt).toEqual({
    jio: '2026-12-11T00:00:00.000Z',
    airtel: '2026-11-02T00:00:00.000Z',
    bsnl: '2026-11-20T00:00:00.000Z',
  }))

describe('withFreshness', () => {
  // On 5 Dec: Airtel's Mumbai missed 16 Nov's fetch (unavailable), BSNL's missed 1 Dec's (stale)
  const shown = withFreshness(plansFor(data, 'mum'), new Date('2026-12-05T12:00:00Z'))

  it('flags operators that missed a fetch', () =>
    expect(shown.notices).toEqual([
      { operator: 'airtel', state: 'unavailable', checkedAt: '2026-11-02T00:00:00.000Z' },
      { operator: 'bsnl', state: 'stale', checkedAt: '2026-11-20T00:00:00.000Z' },
    ]))

  it("takes out an unavailable operator's plans and keeps a stale one's", () => {
    expect(shown.plans.map((p) => p.id)).toEqual(['jio:1', 'bsnl:1'])
    expect(Object.keys(shown.checkedAt)).toEqual(['jio', 'bsnl'])
  })

  it('changes nothing when all is fresh', () => {
    const fresh = withFreshness(plansFor(data, 'ap'), new Date('2026-12-13T00:00:00Z'))
    expect(fresh.notices).toEqual([])
    expect(fresh.plans).toHaveLength(2)
  })
})
