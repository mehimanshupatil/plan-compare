import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ChangeEvent } from '../src/plans/history.ts'
import { plan } from '../src/plans/plan.fixture.ts'
import type { OperatorSnapshot, Plan } from '../src/plans/plan.ts'
import { appendEvents, diffPlans, scopeEvents } from './history.ts'
import dl from './operators/__fixtures__/airtel/dl.json'
import { normalizeAirtelCircle } from './operators/airtel.ts'
import { normalizeJio } from './operators/jio.ts'

// Real responses (Airtel Delhi, saved 2026-12-12; Jio, 2026-12-11), each edited the way an
// operator changes a plan, so matching is tested on what operators actually send.
type Pack = { mrp: number; [key: string]: unknown }
const isPack = (x: unknown): x is Pack =>
  typeof x === 'object' && x !== null && typeof (x as { mrp?: unknown }).mrp === 'number'

/** A copy of the response with `edit` applied to every pack (a pack can sit in several lists). */
function editAirtel(edit: (pack: Pack) => void) {
  const copy = structuredClone(dl)
  const walk = (x: unknown) => {
    if (isPack(x)) edit(x)
    if (x && typeof x === 'object') for (const v of Object.values(x)) walk(v)
  }
  walk(copy)
  return normalizeAirtelCircle(copy, 'dl')
}

const airtelBefore = normalizeAirtelCircle(dl, 'dl')
const summary = (diffs: ReturnType<typeof diffPlans>) =>
  diffs.map((d) => [d.type, d.before?.price, d.after?.price])

describe('diffPlans on real Airtel data (no plan ids)', () => {
  it('nothing changed: no diffs', () => {
    expect(diffPlans(airtelBefore, normalizeAirtelCircle(dl, 'dl'))).toEqual([])
  })

  it('logs a price-only change as a change, though the id changes with the price', () => {
    const after = editAirtel((p) => {
      if (p.mrp === 399) {
        p.mrp = 449
        p.amount = '449'
      }
    })
    const diffs = diffPlans(airtelBefore, after)
    expect(summary(diffs)).toEqual([['changed', 399, 449]])
    expect(diffs[0]?.before?.id).not.toBe(diffs[0]?.after?.id)
  })

  it('ignores rewording', () => {
    const after = editAirtel((p) => {
      const details = p.packDetails as { key: string; value: string }[] | undefined
      for (const d of details ?? []) {
        if (d.key === 'SMS' && d.value === '100/day') d.value = '100 SMS/Day'
        if (d.key === 'Calls' && d.value === 'Unlimited Local, STD & Roaming')
          d.value = 'Unlimited Local & STD calls'
      }
    })
    expect(diffPlans(airtelBefore, after)).toEqual([])
  })

  it('logs a plan taken off as removed', () => {
    const after = airtelBefore.filter((p) => p.price !== 399)
    expect(summary(diffPlans(airtelBefore, after))).toEqual([['removed', 399, undefined]])
  })
})

describe('diffPlans on real Jio data (plan ids)', () => {
  const raw = JSON.parse(
    readFileSync(new URL('./operators/__fixtures__/jio.json', import.meta.url), 'utf8'),
  )
  const before = normalizeJio(raw)
  const target = before.find((p) => p.price === 349 && p.dataPerDayGB === 2)
  if (!target) throw new Error('no ₹349 2 GB/day plan in the fixture')

  it('matches by id through a price and data change', () => {
    const after = before.map((p) =>
      p.id === target.id ? { ...p, price: 399, dataPerDayGB: 2.5, totalDataGB: 70 } : p,
    )
    const diffs = diffPlans(before, after)
    expect(summary(diffs)).toEqual([['changed', 349, 399]])
    expect(diffs[0]?.after?.id).toBe(target.id)
  })

  it('ignores a change of wording or category', () => {
    const after = before.map((p) =>
      p.id === target.id
        ? { ...p, validityText: `${p.validityText} `, categories: ['Popular'] as [string] }
        : p,
    )
    expect(diffPlans(before, after)).toEqual([])
  })
})

describe('diffPlans matching', () => {
  const a = plan({ id: 'vi:299-a', operator: 'vi', price: 299, dataPerDayGB: 1.5 })

  it('leaves two candidates with the same benefits as removed + added', () => {
    const twin = { ...a, id: 'vi:319-b', price: 319 }
    const fresh = [{ ...a, id: 'vi:349-c', price: 349 }]
    expect(summary(diffPlans([a, twin], fresh)).sort()).toEqual([
      ['added', undefined, 349],
      ['removed', 299, undefined],
      ['removed', 319, undefined],
    ])
  })

  it('logs different benefits at another price as removed + added', () => {
    const fresh = [{ ...a, id: 'vi:349-c', price: 349, dataPerDayGB: 2 }]
    expect(summary(diffPlans([a], fresh))).toEqual([
      ['removed', 299, undefined],
      ['added', undefined, 349],
    ])
  })
})

describe('scopeEvents', () => {
  const was = plan({ id: 'airtel:299-x', operator: 'airtel', circles: ['dl', 'kl'], price: 299 })
  const now = { ...was, id: 'airtel:349-x', price: 349, circles: ['dl'] } satisfies Plan
  const snapshot: OperatorSnapshot = { fetchedAt: { dl: '2026-12-01T00:40:00.000Z' }, plans: [was] }

  it('records the circle, dates and both versions', () => {
    const [e] = scopeEvents(snapshot, ['dl'], [now], '2026-12-16T00:41:00.000Z')
    expect(e).toMatchObject({
      type: 'changed',
      operator: 'airtel',
      circles: ['dl'],
      previousFetchAt: '2026-12-01T00:40:00.000Z',
      detectedAt: '2026-12-16T00:41:00.000Z',
      before: { price: 299 },
      after: { price: 349 },
    })
  })

  it('records nothing for a circle fetched for the first time', () => {
    expect(scopeEvents(undefined, ['dl'], [now], '2026-12-16T00:41:00.000Z')).toEqual([])
    expect(scopeEvents(snapshot, ['kl'], [now], '2026-12-16T00:41:00.000Z')).toEqual([])
  })
})

describe('appendEvents', () => {
  const event = (over: Partial<ChangeEvent>): ChangeEvent => ({
    type: 'removed',
    operator: 'vi',
    circles: ['dl'],
    detectedAt: '2026-12-16T00:41:00.000Z',
    previousFetchAt: '2026-12-01T00:40:00.000Z',
    before: plan({ id: 'vi:1' }),
    ...over,
  })

  it('folds the same change in other circles of the run into one event', () => {
    const run = '2026-12-16T00:30:00.000Z'
    const first = appendEvents({ events: [] }, [event({})], run)
    const second = appendEvents(
      first,
      [
        event({
          circles: ['mum'],
          detectedAt: '2026-12-16T00:45:00.000Z',
          previousFetchAt: '2026-11-30T00:00:00.000Z',
        }),
      ],
      run,
    )
    expect(second.events).toEqual([
      event({
        circles: ['dl', 'mum'],
        detectedAt: '2026-12-16T00:45:00.000Z',
        previousFetchAt: '2026-11-30T00:00:00.000Z',
      }),
    ])
  })

  it('never touches an earlier run', () => {
    const earlier = { events: [event({ detectedAt: '2026-12-01T00:41:00.000Z' })] }
    const next = appendEvents(earlier, [event({ circles: ['kl'] })], '2026-12-16T00:30:00.000Z')
    expect(next.events).toHaveLength(2)
    expect(next.events[0]).toBe(earlier.events[0])
  })
})
