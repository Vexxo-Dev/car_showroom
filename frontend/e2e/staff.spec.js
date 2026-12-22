// File path: frontend/e2e/staff.spec.js
// System tests for staff tasks that the demonstration scenario (demo.spec.js) does not cover.
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/staff/login')
  await page.getByLabel('Username').fill('staff')
  await page.getByLabel('Password').fill('Staff@12345')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
})

test('showroom staff cannot reach staff management', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'Staff & roles' })).toHaveCount(0)
  await page.goto('/staff/users')
  await expect(page.getByText('Access denied')).toBeVisible()
  expect((await page.request.get('/api/staff/')).status()).toBe(403)
})

test('archiving hides a car from the website and restoring brings it back', async ({ page }) => {
  const { results } = await (await page.request.get('/api/public/vehicles/?q=CX-5')).json()
  const publicUrl = `/api/public/vehicles/${results[0].id}/`
  await page.goto(`/staff/vehicles/${results[0].id}`)
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByText('Vehicle archived.')).toBeVisible()
  expect((await page.request.get(publicUrl)).status()).toBe(404)
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('Vehicle restored to available.')).toBeVisible()
  expect((await page.request.get(publicUrl)).status()).toBe(200)
})

test('an enquiry is closed and the change survives a reload', async ({ page }) => {
  await page.goto('/staff/enquiries')
  await page.getByRole('row', { name: /Nour Ibrahim|Omar Khaled|Sara Mahmoud/ }).getByRole('link').first().click()
  await page.getByLabel('Internal notes').fill('Called the customer.')
  await page.getByRole('button', { name: 'Close enquiry' }).click()
  await expect(page.getByText('Enquiry updated.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Status')).toHaveValue('CLOSED')
  await expect(page.getByLabel('Internal notes')).toHaveValue('Called the customer.')
})

test('the sales report downloads as CSV', async ({ page }) => {
  await page.goto('/staff/reports')
  const started = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const file = await started
  expect(file.suggestedFilename()).toMatch(/^sales_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/)
  const text = await readFile(await file.path(), 'utf8')
  expect(text).toContain('Sale ID,Sale date,Vehicle,Customer,Staff,Final price')
  expect(text).toMatch(/Total sales,\d+/)
})
