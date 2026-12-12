// Vi has no public plans API: its prepaid page is server-rendered with every plan for the circle
// in a cookie embedded in the page's data. We read that data the way the page itself does.
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import pRetry from 'p-retry'
import { z } from 'zod'
import type { Circle } from '../../src/plans/circles.ts'
import type { Plan } from '../../src/plans/plan.ts'
import { get } from '../http.ts'
import { mergeCircles } from '../merge.ts'
import { gigabytes, parseValidityDays } from '../parse.ts'

const PAGE_URL = 'https://www.myvi.in/prepaid/online-mobile-recharge'
const RECHARGE_URL = PAGE_URL

/**
 * Vi's circle codes (from the circle list on its own page). Vi still sells Chennai separately
 * from the rest of Tamil Nadu; both are our Tamil Nadu.
 */
const VI_CIRCLE_CODES: [code: string, circle: Circle][] = [
  ['0001', 'ap'],
  ['0002', 'tn'], // Chennai
  ['0003', 'dl'],
  ['0004', 'upe'],
  ['0005', 'gj'],
  ['0006', 'hr'],
  ['0007', 'ka'],
  ['0008', 'kol'],
  ['0009', 'mum'],
  ['0010', 'rj'],
  ['0011', 'wb'],
  ['0012', 'pb'],
  ['0013', 'upw'],
  ['0014', 'mh'],
  ['0015', 'tn'],
  ['0016', 'kl'],
  ['0017', 'od'],
  ['0018', 'as'],
  ['0019', 'ne'],
  ['0020', 'br'],
  ['0021', 'mp'],
  ['0022', 'hp'],
  ['0023', 'jk'],
]

/**
 * The page is Next.js: its data is streamed as string chunks in `self.__next_f.push([1, "..."])`.
 * Joined, they hold `"categorizedData":{...}`, the plans by category. Throws when it's missing or
 * empty, so a redesign of Vi's page fails the run instead of committing no plans.
 */
export function extractCategorizedData(html: string): Record<string, unknown[]> {
  const payload = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)]
    .map((m) => JSON.parse(m[1]) as string)
    .join('')
  const marker = '"categorizedData":{'
  const start = payload.indexOf(marker)
  if (start === -1) throw new Error('Vi page has no "categorizedData"; has the page changed?')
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
      const categorized = z
        .record(z.string(), z.array(z.unknown()))
        .parse(JSON.parse(payload.slice(objectStart, i + 1)))
      // Now and then Vi serves the page with every category empty
      if (!Object.values(categorized).some((plans) => plans.length > 0))
        throw new Error('Vi page has no plans in any category')
      return categorized
    }
  }
  throw new Error('Vi page\'s "categorizedData" is cut off')
}

async function fetchCircle(code: string): Promise<Record<string, unknown[]>> {
  // A page without plans is retried too: Vi serves one now and then
  return pRetry(
    async () => {
      const response = await get(PAGE_URL, { Cookie: `circleCode=${code}` })
      if (!response.ok) throw new Error(`Vi circle ${code} answered ${response.status}`)
      return extractCategorizedData(await response.text())
    },
    { retries: 2, minTimeout: 3_000 },
  )
}

type ViCircleData = { circle: Circle; categorized: Record<string, unknown[]> }

/** Every circle's plan data, one page at a time with a pause between, to be polite. */
export async function fetchVi(): Promise<ViCircleData[]> {
  const pages: ViCircleData[] = []
  for (const [code, circle] of VI_CIRCLE_CODES) {
    pages.push({ circle, categorized: await fetchCircle(code) })
    await sleep(1_500)
  }
  return pages
}

// Only the fields we read. Vi's field names are its own; anything else may change freely.
const text = z.string().nullish()
const ViPack = z.looseObject({
  UNIT_COST: z.coerce.number().positive(),
  'WEB-VALIDITY': z.string().default(''),
  'PRODUCT-NAME': z.string().default(''),
  'PRODUCT-CATEGORY': z.string().min(1),
  subCategory: text,
  ROAMING_TYPE: text,
  DATA_LINE_1: text,
  VOICE_LINE_1: text,
  SMS_LINE_1: text,
  TALKTIME_LINE_1: text,
  network: text,
  NETWORKTYPE_ATTR: text,
  benefits14: text,
  PROMOTION_TITLE: text,
  READ_MORE: text,
})
type ViPack = z.infer<typeof ViPack>

/**
 * A plan shown in several categories is written once; the other places hold a reference to it,
 * "$<chunk>:<row>:props:categorizedData:<category>:<index>". Follows references to the plan.
 */
function resolve(categorized: Record<string, unknown[]>, entry: unknown, hops = 0): unknown {
  if (typeof entry !== 'string') return entry
  const m = entry.match(/:categorizedData:(.+):(\d+)$/)
  if (!m || hops > 5) throw new Error(`Vi plan reference not understood: ${entry}`)
  return resolve(categorized, categorized[m[1]]?.[Number(m[2])], hops + 1)
}

/** Packs that aren't domestic prepaid recharges: roaming, ISD, caller tunes and alerts. */
function isExcluded(p: ViPack): boolean {
  return (
    /roaming/i.test(p['PRODUCT-CATEGORY']) ||
    /^isd$|international/i.test(p.subCategory ?? '') ||
    Boolean(p.ROAMING_TYPE) ||
    /^vas$/i.test(p['PRODUCT-NAME'])
  )
}

/** Vi lists bundled extras in separate fields; these are the ones worth a tag. */
function benefitsOf(p: ViPack): string[] {
  const fields = p as Record<string, unknown>
  const field = (key: string) => (typeof fields[key] === 'string' ? (fields[key] as string) : '')
  const found: string[] = []
  // "Vi Movies & TV Super~~mobile~~JioHotstar#Sony LIV#ZEE5#…~~OTT~~…"
  const movies = field('BENEFITS_4')
  if (movies) {
    const [name, , apps = ''] = movies.split('~~')
    found.push(name.trim())
    // "any 2 OTTs of your choice" is a choice, not every app on the list
    if (!/any \d|of your choice/i.test(movies))
      for (const app of apps.split('#'))
        if (/hotstar|sony ?liv|zee ?5/i.test(app)) found.push(app.trim())
  }
  const blurb = [
    field('BENEFITS_1'),
    field('BENEFITS_7'),
    field('BENEFITS_11'),
    field('BENEFITS_13'),
    field('BENEFITS_16'),
    p.PROMOTION_TITLE ?? '',
    p.READ_MORE ?? '',
  ].join(' ')
  if (/netflix/i.test(blurb)) found.push('Netflix Basic')
  if (/prime lite|prime video/i.test(blurb)) found.push('Amazon Prime Lite')
  if (/hotstar/i.test(blurb)) found.push('JioHotstar')
  if (/sony ?liv/i.test(blurb)) found.push('Sony LIV')
  if (/spotify/i.test(blurb)) found.push('Spotify Premium')
  if (/handset (loss )?insurance/i.test(blurb)) found.push('Handset insurance')
  // Half-day unlimited (12 am–12 pm) already covers the night, though Vi's text names both
  if (field('BENEFITS_8')) found.push('Unlimited data 12 am–12 pm')
  else if (/12 ?am.{0,30}6 ?am|night data/i.test(`${blurb} ${field('BENEFITS_3')}`))
    found.push('Unlimited night data (12–6 am)')
  if (/unlimited (sat-sun|weekend data)/i.test(`${p.DATA_LINE_1} ${p.PROMOTION_TITLE}`))
    found.push('Unlimited weekend data')
  if (field('BENEFITS_9')) found.push('Weekend data rollover')
  return [...new Set(found)]
}

function toPlan(p: ViPack, circle: Circle): Plan {
  const validityText = p['WEB-VALIDITY'] === 'NA' ? '' : p['WEB-VALIDITY'].trim()
  const validityDays = parseValidityDays(validityText)

  const dataText = (p.DATA_LINE_1 ?? '').trim()
  // "Unlimited 12AM-6AM" is unlimited only at night
  const unlimitedData = /^unlimited$/i.test(dataText)
  const isPerDay = /\/\s*day/i.test(dataText)
  const dataPerDayGB = isPerDay ? gigabytes(dataText) : null
  // "1GB/Day + 1GB" adds a one-off bonus on top of the daily quota
  const bonusGB = isPerDay ? gigabytes(dataText.split('+')[1] ?? '') : null
  const totalDataGB = unlimitedData
    ? null
    : dataPerDayGB && validityDays
      ? Math.round((dataPerDayGB * validityDays + (bonusGB ?? 0)) * 10) / 10
      : isPerDay
        ? null
        : gigabytes(dataText)

  const calls = /unlimited/i.test(p.VOICE_LINE_1 ?? '') ? 'Unlimited' : null
  const sms = p.SMS_LINE_1 && !/^no /i.test(p.SMS_LINE_1) ? p.SMS_LINE_1.trim() : null
  const benefits = benefitsOf(p)
  const price = Math.round(p.UNIT_COST)

  // Vi's own ids carry the circle ("DL_0003_299"), so what you pay and what you get identifies
  // a plan across circles instead.
  const signature = [
    price,
    validityText.toLowerCase(),
    dataText.toLowerCase().replace(/\s+/g, ''),
    calls ?? '',
    (sms ?? '').toLowerCase().replace(/\s+/g, ''),
    p.TALKTIME_LINE_1?.replace(/\s+/g, '') ?? '',
    ...[...benefits].sort(),
  ].join('|')
  const hash = createHash('sha1').update(signature).digest('hex').slice(0, 8)

  return {
    id: `vi:${price}-${hash}`,
    operator: 'vi',
    circles: [circle],
    price,
    validityDays,
    validityText,
    dataPerDayGB,
    totalDataGB,
    unlimitedData,
    unlimited5G:
      unlimitedData ||
      [p.network, p.NETWORKTYPE_ATTR].some((n) => /5g/i.test(n ?? '')) ||
      Boolean(p.benefits14),
    calls,
    sms,
    benefits,
    categories: [p['PRODUCT-CATEGORY']],
    kind: calls ? 'plan' : 'addon',
    rechargeUrl: RECHARGE_URL,
  }
}

/** One circle's page data → its plans, each once however many categories show it. */
export function normalizeViCircle(categorized: Record<string, unknown[]>, circle: Circle): Plan[] {
  const byId = new Map<string, Plan>()
  for (const entries of Object.values(categorized))
    for (const entry of entries) {
      const pack = ViPack.parse(resolve(categorized, entry))
      if (isExcluded(pack)) continue
      const plan = toPlan(pack, circle)
      if (!byId.has(plan.id)) byId.set(plan.id, plan)
    }
  return [...byId.values()]
}

export function normalizeVi(raw: unknown): Plan[] {
  return mergeCircles(
    (raw as ViCircleData[]).map(({ circle, categorized }) =>
      normalizeViCircle(categorized, circle),
    ),
  )
}
