// One-tap filter chips above All plans. Each sets the same filters the Filters panel does.
import { APPS, type Filters, NO_FILTERS, type SortKey } from '../plans/filters.ts'

type Preset = { key: string; label: string; filters: Partial<Filters>; sort?: SortKey }

export const PRESETS: Preset[] = [
  { key: 'all', label: 'All plans', filters: {} },
  { key: 'month', label: 'Monthly', filters: { validity: ['1m'] }, sort: 'price' },
  { key: '2gb', label: '2 GB+/day', filters: { data: ['2', '2.5', '3'] } },
  { key: 'long', label: '3 months or more', filters: { validity: ['3m', 'long', '1y'] } },
  { key: 'ott', label: 'With OTT apps', filters: { apps: APPS.map((a) => a.key) } },
  { key: '5g', label: 'Unlimited 5G', filters: { unlimited5G: true } },
  { key: 'addons', label: 'Add-on packs', filters: { kind: 'addon' } },
]

const same = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((x) => b.includes(x))
    : a === b

/** A chip is on when the filters are exactly its filters, nothing more. */
export const isPresetActive = (preset: Preset, filters: Filters) => {
  const target: Filters = { ...NO_FILTERS, ...preset.filters }
  return (Object.keys(target) as (keyof Filters)[]).every((k) => same(target[k], filters[k]))
}
