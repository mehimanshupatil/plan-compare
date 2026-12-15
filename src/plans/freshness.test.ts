import { describe, expect, it } from 'vitest'
import { freshness, isDue, lastScheduled } from './freshness.ts'

const utc = (s: string) => new Date(`${s}Z`)

describe('lastScheduled', () => {
  it.each([
    ['2026-12-12T10:00:00', '2026-12-01T00:30:00'],
    ['2026-12-16T00:30:00', '2026-12-16T00:30:00'],
    ['2026-12-16T00:29:00', '2026-12-01T00:30:00'],
    ['2027-01-01T00:10:00', '2026-12-16T00:30:00'],
    ['2027-01-20T00:00:00', '2027-01-16T00:30:00'],
  ])('at %s is %s', (now, expected) =>
    expect(lastScheduled(utc(now)).toISOString()).toBe(utc(expected).toISOString()),
  )
})

describe('isDue', () => {
  const now = utc('2026-12-12T00:30:00')
  it('is due when never fetched', () => expect(isDue(undefined, now)).toBe(true))
  it('is due when fetched before the last scheduled fetch', () =>
    expect(isDue('2026-11-30T09:00:00.000Z', now)).toBe(true))
  it('is not due when fetched since', () =>
    expect(isDue('2026-12-01T00:41:00.000Z', now)).toBe(false))
  it('is due on the next scheduled day', () =>
    expect(isDue('2026-12-01T00:41:00.000Z', utc('2026-12-16T00:31:00'))).toBe(true))
})

describe('freshness', () => {
  const fetched = '2026-12-01T00:41:00.000Z' // next scheduled fetch: 16 Dec 00:30
  it.each([
    ['2026-12-12T00:00:00', 'fresh'],
    ['2026-12-16T05:00:00', 'fresh'], // the run and the Mac's job get a few hours
    ['2026-12-16T07:00:00', 'stale'],
    ['2026-12-23T00:00:00', 'stale'],
    ['2026-12-23T01:00:00', 'unavailable'],
  ] as const)('on %s is %s', (now, expected) => expect(freshness(fetched, utc(now))).toBe(expected))

  it('counts from the first fetch missed, across a year end', () => {
    expect(freshness('2026-12-20T00:00:00.000Z', utc('2027-01-07T00:00:00'))).toBe('stale')
    expect(freshness('2026-12-20T00:00:00.000Z', utc('2027-01-08T01:00:00'))).toBe('unavailable')
  })
})
