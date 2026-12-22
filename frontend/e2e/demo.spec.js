// The demonstration scenario from Section 18 of the project document, run in a real browser.
import { expect, test } from '@playwright/test'

test.describe.configure({ mode: 'serial' })

const nextWeekAt = (time) => {
  const d = new Date(Date.now() + 7 * 864e5)
  if (d.getUTCDay() === 5) d.setUTCDate(d.getUTCDate() + 1) // closed on Friday
  return `${d.toISOString().slice(0, 10)}T${time}`
}

async function signIn(page, username = 'admin', password = 'Admin@12345') {
  await page.goto('/staff/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test('visitor searches, opens a car, sends an enquiry and books a test drive', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Make or model').fill('tesla')
  await page.getByRole('button', { name: 'Search cars' }).click()
  await expect(page).toHaveURL(/\/cars\?q=tesla/)
  await expect(page.getByRole('article')).toHaveCount(1)

  await page.getByRole('article').getByRole('link', { name: /Tesla Model 3/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Tesla Model 3/)

  // Validation feedback before anything is sent (FR-16)
  await page.getByRole('button', { name: 'Send enquiry' }).click()
  await expect(page.getByText('Please enter your full name.')).toBeVisible()

  await page.getByLabel('Full name').fill('E2E Visitor')
  await page.getByRole('radio', { name: 'Email' }).check()
  await page.getByRole('textbox', { name: /^Email/ }).fill('e2e.visitor@example.com')
  await page.getByRole('button', { name: 'Send enquiry' }).click()
  await expect(page.getByText(/enquiry has been received.*Reference #\d+/)).toBeVisible()

  await page.getByRole('tab', { name: 'Book test drive' }).click()
  await page.getByLabel('Full name').fill('E2E Visitor')
  await page.getByRole('textbox', { name: /^Phone/ }).fill('+20 100 555 0000')
  await page.getByLabel(/Preferred date & time \(Cairo time\)/).fill(nextWeekAt('10:30'))
  await page.getByRole('button', { name: 'Request test drive' }).click()
  await expect(page.getByText(/pending confirmation.*Reference #\d+/)).toBeVisible()
})

test('staff pages require login and reject bad credentials', async ({ page }) => {
  await page.goto('/staff/vehicles')
  await expect(page).toHaveURL(/\/staff\/login/)
  await signIn(page, 'admin', 'wrong-password')
  await expect(page.getByRole('alert')).toHaveText('Invalid username or password.')
  // The session lives in an HttpOnly cookie that page scripts cannot read.
  expect(await page.evaluate(() => document.cookie)).not.toContain('sessionid')
})

test('staff handle the request, record a sale and the car leaves the website', async ({ page }) => {
  await signIn(page)
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()

  // Add a vehicle (FR-03)
  await page.getByRole('link', { name: '+ Add vehicle' }).click()
  await page.getByLabel('Make').fill('Skoda')
  await page.getByLabel('Model').fill('Octavia E2E')
  await page.getByLabel('Year').fill('2023')
  await page.getByLabel('Price (USD)').fill('23900')
  await page.getByLabel('Mileage (km)').fill('5000')
  await page.getByRole('button', { name: 'Add vehicle' }).click()
  await expect(page.getByRole('heading', { name: '2023 Skoda Octavia E2E' })).toBeVisible()
  const vehicleId = page.url().split('/').pop()

  // Public catalogue shows it (FR-06)
  const listed = await page.request.get(`/api/public/vehicles/${vehicleId}/`)
  expect(listed.status()).toBe(200)

  // Confirm the visitor's test drive, shown in showroom time (FR-11)
  await page.getByRole('link', { name: 'Test drives' }).click()
  await page.getByRole('row', { name: /E2E Visitor/ }).getByRole('link').first().click()
  await expect(page.getByText(/10:30/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByText('Test drive confirmed.')).toBeVisible()

  // Record a sale (FR-13) → vehicle no longer public (FR-14)
  await page.goto(`/staff/sales?new=1&vehicle=${vehicleId}`)
  await page.getByLabel('Search customers').fill('E2E Visitor')
  const option = page.getByLabel('Select customer').locator('option', { hasText: 'E2E Visitor' }).first()
  await expect(option).toBeAttached()
  await page.getByLabel('Select customer').selectOption(await option.getAttribute('value'))
  page.once('dialog', (d) => d.accept())
  await page.getByRole('dialog').getByRole('button', { name: 'Record sale' }).click()
  await expect(page.getByText(/Sale recorded/)).toBeVisible()
  const gone = await page.request.get(`/api/public/vehicles/${vehicleId}/`)
  expect(gone.status()).toBe(404)

  // Reports include the sale (FR-15)
  await page.getByRole('link', { name: 'Reports' }).click()
  await expect(page.getByRole('cell', { name: '2023 Skoda Octavia E2E' })).toBeVisible()

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/staff\/login/)
  expect((await page.request.get('/api/auth/me/')).status()).toBe(401)
})
