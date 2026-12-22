// File path: frontend/e2e/accessibility.spec.js
// TC-14 / NFR-10: automated WCAG 2 A and AA checks (axe) and keyboard use.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const scan = async (page) => {
  await page.waitForLoadState('networkidle')
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
}

for (const path of ['/', '/cars', '/cars/20', '/contact', '/staff/login']) {
  test(`no accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path)
    expect(await scan(page)).toEqual([])
  })
}

test.describe('staff pages', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/staff/login')
    await page.getByLabel('Username').fill('admin')
    await page.getByLabel('Password').fill('Admin@12345')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
  })

  for (const path of ['/staff', '/staff/vehicles', '/staff/vehicles/new', '/staff/enquiries', '/staff/test-drives',
    '/staff/customers', '/staff/sales', '/staff/sales?new=1', '/staff/reports', '/staff/users', '/staff/profile']) {
    test(`no accessibility violations on ${path}`, async ({ page }) => {
      await page.goto(path)
      expect(await scan(page)).toEqual([])
    })
  }
})

test('the skip link and the login form work with the keyboard only', async ({ page }) => {
  await page.goto('/cars')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.goto('/staff/login')
  await expect(page.getByLabel('Username')).toBeFocused()
  await page.keyboard.type('admin')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Admin@12345')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
})
