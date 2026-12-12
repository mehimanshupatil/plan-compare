import type { Operator } from '../plans/plan.ts'

/** Each operator's colour, as a dot and a soft tag, so lists can be scanned by operator. */
export const OPERATOR_STYLE: Record<Operator, { dot: string; tag: string }> = {
  jio: {
    dot: 'bg-indigo-500',
    tag: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  airtel: {
    dot: 'bg-rose-500',
    tag: 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  vi: {
    dot: 'bg-amber-500',
    tag: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  bsnl: {
    dot: 'bg-teal-500',
    tag: 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
  },
}
