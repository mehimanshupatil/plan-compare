// The visitor's circle: in the URL so links carry it, and remembered on the device for next time.
import { useQuery } from '@tanstack/react-query'
import { parseAsStringLiteral, useQueryState } from 'nuqs'
import { useEffect } from 'react'
import type { CirclePlans } from '../plans/circle-plans.ts'
import { CIRCLES, type Circle } from '../plans/circles.ts'

const STORAGE_KEY = 'plan-compare:circle'
const parseCircle = parseAsStringLiteral(CIRCLES.map((c) => c.key))

// Storage can throw (private mode, blocked site data); the circle then just isn't remembered.
const remembered = (): Circle | null => {
  try {
    return parseCircle.parse(localStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    return null
  }
}
const remember = (circle: Circle) => {
  try {
    localStorage.setItem(STORAGE_KEY, circle)
  } catch {}
}

/**
 * The circle from the URL, else the remembered one. `onUnknown` runs once on load when there's
 * neither, so the page can ask.
 */
export function useCircle(onUnknown: () => void) {
  const [circle, setCircle] = useQueryState('circle', parseCircle)

  // biome-ignore lint/correctness/useExhaustiveDependencies: decide once, on load
  useEffect(() => {
    // Read the address bar directly: on the first render after hydration nuqs still reports the
    // server's empty query string.
    if (parseCircle.parse(new URLSearchParams(location.search).get('circle') ?? '')) return
    const saved = remembered()
    if (saved) void setCircle(saved)
    else onUnknown()
  }, [])

  useEffect(() => {
    if (circle) remember(circle)
  }, [circle])

  return [circle, setCircle] as const
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '')

async function fetchCirclePlans(circle: Circle): Promise<CirclePlans> {
  const response = await fetch(`${base}/plans/${circle}.json`)
  if (!response.ok) throw new Error(`plans/${circle}.json answered ${response.status}`)
  return response.json()
}

/** The circle's plans; data changes twice a month, so once loaded it isn't fetched again. */
export const useCirclePlans = (circle: Circle | null) =>
  useQuery({
    queryKey: ['plans', circle],
    queryFn: () => fetchCirclePlans(circle as Circle),
    enabled: circle != null,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  })
