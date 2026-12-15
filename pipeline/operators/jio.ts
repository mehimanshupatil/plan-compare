// Jio publishes one national list of prepaid plans as JSON, the same request its own site makes.
import { z } from 'zod'
import type { Plan } from '../../src/plans/plan.ts'
import { getJson } from '../http.ts'
import { gigabytes, parseValidityDays } from '../parse.ts'
import type { ScopeFetch } from '../source.ts'

const URL =
  'https://www.jio.com/api/jio-mdmdata-service/mdmdata/recharge/plans?productType=MOBILITY&billingType=1'
const RECHARGE_URL = 'https://www.jio.com/selfcare/recharge/mobility/'

/** Categories that aren't domestic prepaid plans for a regular phone. */
const EXCLUDED_CATEGORY =
  /international roaming|in-flight|ir wi-fi|^isd$|jiolink|feature phone|jiosaavn/i

// Only the parts of Jio's response we read; anything else may change freely.
const JioResponse = z.object({
  planCategories: z.array(
    z.object({
      type: z.string(),
      subCategories: z.array(
        z.object({
          plans: z.array(
            z.object({
              voucherId: z.string().min(1),
              amount: z.string(),
              misc: z
                .object({
                  details: z.array(z.object({ header: z.string(), value: z.string() })).default([]),
                  subscriptions: z.array(z.object({ title: z.string() })).default([]),
                })
                .default({ details: [], subscriptions: [] }),
            }),
          ),
        }),
      ),
    }),
  ),
})
type JioPlan = z.infer<
  typeof JioResponse
>['planCategories'][number]['subCategories'][number]['plans'][number]

/** One national list: a single fetch for every circle. */
export const JIO_SCOPES: ScopeFetch[] = [
  { covers: ['all'], fetch: async () => normalizeJio(await getJson(URL)) },
]

const NOT_APPLICABLE = /^(na|not allowed|used only for making isd calls)$/i

/** First detail whose header matches, skipping "NA"-style values. */
function detail(details: Map<string, string>, header: RegExp): string | null {
  for (const [h, v] of details)
    if (header.test(h) && !NOT_APPLICABLE.test(v.trim())) return v.trim()
  return null
}

function toPlan(p: JioPlan, categories: [string, ...string[]]): Plan {
  const details = new Map(p.misc.details.map((d) => [d.header.toLowerCase().trim(), d.value]))
  const validityText = detail(details, /^(pack|plan) validity/) ?? ''
  const validityDays = parseValidityDays(validityText)

  const speedData = detail(details, /data at high speed|^4g data/) ?? ''
  const totalText = detail(details, /^total data$|^mobile data$/) ?? ''
  const isPerDay = /\/\s*day/i.test(speedData)
  const dataPerDayGB = isPerDay ? gigabytes(speedData) : null
  // "2 GB/Day + 20 GB" adds a one-off bonus on top of the daily quota
  const bonusGB = isPerDay ? gigabytes(speedData.split('+')[1] ?? '') : null
  const unlimitedData = /unlimited/i.test(totalText) && !/64 ?kbps/i.test(totalText)
  const totalDataGB = unlimitedData
    ? null
    : dataPerDayGB && validityDays
      ? Math.round((dataPerDayGB * validityDays + (bonusGB ?? 0)) * 10) / 10
      : (gigabytes(totalText) ?? (isPerDay ? null : gigabytes(speedData)))

  const calls = detail(details, /^voice|calls|^outgoing call/)
  return {
    id: `jio:${p.voucherId}`,
    operator: 'jio',
    circles: 'all',
    price: Math.round(Number(p.amount)),
    validityDays,
    validityText,
    dataPerDayGB,
    totalDataGB,
    unlimitedData,
    unlimited5G:
      unlimitedData ||
      detail(details, /^5g data$/)?.toLowerCase() === 'unlimited' ||
      categories.some((c) => /5g/i.test(c)),
    calls,
    sms: detail(details, /^sms$/),
    benefits: p.misc.subscriptions.map((s) => s.title),
    categories,
    kind: calls ? 'plan' : 'addon',
    rechargeUrl: RECHARGE_URL,
  }
}

/** Jio lists a plan under every category it belongs to; each plan comes out once. */
export function normalizeJio(raw: unknown): Plan[] {
  const byId = new Map<string, { plan: JioPlan; categories: [string, ...string[]] }>()
  for (const category of JioResponse.parse(raw).planCategories) {
    if (EXCLUDED_CATEGORY.test(category.type)) continue
    for (const sub of category.subCategories)
      for (const plan of sub.plans) {
        const seen = byId.get(plan.voucherId)
        if (!seen) byId.set(plan.voucherId, { plan, categories: [category.type] })
        else if (!seen.categories.includes(category.type)) seen.categories.push(category.type)
      }
  }
  return [...byId.values()].map(({ plan, categories }) => toPlan(plan, categories))
}
