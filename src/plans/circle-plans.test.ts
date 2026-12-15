import { describe, expect, it } from 'vitest'
import { plansFor, recentChanges, withFreshness } from './circle-plans.ts'
import type { ChangeEvent } from './history.ts'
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

describe('changes and removed plans', () => {
  const { circles: _, ...facts } = plan({ id: 'airtel:dl', operator: 'airtel', price: 299 })
  const at = (detectedAt: string) => ({ detectedAt, previousFetchAt: '2026-12-01T00:40:00.000Z' })
  const now = new Date('2026-12-20T00:00:00Z')
  const events: ChangeEvent[] = [
    {
      type: 'changed',
      operator: 'airtel',
      circles: ['dl'],
      ...at('2026-12-16T00:41:00.000Z'),
      before: { ...facts, price: 249 },
      after: facts,
    },
    {
      type: 'removed',
      operator: 'airtel',
      circles: ['dl', 'kl'],
      ...at('2026-12-16T00:41:00.000Z'),
      before: { ...facts, id: 'airtel:gone', price: 155 },
    },
    {
      type: 'added',
      operator: 'airtel',
      circles: ['ap'],
      ...at('2026-12-16T00:41:00.000Z'),
      after: { ...facts, id: 'airtel:ap' },
    },
  ]

  it('gives a circle its plans’ price changes and the plans it no longer sells', () => {
    const dl = plansFor(data, 'dl', events, now)
    expect(dl.changes).toEqual({
      'airtel:dl': { type: 'price', oldPrice: 249, ...at('2026-12-16T00:41:00.000Z') },
    })
    expect(dl.removed.map((p) => [p.id, p.price, p.removed.to])).toEqual([
      ['airtel:gone', 155, '2026-12-16T00:41:00.000Z'],
    ])
    expect(plansFor(data, 'ap', events, now).changes['airtel:ap']?.type).toBe('added')
    expect(plansFor(data, 'mum', events, now).removed).toEqual([])
  })

  it('leaves out a removed plan that is sold here again', () => {
    const back = events.map((e) =>
      e.type === 'removed' && e.before ? { ...e, before: { ...e.before, id: 'airtel:dl' } } : e,
    )
    expect(plansFor(data, 'dl', back, now).removed).toEqual([])
  })

  it('shows badges for 30 days from when a change was found', () => {
    const { changes } = plansFor(data, 'dl', events, now)
    expect(Object.keys(recentChanges(changes, new Date('2027-01-15T00:00:00Z')))).toEqual([
      'airtel:dl',
    ])
    expect(recentChanges(changes, new Date('2027-01-16T01:00:00Z'))).toEqual({})
  })
})
