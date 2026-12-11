// Calls each operator's prepaid-plan source once and records whether it answered with real plans.
// Run from a GitHub-hosted runner (issue #2) to learn which operators can be fetched from GitHub.
// Writes results/summary.json, results/summary.md and the raw response of each operator.
// Exits non-zero when any operator returned no plans.

import { createDecipheriv, randomBytes } from 'node:crypto'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'

// Names the project without a URL: jio.com silently drops (never answers) any request whose
// User-Agent contains "github", verified 2026-12-11 from India; this form gets a 200.
const USER_AGENT = 'plan-compare/0.1 (+mehimanshupatil/plan-compare)'
const DELAY_MS = 2000
const TIMEOUT_MS = 30_000
const OUT_DIR = 'results'

type Probe = {
  operator: string
  circle: string
  url: string
  rawFile: string
  request(): Promise<Response>
  // Counts the plans in the body; extraFiles are written next to the raw response.
  countPlans(
    body: string,
    response: Response,
  ): { planCount: number; extraFiles?: Record<string, string> }
}

type Result = {
  operator: string
  circle: string
  url: string
  status: number | null
  durationMs: number
  planCount: number
  ok: boolean
  rawFile: string | null
  error: string | null
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function get(url: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(url, {
    headers: { 'User-Agent': USER_AGENT, ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

// Airtel's body is base64 DES-ECB ciphertext; the key is the first 8 bytes of the googleCookie
// response header. Node 24's OpenSSL 3 dropped single DES, but two-key triple DES with K1 = K2
// is mathematically single DES, so des-ede-ecb with the key doubled decrypts it.
function decryptAirtel(base64Body: string, googleCookie: string): string {
  const key = Buffer.from(googleCookie.slice(0, 8), 'utf8')
  const decipher = createDecipheriv('des-ede-ecb', Buffer.concat([key, key]), null)
  return Buffer.concat([decipher.update(base64Body, 'base64'), decipher.final()]).toString('utf8')
}

// Vi server-renders a Next.js page; the plans sit in the React Server Components payload that is
// streamed as string chunks via self.__next_f.push([1, "..."]). Join the chunks, then cut out the
// JSON object that follows "categorizedData":.
function extractViCategorizedData(html: string): Record<string, unknown> {
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map(
    (m) => JSON.parse(m[1]) as string,
  )
  const payload = chunks.join('')
  const marker = '"categorizedData":{'
  const start = payload.indexOf(marker)
  if (start === -1) throw new Error('categorizedData not found in page payload')
  const objectStart = start + marker.length - 1
  let depth = 0
  let inString = false
  for (let i = objectStart; i < payload.length; i++) {
    const ch = payload[i]
    if (inString) {
      if (ch === '\\') i++
      else if (ch === '"') inString = false
    } else if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) {
      return JSON.parse(payload.slice(objectStart, i + 1)) as Record<string, unknown>
    }
  }
  throw new Error('categorizedData object is not closed')
}

const probes: Probe[] = [
  {
    operator: 'jio',
    circle: 'national',
    url: 'https://www.jio.com/api/jio-mdmdata-service/mdmdata/recharge/plans?productType=MOBILITY&billingType=1',
    rawFile: 'jio.raw.json',
    request() {
      return get(this.url)
    },
    countPlans(body) {
      const data = JSON.parse(body) as {
        planCategories?: { subCategories?: { plans?: unknown[] }[] }[]
      }
      const planCount = (data.planCategories ?? [])
        .flatMap((c) => c.subCategories ?? [])
        .reduce((n, s) => n + (s.plans?.length ?? 0), 0)
      return { planCount }
    },
  },
  {
    operator: 'airtel',
    circle: '14 (Delhi)',
    url: 'https://digi-api.airtel.in/airtel-mobility-recharge/prepaid/v1/get/combined/packs?circleId=14&showCustomCategory=true',
    rawFile: 'airtel.raw.txt',
    request() {
      return get(this.url, {
        googleCookie: 'airtel.com',
        requesterId: 'WEB',
        'Content-Type': 'application/json',
        // Must be fresh on every request; a reused value is answered with 403.
        adsHeader: randomBytes(16).toString('hex'),
      })
    },
    countPlans(body, response) {
      const googleCookie = response.headers.get('googleCookie')
      if (!googleCookie) throw new Error('googleCookie response header missing; cannot decrypt')
      const decrypted = decryptAirtel(JSON.parse(body) as string, googleCookie)
      const data = JSON.parse(decrypted) as { allPacks?: { packs?: unknown[] }[] }
      const planCount = (data.allPacks ?? []).reduce((n, c) => n + (c.packs?.length ?? 0), 0)
      return { planCount, extraFiles: { 'airtel.decrypted.json': decrypted } }
    },
  },
  {
    operator: 'vi',
    circle: '0003 (Delhi)',
    url: 'https://www.myvi.in/prepaid/online-mobile-recharge',
    rawFile: 'vi.raw.html',
    request() {
      return get(this.url, { Cookie: 'circleCode=0003' })
    },
    countPlans(body) {
      const categorized = extractViCategorizedData(body)
      // A plan listed in several categories appears once as an object and elsewhere as a
      // "$11:1:props:..." reference string, so counting objects counts each plan once.
      const planCount = Object.values(categorized)
        .flatMap((list) => (Array.isArray(list) ? list : []))
        .filter((item) => typeof item === 'object' && item !== null).length
      return {
        planCount,
        extraFiles: { 'vi.categorizedData.json': JSON.stringify(categorized, null, 2) },
      }
    },
  },
  {
    operator: 'bsnl',
    circle: '1/3 (Maharashtra)',
    url: 'https://bsnl.co.in/api/bsnl-proxy/myBsnlApp/rest/v2.0/prepaidvouchers/circleid/1/zoneid/3/tabname/POPULAR',
    rawFile: 'bsnl.raw.json',
    async request() {
      // The API answers 403 without the anonymous bsnl_session cookie the pricing page sets,
      // and 401 without the Referer.
      const pageUrl = 'https://bsnl.co.in/pricing-plans/prepaid'
      const page = await get(pageUrl)
      await page.arrayBuffer()
      const session = page.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .find((c) => c.startsWith('bsnl_session='))
      if (!session)
        throw new Error(`bsnl_session cookie not set by ${pageUrl} (status ${page.status})`)
      await sleep(DELAY_MS)
      return get(this.url, { Cookie: session, Referer: pageUrl })
    },
    countPlans(body) {
      const data = JSON.parse(body) as { ROWSET?: { ROW?: unknown[] } }
      return { planCount: data.ROWSET?.ROW?.length ?? 0 }
    },
  },
]

// Never throws: a failure at any step is recorded in the result, and whatever came back is saved.
async function runProbe(probe: Probe): Promise<Result> {
  const result: Result = {
    operator: probe.operator,
    circle: probe.circle,
    url: probe.url,
    status: null,
    durationMs: 0,
    planCount: 0,
    ok: false,
    rawFile: null,
    error: null,
  }
  const started = performance.now()
  try {
    const response = await probe.request()
    result.status = response.status
    const body = await response.text()
    result.durationMs = Math.round(performance.now() - started)
    writeFileSync(`${OUT_DIR}/${probe.rawFile}`, body)
    result.rawFile = probe.rawFile
    const { planCount, extraFiles } = probe.countPlans(body, response)
    result.planCount = planCount
    result.ok = planCount > 0
    for (const [name, content] of Object.entries(extraFiles ?? {}))
      writeFileSync(`${OUT_DIR}/${name}`, content)
  } catch (error) {
    // fetch() hides the network reason (reset, timeout, DNS, TLS) in error.cause
    const cause =
      error instanceof Error
        ? (error.cause as { code?: string; message?: string } | undefined)
        : undefined
    const base = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    result.error = cause
      ? `${base} (cause: ${cause.code ?? ''} ${cause.message ?? ''})`.trim()
      : base
  }
  result.durationMs ||= Math.round(performance.now() - started)
  return result
}

function toMarkdown(results: Result[], startedAt: string): string {
  const rows = results.map(
    (r) =>
      `| ${r.operator} | ${r.circle} | ${r.status ?? '-'} | ${r.durationMs} | ${r.planCount} | ${r.ok ? 'yes' : 'no'} | ${r.error ?? ''} |`,
  )
  return [
    `## Operator endpoint access (${startedAt})`,
    '',
    '| Operator | Circle | HTTP status | Time (ms) | Plans | Real data | Error |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n')
}

mkdirSync(OUT_DIR, { recursive: true })
const startedAt = new Date().toISOString()
const results: Result[] = []
for (const [i, probe] of probes.entries()) {
  if (i > 0) await sleep(DELAY_MS)
  const result = await runProbe(probe)
  console.log(
    `${result.operator}: status=${result.status} plans=${result.planCount} ${result.durationMs}ms ${result.error ?? ''}`,
  )
  results.push(result)
}

const markdown = toMarkdown(results, startedAt)
writeFileSync(
  `${OUT_DIR}/summary.json`,
  `${JSON.stringify({ startedAt, userAgent: USER_AGENT, results }, null, 2)}\n`,
)
writeFileSync(`${OUT_DIR}/summary.md`, markdown)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown)
console.log(`\n${markdown}`)

if (results.some((r) => !r.ok)) process.exitCode = 1
