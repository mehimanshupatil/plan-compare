// Every operator's change log, data/history/<operator>.json, read at build time.
import { type ChangeEvent, History } from './history.ts'

const files = import.meta.glob<unknown>('../../data/history/*.json', {
  eager: true,
  import: 'default',
})

/** All operators' events, newest first. */
export function loadHistory(): ChangeEvent[] {
  return Object.values(files)
    .flatMap((f) => History.parse(f).events)
    .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt))
}
