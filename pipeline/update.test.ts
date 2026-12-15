import { describe, expect, it } from 'vitest'
import type { History } from '../src/plans/history.ts'
import { plan } from '../src/plans/plan.fixture.ts'
import type { OperatorSnapshot, Plan, Scope } from '../src/plans/plan.ts'
import type { ScopeFetch } from './source.ts'
import { fetchDue } from './update.ts'

const LAST_RUN = '2026-11-16T00:40:00.000Z'
const FIRST = new Date('2026-12-01T00:35:00Z') // a scheduled day: everything is due
const SECOND = new Date('2026-12-02T00:35:00Z') // a retry day

const airtel = (id: string, circle: 'dl' | 'kl' | 'mum') =>
  plan({ id: `airtel:${id}`, operator: 'airtel', circles: [circle] })

function scope(covers: Scope[], result: Plan[] | Error) {
  const calls: number[] = []
  const s: ScopeFetch = {
    covers: covers as ScopeFetch['covers'],
    fetch: async () => {
      calls.push(1)
      if (result instanceof Error) throw result
      return result
    },
  }
  return Object.assign(s, { calls })
}

async function run(
  snapshot: OperatorSnapshot | undefined,
  scopes: ScopeFetch[],
  now: Date,
  all = false,
) {
  let saved = snapshot
  let history: History = { events: [] }
  const outcomes = await fetchDue({ snapshot, history }, scopes, {
    now,
    all,
    pauseMs: 0,
    save: (s) => {
      saved = s.snapshot
      history = s.history
    },
  })
  return { outcomes, saved, history }
}

const before: OperatorSnapshot = {
  fetchedAt: { dl: LAST_RUN, kl: LAST_RUN },
  plans: [airtel('old-dl', 'dl'), airtel('old-kl', 'kl')],
}

describe('fetchDue', () => {
  it('fetches every circle on a scheduled day', async () => {
    const dl = scope(['dl'], [airtel('new-dl', 'dl')])
    const kl = scope(['kl'], [airtel('new-kl', 'kl')])
    const { outcomes, saved } = await run(before, [dl, kl], FIRST)
    expect(outcomes).toEqual([
      { scope: 'dl', plans: 1, changes: 0 },
      { scope: 'kl', plans: 1, changes: 0 },
    ])
    expect(saved?.plans.map((p) => p.id)).toEqual(['airtel:new-dl', 'airtel:new-kl'])
  })

  it('keeps a failed circle as it was and still updates the others', async () => {
    const dl = scope(['dl'], new Error('timeout'))
    const kl = scope(['kl'], [airtel('new-kl', 'kl')])
    const { outcomes, saved } = await run(before, [dl, kl], FIRST)
    expect(outcomes.map((o) => [o.scope, Boolean(o.error)])).toEqual([
      ['dl', true],
      ['kl', false],
    ])
    expect(saved?.plans.map((p) => p.id)).toEqual(['airtel:new-kl', 'airtel:old-dl'])
    expect(saved?.fetchedAt.dl).toBe(LAST_RUN)
  })

  it('treats no plans or an invalid plan as a failure', async () => {
    const empty = scope(['dl'], [])
    const invalid = scope(['kl'], [{ ...airtel('x', 'kl'), price: -1 }])
    const { outcomes, saved } = await run(before, [empty, invalid], FIRST)
    expect(outcomes.every((o) => o.error)).toBe(true)
    expect(saved).toBe(before)
  })

  it('retries only the circles that failed, on the next day', async () => {
    const afterFirst: OperatorSnapshot = {
      fetchedAt: { dl: LAST_RUN, kl: FIRST.toISOString() },
      plans: before.plans,
    }
    const dl = scope(['dl'], [airtel('new-dl', 'dl')])
    const kl = scope(['kl'], [airtel('new-kl', 'kl')])
    const { outcomes } = await run(afterFirst, [dl, kl], SECOND)
    expect(outcomes).toEqual([{ scope: 'dl', plans: 1, changes: 0 }])
    expect(kl.calls).toHaveLength(0)
  })

  it('does nothing when everything is fresh', async () => {
    const fresh = { fetchedAt: { dl: FIRST.toISOString() }, plans: [] }
    const dl = scope(['dl'], [airtel('new-dl', 'dl')])
    expect((await run(fresh, [dl], SECOND)).outcomes).toEqual([])
    expect(dl.calls).toHaveLength(0)
  })

  it('fetches everything when asked, fresh or not', async () => {
    const fresh = { fetchedAt: { dl: FIRST.toISOString() }, plans: [] }
    const dl = scope(['dl'], [airtel('new-dl', 'dl')])
    expect((await run(fresh, [dl], SECOND, true)).outcomes).toHaveLength(1)
  })

  it('logs one event per change across circles, and none for a first fetch', async () => {
    // A price change in both circles (same benefits), and a plan new to a never-fetched circle
    const hiked = (c: 'dl' | 'kl') =>
      plan({ id: 'airtel:349-x', price: 349, operator: 'airtel', circles: [c] })
    const was = (c: 'dl' | 'kl') =>
      plan({ id: 'airtel:299-x', price: 299, operator: 'airtel', circles: [c] })
    const start: OperatorSnapshot = {
      fetchedAt: { dl: LAST_RUN, kl: LAST_RUN },
      plans: [{ ...was('dl'), circles: ['dl', 'kl'] }],
    }
    const { history } = await run(
      start,
      [
        scope(['dl'], [hiked('dl')]),
        scope(['kl'], [hiked('kl')]),
        scope(['mum'], [airtel('first', 'mum')]),
      ],
      FIRST,
    )
    expect(history.events).toHaveLength(1)
    expect(history.events[0]).toMatchObject({
      type: 'changed',
      circles: ['dl', 'kl'],
      previousFetchAt: LAST_RUN,
      before: { price: 299 },
      after: { price: 349 },
    })
    expect(history.events[0]).not.toHaveProperty('before.circles')
  })

  it('fetches a circle covering two when either is due', async () => {
    const half = { fetchedAt: { mh: FIRST.toISOString() }, plans: [] }
    const mh = scope(
      ['mh', 'mum'],
      [plan({ id: 'bsnl:1', operator: 'bsnl', circles: ['mh', 'mum'] })],
    )
    const { saved } = await run(half, [mh], SECOND)
    expect(Object.keys(saved?.fetchedAt ?? {})).toEqual(['mh', 'mum'])
  })
})
