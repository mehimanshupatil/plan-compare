import { describe, expect, it } from 'vitest'
import { plan } from '../src/plans/plan.fixture.ts'
import type { OperatorSnapshot } from '../src/plans/plan.ts'
import { replaceScope } from './snapshot.ts'

const OLD = '2026-11-16T00:40:00.000Z'
const NOW = '2026-12-01T00:40:00.000Z'
const before: OperatorSnapshot = {
  fetchedAt: { dl: OLD, kl: OLD },
  plans: [
    plan({ id: 'airtel:a', operator: 'airtel', circles: ['dl', 'kl'], price: 299 }),
    plan({ id: 'airtel:b', operator: 'airtel', circles: ['dl'], price: 199 }),
  ],
}

describe('replaceScope', () => {
  it("replaces one circle's plans and keeps the others'", () => {
    const after = replaceScope(
      before,
      ['dl'],
      [plan({ id: 'airtel:c', operator: 'airtel', circles: ['dl'] })],
      NOW,
    )
    expect(after.plans.map((p) => [p.id, p.circles])).toEqual([
      ['airtel:a', ['kl']],
      ['airtel:c', ['dl']],
    ])
    expect(after.fetchedAt).toEqual({ dl: NOW, kl: OLD })
  })

  it('takes the fresh copy of a plan still sold elsewhere', () => {
    const fresh = plan({
      id: 'airtel:a',
      operator: 'airtel',
      circles: ['dl'],
      price: 299,
      benefits: ['New'],
    })
    const after = replaceScope(before, ['dl'], [fresh], NOW)
    expect(after.plans).toEqual([{ ...fresh, circles: ['dl', 'kl'] }])
  })

  it('replaces a national list whole', () => {
    const jio = { fetchedAt: { all: OLD }, plans: [plan({ id: 'jio:1', circles: 'all' })] }
    const after = replaceScope(jio, ['all'], [plan({ id: 'jio:2', circles: 'all' })], NOW)
    expect(after).toEqual({
      fetchedAt: { all: NOW },
      plans: [plan({ id: 'jio:2', circles: 'all' })],
    })
  })

  it('starts an operator with no data yet', () =>
    expect(replaceScope(undefined, ['mh', 'mum'], [], NOW).fetchedAt).toEqual({
      mh: NOW,
      mum: NOW,
    }))

  it('gives the same bytes for the same plans, whatever order circles were fetched in', () => {
    const a = plan({ id: 'vi:1', operator: 'vi', circles: ['kl'] })
    const one = replaceScope(
      replaceScope(undefined, ['kl'], [a], NOW),
      ['dl'],
      [{ ...a, circles: ['dl'] }],
      NOW,
    )
    const two = replaceScope(
      replaceScope(undefined, ['dl'], [{ ...a, circles: ['dl'] }], NOW),
      ['kl'],
      [a],
      NOW,
    )
    expect(JSON.stringify(one)).toBe(JSON.stringify(two))
  })
})
