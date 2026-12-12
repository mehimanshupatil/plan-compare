import { describe, expect, it } from 'vitest'
import { plansFor } from './circle-plans.ts'
import { plan } from './plan.fixture.ts'

const data = {
  operators: {
    jio: { checkedAt: '2026-12-11T00:00:00.000Z', plans: [plan({ id: 'jio:1', circles: 'all' })] },
    airtel: {
      checkedAt: '2026-12-12T00:00:00.000Z',
      plans: [
        plan({ id: 'airtel:dl', operator: 'airtel', circles: ['dl', 'mum'] }),
        plan({ id: 'airtel:ap', operator: 'airtel', circles: ['ap'] }),
      ],
    },
    bsnl: {
      checkedAt: '2026-12-12T00:00:00.000Z',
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
