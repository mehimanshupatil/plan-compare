// Everything that shapes the view lives in the URL, so reloading or sharing a link shows the same plans.
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
  useQueryStates,
} from 'nuqs'
import { APPS, DATA, type Filters, SORTS, VALIDITY } from '../plans/filters.ts'
import { Operator } from '../plans/plan.ts'

const listOf = <const T extends string>(values: readonly T[]) =>
  parseAsArrayOf(parseAsStringLiteral(values)).withDefault([])

const filterParsers = {
  operators: listOf(Operator.options),
  minPrice: parseAsInteger,
  maxPrice: parseAsInteger,
  validity: listOf(VALIDITY.map((v) => v.key)),
  data: listOf(DATA.map((d) => d.key)),
  apps: listOf(APPS.map((a) => a.key)),
  unlimitedCalls: parseAsBoolean.withDefault(false),
  unlimited5G: parseAsBoolean.withDefault(false),
  kind: parseAsStringLiteral(['plan', 'addon'] as const).withDefault('plan'),
  removed: parseAsBoolean.withDefault(false),
}

// Short, readable keys: ?op=jio,airtel&validity=1m&data=2&5g=true
const urlKeys = {
  operators: 'op',
  minPrice: 'min',
  maxPrice: 'max',
  unlimitedCalls: 'calls',
  unlimited5G: '5g',
  kind: 'type',
}

export function useFilters(): [Filters, (next: Partial<Filters> | null) => void] {
  const [filters, set] = useQueryStates(filterParsers, { urlKeys })
  return [filters, (next) => void set(next)]
}

export const useSort = () =>
  useQueryState('sort', parseAsStringLiteral(SORTS.map((s) => s.key)).withDefault('perDay'))

/** Plans picked to compare, by id: ?compare=jio:1007160,airtel:299-02bf6046 */
export const useCompareIds = () =>
  useQueryState('compare', parseAsArrayOf(parseAsString).withDefault([]))

/** Whether the comparison is open, so a shared link opens straight to it and Back closes it. */
export const useCompareOpen = () =>
  useQueryState('comparing', parseAsBoolean.withDefault(false).withOptions({ history: 'push' }))

/** Switching views is a step people go back from, so it gets its own history entry. */
export const useView = () =>
  useQueryState(
    'view',
    parseAsStringLiteral(['picks', 'all'] as const)
      .withDefault('picks')
      .withOptions({ history: 'push' }),
  )
