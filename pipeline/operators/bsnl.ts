// BSNL lists plans per circle and tab, from the same JSON API its pricing page calls. The API
// needs the anonymous session cookie the page sets, and the page as Referer. GitHub runners can't
// reach bsnl.co.in at all, so this runs on the owner's Mac (pipeline/fetch-bsnl.ts).
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import type { Circle } from '../../src/plans/circles.ts'
import type { Plan } from '../../src/plans/plan.ts'
import { get } from '../http.ts'
import { mergeCircles } from '../merge.ts'
import { gigabytes, parseValidityDays } from '../parse.ts'
import type { ScopeFetch } from '../source.ts'

const PAGE_URL = 'https://bsnl.co.in/pricing-plans/prepaid'
const API = 'https://bsnl.co.in/api/bsnl-proxy/myBsnlApp/rest/v2.0/prepaidvouchers'
// The recharge link BSNL's own pricing page points to
const RECHARGE_URL = 'https://www.bsnl.co.in/mobile/recharge'

/**
 * BSNL's circles (circle id / zone id, from its circles_gst.json) and ours. Some of ours hold two
 * of BSNL's: Bihar has Jharkhand, Madhya Pradesh has Chhattisgarh, UP West has Uttarakhand, Tamil
 * Nadu has Chennai, and the North East is two. BSNL doesn't serve Delhi; Mumbai gets Maharashtra's
 * plans, except those Maharashtra marks "Not Applicable for Mumbai".
 */
const BSNL_CIRCLES: [bsnl: string, name: string, circle: Circle][] = [
  ['1/1', 'Andhra Pradesh', 'ap'],
  ['1/2', 'West Bengal', 'wb'],
  ['1/3', 'Maharashtra', 'mh'],
  ['2/1', 'Karnataka', 'ka'],
  ['2/2', 'Bihar', 'br'],
  ['2/3', 'Gujarat', 'gj'],
  ['2/4', 'Haryana', 'hr'],
  ['3/1', 'Tamil Nadu', 'tn'],
  ['3/3', 'Madhya Pradesh', 'mp'],
  ['3/4', 'Punjab', 'pb'],
  ['4/1', 'Kerala', 'kl'],
  ['4/2', 'Jharkhand', 'br'],
  ['4/3', 'Chhattisgarh', 'mp'],
  ['4/4', 'Rajasthan', 'rj'],
  ['5/1', 'Chennai', 'tn'],
  ['5/2', 'Assam', 'as'],
  ['5/4', 'Jammu & Kashmir', 'jk'],
  ['6/2', 'North East I', 'ne'],
  ['6/4', 'Himachal Pradesh', 'hp'],
  ['7/2', 'North East II', 'ne'],
  ['7/4', 'UP East', 'upe'],
  ['8/2', 'Odisha', 'od'],
  ['8/4', 'UP West', 'upw'],
  ['9/4', 'Uttarakhand', 'upw'],
  ['17/2', 'Kolkata', 'kol'],
]

/** The page's tabs, by the name the API takes. International roaming is left out. */
const TABS: Record<string, string> = {
  POPULAR: 'Popular',
  RECOMMENDED: 'Recommended',
  UNLIMITED: 'Unlimited',
  VOICE: 'Voice',
  DATA_PACK: 'Data',
  TOPUP: 'Top-up',
  TRAI_MANDATED_PACKS: 'TRAI mandated packs',
}

async function openSession(): Promise<string> {
  const page = await get(PAGE_URL)
  await page.arrayBuffer()
  const session = page.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('bsnl_session='))
  if (!session) throw new Error(`BSNL set no session cookie (${PAGE_URL} answered ${page.status})`)
  return session
}

let session: string | undefined

/** One BSNL circle's rows from every tab, one request at a time with a pause between. */
async function fetchBsnlCircle(bsnl: string, name: string): Promise<unknown[]> {
  const [circleId, zoneId] = bsnl.split('/')
  const rows: unknown[] = []
  for (const tab of Object.keys(TABS)) {
    const url = `${API}/circleid/${circleId}/zoneid/${zoneId}/tabname/${tab}`
    session ??= await openSession()
    let response = await get(url, { Cookie: session, Referer: PAGE_URL })
    // The anonymous session lasts under an hour; open a new one if it ran out
    if (response.status === 401 || response.status === 403) {
      session = await openSession()
      response = await get(url, { Cookie: session, Referer: PAGE_URL })
    }
    if (!response.ok) throw new Error(`BSNL ${name} ${tab} answered ${response.status}`)
    const body = (await response.json()) as { ROWSET?: { ROW?: unknown[] } }
    // An empty tab has no ROWSET.ROW
    rows.push(...(body.ROWSET?.ROW ?? []))
    await sleep(1_000)
  }
  if (rows.length === 0) throw new Error(`BSNL ${name} has no plans in any tab`)
  return rows
}

/** One fetch per circle of ours, reading each BSNL circle in it; Maharashtra's covers Mumbai too. */
export const BSNL_SCOPES: ScopeFetch[] = [...new Set(BSNL_CIRCLES.map(([, , c]) => c))].map(
  (circle) => ({
    covers: circle === 'mh' ? ['mh', 'mum'] : [circle],
    fetch: async () => {
      const perBsnlCircle: Plan[][] = []
      for (const [bsnl, name] of BSNL_CIRCLES.filter(([, , c]) => c === circle))
        perBsnlCircle.push(normalizeBsnlCircle(await fetchBsnlCircle(bsnl, name), circle))
      return mergeCircles(perBsnlCircle)
    },
  }),
)

// Only the fields we read. BSNL sends 0 for some empty text fields, so those are read leniently.
const lenientText = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((v) => (typeof v === 'string' ? v.trim() : ''))
const BsnlRow = z.object({
  TAB_NAME: z.string(),
  DENOMINATION: z.coerce.number().positive(),
  VALIDITY: z.union([z.number(), z.string()]).optional(),
  VOICE_XML_VALUE: lenientText,
  SMS_XML_VALUE: lenientText,
  DATA_XML_VALUE: lenientText,
  DATA_PLAN_VALUE: lenientText,
  DESCRIPTION: lenientText,
  HEADER_TEXT: lenientText,
  VOUCHER_TYPE: lenientText,
  TALKVALUE: z.coerce.number().default(0),
})
type BsnlRow = z.infer<typeof BsnlRow>

/**
 * BSNL's data is "unlimited" with the speed cut to 40 kbps after a quota, so the quota is what
 * counts: "…40 kbps after 2 GB/day" is 2 GB a day, "…after 32GB" is 32 GB.
 */
export function parseBsnlData(
  text: string,
  validityDays: number | null,
): Pick<Plan, 'dataPerDayGB' | 'totalDataGB' | 'unlimitedData'> {
  const quota = text.match(/after\s*(.*)$/i)?.[1] ?? text
  const perDay = /\/\s*day/i.test(quota)
  const amount = gigabytes(quota)
  if (amount == null)
    // No quota named: truly unlimited only if it says so and isn't throttled
    return {
      dataPerDayGB: null,
      totalDataGB: null,
      unlimitedData: /unlimited/i.test(text) && !/kbps/i.test(text),
    }
  if (!perDay) return { dataPerDayGB: null, totalDataGB: amount, unlimitedData: false }
  return {
    dataPerDayGB: amount,
    totalDataGB: validityDays ? Math.round(amount * validityDays * 10) / 10 : null,
    unlimitedData: false,
  }
}

function toPlan(row: BsnlRow, circles: [Circle, ...Circle[]]): Plan {
  // A number is days; 0 means none (talktime packs), which reads better as nothing than "0 days"
  const validityText =
    typeof row.VALIDITY === 'number'
      ? row.VALIDITY
        ? `${row.VALIDITY} days`
        : ''
      : (row.VALIDITY ?? '').trim()
  const validityDays = parseValidityDays(validityText)
  const dataText = row.DATA_XML_VALUE || row.DATA_PLAN_VALUE
  const calls = /unlimited/i.test(row.VOICE_XML_VALUE)
    ? 'Unlimited'
    : /\d+\s*min/i.test(row.VOICE_XML_VALUE)
      ? row.VOICE_XML_VALUE
      : null
  const sms = row.SMS_XML_VALUE || null
  const price = Math.round(row.DENOMINATION)

  // BSNL has no plan id; what you pay and what you get identifies a plan across circles and tabs.
  // The description is left out: it carries promotions that come and go.
  const signature = [
    price,
    validityText.toLowerCase(),
    dataText.toLowerCase().replace(/\s+/g, ''),
    calls ?? '',
    (sms ?? '').toLowerCase().replace(/\s+/g, ''),
    row.TALKVALUE,
    row.VOUCHER_TYPE,
  ].join('|')
  const hash = createHash('sha1').update(signature).digest('hex').slice(0, 8)

  return {
    id: `bsnl:${price}-${hash}`,
    operator: 'bsnl',
    circles,
    price,
    validityDays,
    validityText,
    ...parseBsnlData(dataText, validityDays),
    unlimited5G: false,
    calls,
    sms,
    benefits: [],
    categories: [TABS[row.TAB_NAME] ?? row.TAB_NAME],
    kind: calls ? 'plan' : 'addon',
    rechargeUrl: RECHARGE_URL,
  }
}

const isFirstRechargeOnly = (row: BsnlRow) =>
  /\bFRC\b/i.test(row.HEADER_TEXT) || /\bFRC plan only\b/i.test(row.DESCRIPTION)

/** One BSNL circle's rows → its plans, each once, with every tab it's listed under. */
export function normalizeBsnlCircle(rows: unknown[], circle: Circle): Plan[] {
  const byId = new Map<string, Plan>()
  for (const raw of rows) {
    const row = BsnlRow.parse(raw)
    if (!(row.TAB_NAME in TABS)) continue
    // A first recharge coupon ("FRC ONLY") works only on a new SIM: as cheap as ₹1, it would top
    // every list while most visitors can't buy it
    if (isFirstRechargeOnly(row)) continue
    const mumbaiToo = circle === 'mh' && !/not applicable for mumbai/i.test(row.DESCRIPTION)
    const plan = toPlan(row, mumbaiToo ? ['mh', 'mum'] : [circle])
    const seen = byId.get(plan.id)
    if (!seen) byId.set(plan.id, plan)
    else if (!seen.categories.includes(plan.categories[0])) seen.categories.push(plan.categories[0])
  }
  return [...byId.values()]
}
