// Airtel prices plans per circle. Its site calls one JSON API per circle and gets the answer back
// DES-encrypted; we make the same call and decrypt it the same way.
import { createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { CIRCLES, type Circle } from '../../src/plans/circles.ts'
import type { Plan } from '../../src/plans/plan.ts'
import { get } from '../http.ts'
import { gigabytes, parseValidityDays } from '../parse.ts'

const RECHARGE_URL = 'https://www.airtel.in/recharge-online'

/** Airtel's own circle ids. */
const AIRTEL_CIRCLE_IDS: Record<Circle, number> = {
  jk: 10,
  hp: 11,
  pb: 12,
  hr: 13,
  dl: 14,
  upw: 15,
  upe: 20,
  ne: 21,
  br: 22,
  as: 23,
  wb: 24,
  kol: 25,
  od: 26,
  ap: 30,
  tn: 31,
  kl: 33,
  ka: 34,
  mh: 40,
  mum: 41,
  mp: 42,
  gj: 43,
  rj: 44,
}

/** Categories that aren't domestic prepaid plans ("Other Packs" holds ISD calling packs). */
const EXCLUDED_CATEGORY = /international roaming|inflight|^other packs$/i
/** Pack benefit codes that are the 5G flag rather than an app. */
const FIVE_G_CODE = /^UNLIMITED_5G(_4G)?(_\d+)*$/i
/** Free extras every plan gets, not worth a tag. */
const NOT_A_BENEFIT = /^(SPAM_PROTECTION|HELLOTUNES)/i

// Body is base64 DES-ECB; the key is the first 8 bytes of the googleCookie response header.
// Node 24's OpenSSL 3 dropped single DES, but two-key triple DES with K1 = K2 is single DES.
export function decryptAirtel(base64Body: string, googleCookie: string): string {
  const key = Buffer.from(googleCookie.slice(0, 8), 'utf8')
  const decipher = createDecipheriv('des-ede-ecb', Buffer.concat([key, key]), null)
  return Buffer.concat([decipher.update(base64Body, 'base64'), decipher.final()]).toString('utf8')
}

async function fetchCircle(circleId: number): Promise<unknown> {
  const url = `https://digi-api.airtel.in/airtel-mobility-recharge/prepaid/v1/get/combined/packs?circleId=${circleId}&showCustomCategory=true`
  const response = await get(url, () => ({
    googleCookie: 'airtel.com',
    requesterId: 'WEB',
    'Content-Type': 'application/json',
    adsHeader: randomBytes(16).toString('hex'),
  }))
  if (!response.ok) throw new Error(`Airtel circle ${circleId} answered ${response.status}`)
  const googleCookie = response.headers.get('googleCookie')
  if (!googleCookie) throw new Error('googleCookie response header missing; cannot decrypt')
  return JSON.parse(decryptAirtel((await response.json()) as string, googleCookie))
}

/** Every circle's decrypted response, one request at a time with a pause between, to be polite. */
export async function fetchAirtel(): Promise<Partial<Record<Circle, unknown>>> {
  const byCircle: Partial<Record<Circle, unknown>> = {}
  for (const { key } of CIRCLES) {
    byCircle[key] = await fetchCircle(AIRTEL_CIRCLE_IDS[key])
    await sleep(1_500)
  }
  return byCircle
}

// Only the parts we read.
const AirtelResponse = z.object({
  allPacks: z.array(
    z.object({
      category: z.string(),
      packs: z.array(
        z.object({
          mrp: z.number().positive(),
          validity: z.string().default(''),
          packDetails: z.array(z.object({ key: z.string(), value: z.string() })).default([]),
          additionalBenefits: z
            .object({ packBenefits: z.array(z.string()).nullable().default([]) })
            .nullable()
            .default(null),
        }),
      ),
    }),
  ),
  allBenefitsCatalogue: z
    .record(
      z.string(),
      z.object({ title: z.string().nullable(), shortDescription: z.string().nullable() }).partial(),
    )
    .default({}),
})
type AirtelPack = z.infer<typeof AirtelResponse>['allPacks'][number]['packs'][number]
type Catalogue = z.infer<typeof AirtelResponse>['allBenefitsCatalogue']

/** "NETFLIX_PREPAID_BASIC" → the catalogue's "Netflix Basic", or a readable fallback. */
function benefitName(code: string, catalogue: Catalogue): string {
  const entry = catalogue[code]
  const name = entry?.title || entry?.shortDescription
  if (name) return name.replace(/\s+for \d+ days?$/i, '').trim()
  return code
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function toPlan(pack: AirtelPack, categories: [string, ...string[]], catalogue: Catalogue): Plan {
  const details = new Map(pack.packDetails.map((d) => [d.key.toLowerCase(), d.value.trim()]))
  const dataText = details.get('data') ?? ''
  const validityText = pack.validity === 'NA' ? '' : pack.validity
  const validityDays = parseValidityDays(validityText)

  // "Unlimited 5G + 2GB/day": unlimited only on 5G, with a 4G daily quota
  const fiveGPlusQuota = /unlimited 5g\s*\+/i.test(dataText)
  const unlimitedData = /unlimited/i.test(dataText) && !fiveGPlusQuota
  const isPerDay = /\/\s*day/i.test(dataText)
  const dataPerDayGB = isPerDay ? gigabytes(dataText) : null
  const totalDataGB = unlimitedData
    ? null
    : dataPerDayGB && validityDays
      ? Math.round(dataPerDayGB * validityDays * 10) / 10
      : isPerDay
        ? null
        : gigabytes(dataText)

  const codes = pack.additionalBenefits?.packBenefits ?? []
  const benefits = [
    ...new Set(
      codes
        .filter((c) => !FIVE_G_CODE.test(c) && !NOT_A_BENEFIT.test(c))
        .map((c) => benefitName(c, catalogue)),
    ),
  ]
  const calls = details.get('calls') ?? null
  const sms = details.get('sms') ?? null

  // Airtel has no plan id: what you pay and what you get identifies a plan across circles.
  // Circles word the same benefit differently ("Unlimited local, STD & Roaming", "Unlimited
  // Local & STD", "100 SMS/day", "100/Day"), so the signature uses what it means, not the words.
  const signature = [
    pack.mrp,
    validityText.toLowerCase(),
    dataText.toLowerCase().replace(/\s+/g, ''),
    calls == null ? '' : /^unlimited/i.test(calls) ? 'unlimited' : calls.toLowerCase(),
    sms == null ? '' : `${sms.match(/\d+/)?.[0] ?? sms}${/day/i.test(sms) ? '/day' : ''}`,
    details.get('talktime') ?? '',
    ...[...codes].sort(),
  ].join('|')
  const hash = createHash('sha1').update(signature).digest('hex').slice(0, 8)

  return {
    id: `airtel:${pack.mrp}-${hash}`,
    operator: 'airtel',
    circles: ['dl'], // replaced by the circles the plan was actually seen in
    price: Math.round(pack.mrp),
    validityDays,
    validityText,
    dataPerDayGB,
    totalDataGB,
    unlimitedData,
    unlimited5G: unlimitedData || fiveGPlusQuota || codes.some((c) => FIVE_G_CODE.test(c)),
    calls,
    sms,
    benefits,
    categories,
    kind: calls ? 'plan' : 'addon',
    rechargeUrl: RECHARGE_URL,
  }
}

/** One circle's response → its plans, each once, with every category it's listed under. */
export function normalizeAirtelCircle(raw: unknown, circle: Circle): Plan[] {
  const { allPacks, allBenefitsCatalogue } = AirtelResponse.parse(raw)
  const byId = new Map<string, Plan>()
  for (const { category, packs } of allPacks) {
    if (EXCLUDED_CATEGORY.test(category)) continue
    for (const pack of packs) {
      const plan = toPlan(pack, [category], allBenefitsCatalogue)
      const seen = byId.get(plan.id)
      if (!seen) byId.set(plan.id, { ...plan, circles: [circle] })
      else if (!seen.categories.includes(category)) seen.categories.push(category)
    }
  }
  return [...byId.values()]
}

/**
 * Plans that are the same in several circles are stored once, listing every circle they're
 * sold in, with every category any circle lists them under.
 */
export function mergeCircles(perCircle: Plan[][]): Plan[] {
  const byId = new Map<string, Plan>()
  for (const plans of perCircle)
    for (const plan of plans) {
      const seen = byId.get(plan.id)
      if (!seen) {
        byId.set(plan.id, {
          ...plan,
          circles: plan.circles === 'all' ? 'all' : [...plan.circles],
          categories: [...plan.categories],
        })
        continue
      }
      if (seen.circles !== 'all' && plan.circles !== 'all')
        for (const c of plan.circles) if (!seen.circles.includes(c)) seen.circles.push(c)
      for (const c of plan.categories) if (!seen.categories.includes(c)) seen.categories.push(c)
    }
  return [...byId.values()]
}

export function normalizeAirtel(raw: unknown): Plan[] {
  const byCircle = raw as Partial<Record<Circle, unknown>>
  return mergeCircles(
    (Object.entries(byCircle) as [Circle, unknown][]).map(([circle, r]) =>
      normalizeAirtelCircle(r, circle),
    ),
  )
}
