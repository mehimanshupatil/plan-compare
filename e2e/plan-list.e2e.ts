import { expect, type Page, test } from '@playwright/test'

const cards = (page: Page) => page.getByRole('article')
const prices = async (page: Page) =>
  (await cards(page).getByRole('heading').allInnerTexts()).map((t) =>
    Number(t.match(/₹([\d,]+)/)?.[1].replace(/,/g, '')),
  )

test('Best picks loads and hands over to All plans', async ({ page }) => {
  await page.goto('./')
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
  await page.goto('./?view=all')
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
  await page.goto('./?view=all')
  await expect(cards(page).first()).toBeVisible()
  await page.getByLabel('Sort by').selectOption('price')
  await expect(page).toHaveURL(/sort=price/)
  const byPrice = await prices(page)
  expect(byPrice).toEqual([...byPrice].sort((a, b) => a - b))

  await page.getByLabel('Sort by').selectOption('perDay')
  expect(await prices(page)).not.toEqual(byPrice)
})

test('filters that match nothing offer to clear them', async ({ page }) => {
  await page.goto('./?view=all&min=99999')
  await expect(page.getByText('No plans match these filters')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(cards(page).first()).toBeVisible()
})

test('no horizontal scroll', async ({ page }) => {
  for (const view of ['picks', 'all']) {
    await page.goto(`./?view=${view}`)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, view).toBeLessThanOrEqual(0)
  }
})
