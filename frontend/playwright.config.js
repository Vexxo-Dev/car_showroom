import { defineConfig, devices } from '@playwright/test'

// End-to-end tests run against a throw-away database and media folder so they
// never touch your development data. Set PYTHON if `python` is not your venv's.
const python = process.env.PYTHON || '../backend/.venv/bin/python'
const env = 'DATABASE_PATH=../backend/e2e.sqlite3 MEDIA_ROOT=../backend/e2e-media PUBLIC_SUBMIT_RATE=1000/hour LOGIN_RATE=1000/minute'
const port = 8765

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /responsive/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /responsive/ },
  ],
  webServer: {
    command: [
      'npm run build',
      `rm -f ../backend/e2e.sqlite3`,
      `${env} ${python} ../backend/manage.py migrate -v0`,
      `${env} ${python} ../backend/manage.py seed_demo --reset`,
      `${env} ${python} ../backend/manage.py runserver 127.0.0.1:${port} --noreload`,
    ].join(' && '),
    url: `http://127.0.0.1:${port}/api/public/config/`,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
