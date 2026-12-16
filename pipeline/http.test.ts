import { afterEach, describe, expect, it, vi } from 'vitest'
import { get, retryAfterMs } from './http.ts'

describe('retryAfterMs', () => {
  const now = Date.parse('2026-12-16T10:00:00Z')
  it.each([
    [null, 30_000],
    ['5', 5_000],
    ['600', 120_000],
    ['Wed, 16 Dec 2026 10:00:20 GMT', 20_000],
    ['Wed, 16 Dec 2026 09:00:00 GMT', 0],
    ['soon', 30_000],
  ])('%s → %s ms', (header, ms) => expect(retryAfterMs(header, now)).toBe(ms))
})

describe('get', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('waits out a 429 and tries again', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('slow down', { status: 429, headers: { 'Retry-After': '0' } }),
      )
      .mockResolvedValueOnce(new Response('ok'))
    vi.stubGlobal('fetch', fetch)
    const response = await get('https://example.test/plans')
    expect(await response.text()).toBe('ok')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('returns other 4xx at once', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('no', { status: 404 }))
    vi.stubGlobal('fetch', fetch)
    expect((await get('https://example.test/plans')).status).toBe(404)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
