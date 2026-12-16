import { describe, expect, it } from 'vitest'
import { gigabytes, parseValidityDays } from './parse.ts'

describe('gigabytes', () => {
  it.each([
    ['1.5 GB', 1.5],
    ['2GB/day', 2],
    ['512MB', 0.5],
    ['Unlimited', null],
    ['', null],
  ])('%s → %s', (text, gb) => expect(gigabytes(text)).toBe(gb))
})

describe('parseValidityDays', () => {
  it.each([
    ['28 Days', 28],
    ['84 days', 84],
    ['Calendar Month', 30],
    ['3 Years', 1095],
    ['0 days', null],
    ['1 Hour', null],
    ['Active Plan', null],
    ['', null],
  ])('%s → %s', (text, days) => expect(parseValidityDays(text)).toBe(days))
})
