import pRetry from 'p-retry'

// Names the project without a URL: jio.com never answers a request whose User-Agent contains
// "github" (found in #2), so this deliberately leaves the github.com address out.
const USER_AGENT = 'plan-compare/0.1 (+mehimanshupatil/plan-compare)'
const TIMEOUT_MS = 30_000

/**
 * GET with an honest User-Agent, a timeout and retries with backoff. GitHub runners sometimes
 * get their connection dropped by operators (Jio failed 1 run in 7 in #2), so network errors
 * and 5xx are retried; 4xx is not, since retrying won't change the answer.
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
