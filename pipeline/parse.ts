// Reading operators' free-text plan details, shared by every operator's normaliser.

/** "1.5 GB", "500MB" → gigabytes; null when there's no amount. */
export function gigabytes(text: string): number | null {
  const m = text.match(/([\d.]+)\s*(GB|MB)/i)
  if (!m) return null
  const n = Number(m[1])
  return m[2].toUpperCase() === 'MB' ? n / 1024 : n
}

/** "28 Days", "3 Years" → days; null for hours or no validity (BSNL sends 0 for packs without one). */
export function parseValidityDays(text: string): number | null {
  const t = text.toLowerCase()
  // A calendar month runs to the same date next month; 30 days is the fair comparison.
  if (t.includes('calendar month')) return 30
  const m = t.match(/(\d+)\s*(day|month|year)/)
  if (!m) return null
  return Number(m[1]) * { day: 1, month: 30, year: 365 }[m[2] as 'day' | 'month' | 'year'] || null
}
