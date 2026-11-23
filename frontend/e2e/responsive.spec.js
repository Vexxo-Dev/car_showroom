import { expect, test } from '@playwright/test'

// TC-12: key pages stay usable at phone width with no sideways scrolling.
for (const path of ['/', '/cars', '/contact', '/staff/login']) {
  test(`no horizontal scroll on ${path}`, async ({ page }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('filters open from a button on phones', async ({ page }) => {
  await page.goto('/cars')
  await page.getByRole('button', { name: /^Filters/ }).click()
  await expect(page.getByRole('button', { name: 'Apply filters' })).toBeVisible()
})
