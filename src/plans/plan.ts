// The product's domain: one prepaid plan, normalised the same way for every operator.
// Shared by the data pipeline (which validates against it before writing) and the site.
import { z } from 'zod'
import { Circle } from './circles.ts'

export const Operator = z.enum(['jio', 'airtel', 'vi', 'bsnl'])
export type Operator = z.infer<typeof Operator>

export const OPERATOR_NAMES: Record<Operator, string> = {
  jio: 'Jio',
  airtel: 'Airtel',
  vi: 'Vi',
  bsnl: 'BSNL',
}

export const Plan = z.object({
  /** `<operator>:<operator's own plan id, or a benefits signature when it has none>` */
  id: z.string().min(3),
  operator: Operator,
  /** 'all' for a national list (Jio); otherwise the circles the plan is sold in. */
  circles: z.union([z.literal('all'), z.array(Circle).nonempty()]),
  price: z.number().int().positive(),
  /** null for packs that ride on an existing plan's validity (data add-ons, talktime). */
  validityDays: z.number().int().positive().nullable(),
  /** The operator's own wording, e.g. "Calendar Month", kept for display. */
  validityText: z.string(),
  dataPerDayGB: z.number().positive().nullable(),
  totalDataGB: z.number().positive().nullable(),
  unlimitedData: z.boolean(),
  unlimited5G: z.boolean(),
  calls: z.string().nullable(),
  sms: z.string().nullable(),
  /** Bundled apps and subscriptions (OTT and the operator's own apps). */
  benefits: z.array(z.string()),
  categories: z.array(z.string()).nonempty(),
  /** 'addon' packs have no calls of their own: data top-ups, 5G upgrades, talktime. */
  kind: z.enum(['plan', 'addon']),
  rechargeUrl: z.url(),
})
export type Plan = z.infer<typeof Plan>

/** What an operator's plans are fetched by: one circle, or 'all' for a national list (Jio). */
export const Scope = z.union([z.literal('all'), Circle])
export type Scope = z.infer<typeof Scope>

export const OperatorSnapshot = z.object({
  /** When each circle was last fetched successfully; a failed circle keeps its old time and plans. */
  fetchedAt: z.partialRecord(Scope, z.iso.datetime()),
  plans: z.array(Plan),
})
export const PlanData = z.object({
  operators: z.partialRecord(Operator, OperatorSnapshot),
})
export type PlanData = z.infer<typeof PlanData>
export type OperatorSnapshot = z.infer<typeof OperatorSnapshot>
