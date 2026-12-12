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
  await expect(page.getByText(/Jio, Airtel and Vi plans are hidden/)).toBeVisible()
  await expect(page.getByText('No plans to show right now')).toBeVisible()
  await expect(cards(page)).toHaveCount(0)
})
