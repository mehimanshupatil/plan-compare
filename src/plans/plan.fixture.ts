// A valid plan for tests, overridden field by field.
import type { Plan } from './plan.ts'

export const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 'jio:1',
  operator: 'jio',
  circles: 'all',
  price: 299,
  validityDays: 28,
  validityText: '28 Days',
  dataPerDayGB: null,
  totalDataGB: null,
  unlimitedData: false,
  unlimited5G: false,
  calls: 'Unlimited',
  sms: null,
  benefits: [],
  categories: ['Popular Plans'],
  kind: 'plan',
  rechargeUrl: 'https://www.jio.com/',
  ...over,
})
