// The full set of filters. The same fields sit in the desktop sidebar and the phone bottom sheet;
// every change goes straight to the URL, so the list behind updates as you pick.
import { Slider } from '@base-ui/react/slider'
import { Switch } from '@base-ui/react/switch'
import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { useEffect, useId, useState } from 'react'
import { APPS, DATA, type Filters, VALIDITY } from '../plans/filters.ts'
import * as format from '../plans/format.ts'
import { OPERATOR_NAMES, type Operator } from '../plans/plan.ts'

export const CHIP =
  'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 text-sm font-medium whitespace-nowrap select-none outline-offset-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-zinc-900 data-pressed:border-transparent data-pressed:bg-zinc-900 data-pressed:text-white sm:min-h-9 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:focus-visible:outline-white dark:data-pressed:bg-white dark:data-pressed:text-zinc-900'

type Props = {
  filters: Filters
  setFilters: (next: Partial<Filters>) => void
  operators: Operator[]
  priceBounds: [number, number]
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <fieldset
      aria-labelledby={id}
      className="border-t border-zinc-200 py-4 first:border-t-0 first:pt-0 dark:border-zinc-800"
    >
      <legend id={id} className="float-left mb-2 w-full text-sm font-semibold">
        {title}
      </legend>
      <div className="clear-left">{children}</div>
    </fieldset>
  )
}

function Choices<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { key: K; label: string; hint?: string }[]
  value: K[]
  onChange: (next: K[]) => void
}) {
  return (
    <ToggleGroup
      multiple
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as K[])}
      className="flex flex-wrap gap-2"
    >
      {options.map((o) => (
        <Toggle key={o.key} value={o.key} className={CHIP} title={o.hint}>
          {o.label}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}

function PriceRange({ filters, setFilters, priceBounds: [lo, hi] }: Props) {
  const committed: [number, number] = [filters.minPrice ?? lo, filters.maxPrice ?? hi]
  // Follow the thumb locally while dragging; write the URL once, when it's let go.
  const [value, setValue] = useState(committed)
  useEffect(
    () => setValue([filters.minPrice ?? lo, filters.maxPrice ?? hi]),
    [filters.minPrice, filters.maxPrice, lo, hi],
  )

  return (
    <Slider.Root
      value={value}
      min={lo}
      max={hi}
      step={1}
      largeStep={100}
      thumbAlignment="edge"
      onValueChange={(v) => setValue(v as [number, number])}
      onValueCommitted={(v) => {
        const [min, max] = v as [number, number]
        setFilters({ minPrice: min > lo ? min : null, maxPrice: max < hi ? max : null })
      }}
    >
      <output className="block text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
        {format.price(value[0])} – {format.price(value[1])}
      </output>
      <Slider.Control className="flex w-full touch-none items-center py-4 select-none">
        <Slider.Track className="h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800">
          <Slider.Indicator className="rounded-full bg-zinc-900 dark:bg-white" />
          {(['Minimum price', 'Maximum price'] as const).map((label, index) => (
            <Slider.Thumb
              key={label}
              index={index}
              aria-label={label}
              getAriaValueText={(_formatted, v) => format.price(v)}
              className="size-6 rounded-full border border-zinc-300 bg-white shadow-sm select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-zinc-900 dark:border-zinc-600 dark:bg-zinc-100 dark:has-[:focus-visible]:outline-white"
            />
          ))}
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  )
}

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Base UI's Switch renders the control inside the label
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
      {label}
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        className="relative flex h-6 w-10 shrink-0 rounded-full bg-zinc-300 p-0.5 outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 data-checked:bg-zinc-900 dark:bg-zinc-700 dark:focus-visible:outline-white dark:data-checked:bg-white"
      >
        <Switch.Thumb className="size-5 rounded-full bg-white shadow-sm transition-transform data-checked:translate-x-4 dark:bg-zinc-900" />
      </Switch.Root>
    </label>
  )
}

export function FilterFields(props: Props) {
  const { filters, setFilters, operators } = props
  return (
    <div>
      <Group title="Show">
        <ToggleGroup
          aria-label="Show plans or add-on packs"
          value={[filters.kind]}
          onValueChange={(next) => next[0] && setFilters({ kind: next[0] as Filters['kind'] })}
          className="flex flex-wrap gap-2"
        >
          <Toggle value="plan" className={CHIP}>
            Plans
          </Toggle>
          <Toggle value="addon" className={CHIP}>
            Add-on packs
          </Toggle>
        </ToggleGroup>
      </Group>
      {operators.length > 1 && (
        <Group title="Operator">
          <Choices
            label="Operator"
            options={operators.map((o) => ({ key: o, label: OPERATOR_NAMES[o] }))}
            value={filters.operators}
            onChange={(next) => setFilters({ operators: next })}
          />
        </Group>
      )}
      <Group title="Price">
        <PriceRange {...props} />
      </Group>
      <Group title="Validity">
        <Choices
          label="Validity"
          options={VALIDITY}
          value={filters.validity}
          onChange={(next) => setFilters({ validity: next })}
        />
      </Group>
      <Group title="Data per day">
        <Choices
          label="Data per day"
          options={DATA}
          value={filters.data}
          onChange={(next) => setFilters({ data: next })}
        />
      </Group>
      <Group title="Streaming apps">
        <Choices
          label="Streaming apps"
          options={APPS}
          value={filters.apps}
          onChange={(next) => setFilters({ apps: next })}
        />
      </Group>
      <Group title="Must have">
        <SwitchRow
          label="Unlimited calls"
          checked={filters.unlimitedCalls}
          onChange={(v) => setFilters({ unlimitedCalls: v })}
        />
        <SwitchRow
          label="Unlimited 5G"
          checked={filters.unlimited5G}
          onChange={(v) => setFilters({ unlimited5G: v })}
        />
      </Group>
      <Group title="Also show">
        <SwitchRow
          label="Removed plans"
          checked={filters.removed}
          onChange={(v) => setFilters({ removed: v })}
        />
      </Group>
    </div>
  )
}
