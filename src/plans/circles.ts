// India's 22 telecom circles. Operators price plans per circle; each uses its own codes for them,
// mapped to these keys in the pipeline.
import { z } from 'zod'

export const CIRCLES = [
  { key: 'ap', name: 'Andhra Pradesh & Telangana' },
  { key: 'as', name: 'Assam' },
  { key: 'br', name: 'Bihar & Jharkhand' },
  { key: 'dl', name: 'Delhi NCR' },
  { key: 'gj', name: 'Gujarat' },
  { key: 'hr', name: 'Haryana' },
  { key: 'hp', name: 'Himachal Pradesh' },
  { key: 'jk', name: 'Jammu & Kashmir' },
  { key: 'ka', name: 'Karnataka' },
  { key: 'kl', name: 'Kerala' },
  { key: 'kol', name: 'Kolkata' },
  { key: 'mp', name: 'Madhya Pradesh & Chhattisgarh' },
  { key: 'mh', name: 'Maharashtra & Goa' },
  { key: 'mum', name: 'Mumbai' },
  { key: 'ne', name: 'North East' },
  { key: 'od', name: 'Odisha' },
  { key: 'pb', name: 'Punjab' },
  { key: 'rj', name: 'Rajasthan' },
  { key: 'tn', name: 'Tamil Nadu' },
  { key: 'upe', name: 'UP East' },
  { key: 'upw', name: 'UP West & Uttarakhand' },
  { key: 'wb', name: 'West Bengal' },
] as const

export const Circle = z.enum(CIRCLES.map((c) => c.key) as [Circle, ...Circle[]])
export type Circle = (typeof CIRCLES)[number]['key']

export const circleName = (key: Circle) => CIRCLES.find((c) => c.key === key)?.name ?? key
