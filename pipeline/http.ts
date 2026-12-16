import { setTimeout as sleep } from 'node:timers/promises'
import pRetry from 'p-retry'

// Names the project without a URL: jio.com never answers a request whose User-Agent contains
// "github" (found in #2), so this deliberately leaves the github.com address out.
const USER_AGENT = 'plan-compare/0.1 (+mehimanshupatil/plan-compare)'
const TIMEOUT_MS = 30_000
const RATE_LIMIT_WAIT_MS = 30_000
const MAX_WAIT_MS = 120_000

/** How long a 429 asks us to wait: Retry-After in seconds or as a date, else 30 s; at most 2 min. */
export function retryAfterMs(header: string | null, now = Date.now()): number {
  if (!header) return RATE_LIMIT_WAIT_MS
  const ms = /^\d+$/.test(header.trim()) ? Number(header) * 1000 : Date.parse(header) - now
  return Number.isNaN(ms) ? RATE_LIMIT_WAIT_MS : Math.min(Math.max(ms, 0), MAX_WAIT_MS)
}

/**
 * GET with an honest User-Agent, a timeout and retries with backoff. GitHub runners sometimes
 * get their connection dropped by operators (Jio failed 1 run in 7 in #2), so network errors
 * and 5xx are retried, and so is 429 after the wait it asks for (BSNL rate-limits a full fetch).
 * Other 4xx aren't, since retrying won't change the answer.
 */
type Headers = Record<string, string>

/** Headers, or a function giving fresh ones for every attempt (Airtel rejects a reused adsHeader). */
export function get(url: string, headers: Headers | (() => Headers) = {}): Promise<Response> {
  return pRetry(
    async () => {
      const response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          ...(typeof headers === 'function' ? headers() : headers),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (response.status === 429) {
        await response.arrayBuffer()
        await sleep(retryAfterMs(response.headers.get('Retry-After')))
        throw new Error(`${url} answered 429`)
      }
      if (response.status >= 500) throw new Error(`${url} answered ${response.status}`)
      return response
    },
    { retries: 3, minTimeout: 2_000 },
  )
}

export async function getJson(url: string, headers: Headers = {}): Promise<unknown> {
  const response = await get(url, headers)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.json()
}
