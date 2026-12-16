// /changes.xml: the changes timeline as an RSS feed, newest first.
import rss from '@astrojs/rss'
import type { APIRoute } from 'astro'
import { loadHistory } from '../plans/history-data.ts'
import { circlesText, eventId, eventTitle, whenText } from '../plans/timeline.ts'

export const GET: APIRoute = (context) => {
  const base = import.meta.env.BASE_URL
  return rss({
    title: 'Prepaid plan changes',
    description:
      'Price hikes, price cuts, new and removed prepaid plans from Jio, Airtel, Vi and BSNL.',
    site: context.site ?? 'https://telecom-plans.himanshupatil.dev',
    // Links point at an event on /changes, which a trailing slash would break
    trailingSlash: false,
    items: loadHistory()
      .slice(0, 200)
      .map((e) => ({
        title: eventTitle(e),
        description: `${circlesText(e.circles)}. ${whenText(e)}.`,
        link: `${base}changes/#${eventId(e)}`,
        pubDate: new Date(e.detectedAt),
        customData: `<guid isPermaLink="false">${eventId(e)}</guid>`,
      })),
  })
}
