import { test, expect } from '@playwright/test'

test('opening the dashboard without a session leads to login', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ status: 401 }))
  await page.goto('/')
  await expect(page).toHaveURL(/\/login-register$/)
  await expect(page.getByRole('heading', { name: 'Schön, dich zu sehen' })).toBeVisible()
})
