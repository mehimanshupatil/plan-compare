import { expect, type Page, test } from '@playwright/test'

const cards = (page: Page) => page.getByRole('article')
/** The circle's own plans have replaced the national ones the page starts with. */
const circleLoaded = (page: Page) => expect(page.getByText(/Airtel, Vi ·/)).toBeVisible()
const prices = async (page: Page) =>
  (await cards(page).getByRole('heading').allInnerTexts()).map((t) =>
    Number(t.match(/₹([\d,]+)/)?.[1].replace(/,/g, '')),
  )

test('Best picks loads and hands over to All plans', async ({ page }) => {
  await page.goto('./?circle=dl')
  await circleLoaded(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How much data, for how long?')
  await page
    .getByRole('button', { name: /^See all \d+ plans with 2 GB\/day, 1 month/ })
    .first()
    .click()
  await expect(page).toHaveURL(/view=all/)
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('2 GB/day')
  await expect(cards(page).first()).toBeVisible()
})

test('a filter narrows the list and the URL keeps it', async ({ page }) => {
  await page.goto('./?circle=dl&view=all')
  await circleLoaded(page)
  await expect(cards(page).first()).toBeVisible()
  const all = await cards(page).count()
  expect(all).toBeGreaterThan(10)

  await page.getByRole('button', { name: 'Unlimited 5G', pressed: false }).first().click()
  await expect(page).toHaveURL(/5g=true/)
  const narrowed = await cards(page).count()
  expect(narrowed).toBeGreaterThan(0)
  expect(narrowed).toBeLessThan(all)

  await page.reload()
  await expect(cards(page)).toHaveCount(narrowed)
})

test('sorting changes the order', async ({ page }) => {
  await page.goto('./?circle=dl&view=all')
  await circleLoaded(page)
  await expect(cards(page).first()).toBeVisible()
  await page.getByLabel('Sort by').selectOption('price')
  await expect(page).toHaveURL(/sort=price/)
  const byPrice = await prices(page)
  expect(byPrice).toEqual([...byPrice].sort((a, b) => a - b))

  await page.getByLabel('Sort by').selectOption('perDay')
  expect(await prices(page)).not.toEqual(byPrice)
})

test('filters that match nothing offer to clear them', async ({ page }) => {
  await page.goto('./?circle=dl&view=all&min=99999')
  await expect(page.getByText('No plans match these filters')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(cards(page).first()).toBeVisible()
})

test('no horizontal scroll', async ({ page }) => {
  for (const view of ['picks', 'all']) {
    await page.goto(`./?circle=dl&view=${view}`)
    await circleLoaded(page)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, view).toBeLessThanOrEqual(0)
  }
})

test.describe('circle', () => {
  test('first visit asks for a circle, then remembers it', async ({ page }) => {
    await page.goto('./?view=all')
    const picker = page.getByRole('dialog', { name: 'Which circle is your SIM from?' })
    await expect(picker).toBeVisible()
    // Jio's national plans are behind the prompt (hidden from the accessibility tree while it's open)
    await expect(page.locator('article').first()).toBeAttached()

    await picker.getByRole('button', { name: 'Mumbai' }).click()
    await expect(picker).toBeHidden()
    await expect(page).toHaveURL(/circle=mum/)
    await expect(cards(page).filter({ hasText: 'Airtel' }).first()).toBeVisible()

    await page.goto('./?view=all')
    await expect(page).toHaveURL(/circle=mum/)
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('a link with a circle opens it without asking', async ({ page }) => {
    await page.goto('./?circle=ap&view=all')
    await expect(page.getByRole('button', { name: /Andhra Pradesh/ })).toBeVisible()
    await expect(cards(page).filter({ hasText: 'Airtel' }).first()).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('a failed load offers a retry and keeps national plans', async ({ page }) => {
    let fail = true
    await page.route('**/plans/kl.json', (route) => (fail ? route.abort() : route.continue()))
    await page.goto('./?circle=kl&view=all')
    await expect(page.getByRole('alert')).toContainText("Couldn't load Kerala plans")
    await expect(cards(page).first()).toBeVisible()

    fail = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('alert')).toBeHidden()
    await expect(cards(page).filter({ hasText: 'Airtel' }).first()).toBeVisible()
  })
})

test('plans not checked for over a week are hidden, saying why', async ({ page }) => {
  // Far enough ahead that every operator has missed a week of fetches, whatever the data's dates
  await page.clock.setFixedTime(new Date('2100-01-10T00:00:00Z'))
  await page.goto('./?circle=kl&view=all')
  await expect(page.getByText(/Jio, Airtel, Vi and BSNL plans are hidden/)).toBeVisible()
  await expect(page.getByText('No plans to show right now')).toBeVisible()
  await expect(cards(page)).toHaveCount(0)
})

test.describe('compare', () => {
  const addButtons = (page: Page) =>
    page.getByRole('button', { name: /^Compare ₹/, pressed: false })
  const comparison = (page: Page) => page.getByRole('dialog', { name: /^Compare \d plans?$/ })

  test('picks plans, compares them, and a shared link restores it', async ({ page }) => {
    await page.goto('./?circle=dl&view=all')
    await circleLoaded(page)
    const tray = page.getByRole('region', { name: 'Compare plans' })

    await addButtons(page).first().click()
    await expect(tray).toContainText('Pick one more to compare')
    await addButtons(page).first().click()
    await addButtons(page).first().click()
    await expect(page).toHaveURL(/compare=/)

    // A fourth is refused, saying why
    await addButtons(page).first().click()
    await expect(tray.getByRole('status')).toHaveText(/up to 3 plans/)
    await expect(page.getByRole('button', { name: /^Compare ₹/, pressed: true })).toHaveCount(3)

    await tray.getByRole('button', { name: 'Compare 3 plans' }).click()
    const dialog = comparison(page)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('columnheader')).toHaveCount(3)
    await expect(dialog.getByRole('rowheader', { name: 'Cost per day' })).toBeVisible()

    // The link alone opens the same comparison
    const link = page.url()
    await page.goto('about:blank')
    await page.goto(link)
    await expect(comparison(page)).toBeVisible()
    await expect(comparison(page).getByRole('columnheader')).toHaveCount(3)

    // Removing one keeps the dialog open; Escape closes it, keeping the picks
    await comparison(page)
      .getByRole('button', { name: /^Remove/ })
      .first()
      .click()
    await expect(comparison(page).getByRole('columnheader')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(comparison(page)).toBeHidden()
    await expect(page).not.toHaveURL(/comparing/)
    await expect(page.getByRole('button', { name: /^Compare ₹/, pressed: true })).toHaveCount(2)
  })

  test('says when a plan in a link is not sold in the circle', async ({ page }) => {
    await page.goto('./?circle=dl&view=all&compare=airtel:1-00000000')
    await circleLoaded(page)
    await expect(page.getByText("1 plan in this link isn't sold in this circle")).toBeVisible()
    await page.getByRole('button', { name: 'Remove it' }).click()
    await expect(page).not.toHaveURL(/compare=/)
    await expect(page.getByRole('region', { name: 'Compare plans' })).toBeHidden()
  })
})

test.describe('changes', () => {
  test('the page explains dates and is linked from every page', async ({ page }) => {
    await page.goto('./?circle=dl')
    await page
      .getByRole('navigation', { name: 'Site' })
      .getByRole('link', { name: 'What changed' })
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What changed')
    await expect(page.getByText(/between two checks, not the exact day/)).toBeVisible()
    // Until the first scheduled run finds something, it says so
    await expect(page.getByText(/No changes yet|Found on/).first()).toBeVisible()
  })

  test('the feed is RSS', async ({ request }) => {
    const res = await request.get('./changes.xml')
    expect(res.ok()).toBe(true)
    const xml = await res.text()
    expect(xml).toMatch(/^<\?xml [^>]+\?><rss version="2.0">/)
    expect(xml).toContain('<title>Prepaid plan changes</title>')
  })
})

test.describe('plan pages', () => {
  test('a plan card links to the plan’s own page, built without client JS', async ({ page }) => {
    await page.goto('./?circle=dl&view=all')
    await circleLoaded(page)
    const card = cards(page).first()
    const price =
      ((await card.getByRole('heading').textContent()) ?? '').match(/₹[\d,]+/)?.[0] ?? ''
    await card.getByRole('heading').getByRole('link').click()

    await expect(page).toHaveURL(/\/(jio|airtel|vi|bsnl)\/\d+-[\w.-]+\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(price)
    await expect(page.getByRole('heading', { name: 'Price history' })).toBeVisible()
    await expect(page.getByRole('img', { name: /^Price history: / })).toBeAttached()
    await expect(page.getByRole('link', { name: /^Recharge on / })).toBeVisible()
    await expect(page).toHaveTitle(/prepaid plan/)
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /₹\d/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https:\/\//)
    await expect(page.locator('astro-island, script[type="module"]')).toHaveCount(0)
  })

  test('an operator page lists its plans, each linking to its page', async ({ page }) => {
    await page.goto('./airtel/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Airtel prepaid plans')
    const links = page.getByRole('main').getByRole('list').first().getByRole('link')
    expect(await links.count()).toBeGreaterThan(20)
    await links.first().click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Airtel ₹')
  })
})

test('recent changes get badges, and removed plans come back on request', async ({ page }) => {
  // No change has been recorded yet, so add some to Delhi's data as the page loads it
  const day = 24 * 60 * 60 * 1000
  const found = new Date(Date.now() - 2 * day).toISOString()
  const previous = new Date(Date.now() - 17 * day).toISOString()
  await page.route('**/plans/dl.json', async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    const [hiked, fresh] = json.plans.filter((p: { kind: string }) => p.kind === 'plan')
    json.changes = {
      [hiked.id]: {
        type: 'price',
        oldPrice: hiked.price - 20,
        detectedAt: found,
        previousFetchAt: previous,
      },
      [fresh.id]: { type: 'added', detectedAt: found, previousFetchAt: previous },
    }
    json.removed = [
      { ...hiked, id: 'airtel:gone-e2e', price: 1, removed: { from: previous, to: found } },
    ]
    await route.fulfill({ response, json })
  })

  await page.goto('./?circle=dl&view=all')
  await circleLoaded(page)
  await expect(cards(page).filter({ hasText: /Price raised from ₹[\d,]+\D+₹[\d,]+/ })).toHaveCount(
    1,
  )
  await expect(cards(page).filter({ hasText: 'New plan, added between' })).toHaveCount(1)
  await expect(cards(page).filter({ hasText: 'No longer sold' })).toHaveCount(0)

  await page.goto('./?circle=dl&view=all&removed=true')
  await circleLoaded(page)
  const gone = cards(page).filter({ hasText: 'No longer sold' })
  await expect(gone).toHaveCount(1)
  await expect(gone.getByRole('link', { name: /^Recharge/ })).toHaveCount(0)
  await expect(page.getByText(/plans, 1 removed/)).toBeVisible()

  await page.getByRole('button', { name: /Removed plans shown/ }).click()
  await expect(page).not.toHaveURL(/removed=/)
  await expect(cards(page).filter({ hasText: 'No longer sold' })).toHaveCount(0)
})
