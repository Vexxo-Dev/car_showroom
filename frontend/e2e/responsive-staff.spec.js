// File path: frontend/e2e/responsive-staff.spec.js
// TC-12: staff pages at phone width (runs in the "mobile" project, Pixel 7).
import { expect, test } from '@playwright/test'

// Open defect (docs/TESTING.md, section 9): test.fail() passes while the defect exists.
const KNOWN_DEFECTS = ['/staff/vehicles', '/staff/users']

test.beforeEach(async ({ page }) => {
  await page.goto('/staff/login')
  await page.getByLabel('Username').fill('admin')
  await page.getByLabel('Password').fill('Admin@12345')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
})

test('the navigation menu opens and closes on phones', async ({ page }) => {
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'Vehicles', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vehicle inventory' })).toBeVisible()
  await expect(page.locator('.sidebar-open')).toHaveCount(0)
})

for (const path of ['/staff', '/staff/vehicles', '/staff/enquiries', '/staff/customers', '/staff/sales', '/staff/reports', '/staff/users']) {
  test(`no horizontal scroll on ${path}`, async ({ page }) => {
    test.fail(KNOWN_DEFECTS.includes(path), 'D-13: the page scrolls sideways')
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
