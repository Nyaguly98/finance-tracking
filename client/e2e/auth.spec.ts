import { expect, test } from '@playwright/test'

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'notebook', width: 1366, height: 768 },
  { name: 'screenshot', width: 1321, height: 750 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'short', width: 844, height: 600 },
]

test('login has no arrow and no dotted background', async ({ page }) => {
  await page.goto('/login-register')

  await expect(page.getByRole('button', { name: 'Anmelden', exact: true }).last()).toBeVisible()
  await expect(page.locator('.submit span')).toHaveCount(0)

  const loginSpacing = await page.evaluate(() => {
    const switchBottom = document.querySelector('.switch')?.getBoundingClientRect().bottom ?? 0
    const headerTop = document.querySelector('.form-content header')?.getBoundingClientRect().top ?? 0
    return headerTop - switchBottom
  })
  expect(loginSpacing).toBeGreaterThanOrEqual(30)

  const backgroundImage = await page.locator('.auth-page').evaluate((element) =>
    getComputedStyle(element, '::before').backgroundImage,
  )
  expect(backgroundImage).toBe('none')
})

for (const viewport of viewports) {
  test(`registration fits inside the ${viewport.name} viewport`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/login-register')
    await page.getByRole('button', { name: 'Registrieren', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Konto erstellen' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Kostenlos registrieren' })).toBeVisible()

    const layout = await page.evaluate(() => {
      const pageElement = document.querySelector<HTMLElement>('.auth-page')
      const content = document.querySelector<HTMLElement>('.form-content')
      const panel = document.querySelector<HTMLElement>('.form-panel')
      const submit = document.querySelector<HTMLElement>('.submit')
      const hint = document.querySelector<HTMLElement>('.hint')

      return {
        pageScrolls: document.documentElement.scrollHeight > window.innerHeight,
        content: content?.getBoundingClientRect().toJSON(),
        panel: panel?.getBoundingClientRect().toJSON(),
        submit: submit?.getBoundingClientRect().toJSON(),
        hint: hint?.getBoundingClientRect().toJSON(),
        page: pageElement?.getBoundingClientRect().toJSON(),
      }
    })

    expect(layout.pageScrolls).toBe(false)
    expect(layout.content?.top).toBeGreaterThanOrEqual(0)
    expect(layout.content?.top).toBeGreaterThanOrEqual(layout.panel?.top ?? 0)
    expect(layout.submit?.bottom).toBeLessThanOrEqual(layout.panel?.bottom ?? viewport.height)
    expect(layout.hint?.bottom).toBeLessThanOrEqual(layout.panel?.bottom ?? viewport.height)
    expect(layout.page?.height).toBe(viewport.height)
  })
}

test('registration requires two matching passwords', async ({ page }) => {
  await page.goto('/login')
  await page.route('**/api/auth/register', route => route.fulfill({ status: 202, json: { message: 'Prüfe dein Postfach.' } }))
  const confirmation = page.getByLabel('Passwort wiederholen')
  await expect(confirmation).toHaveCount(0)
  await page.getByRole('button', { name: 'Registrieren', exact: true }).click()
  await page.getByLabel('Name', { exact: true }).fill('Alex')
  await page.getByLabel('E-Mail-Adresse').fill('alex@example.org')
  const password = page.getByPlaceholder('Mindestens 15 Zeichen')
  await password.fill('LangesBeispiel123')
  await page.getByRole('checkbox').check()
  const submit = page.getByRole('button', { name: 'Kostenlos registrieren' })
  await submit.click()
  await expect(confirmation).toBeFocused()
  await confirmation.fill('LangesBeispiel124')
  await submit.click()
  await expect(confirmation).toHaveJSProperty('validationMessage', 'Die Passwörter stimmen nicht überein.')
  await expect(page).toHaveURL(/\/login$/)
  await password.fill('LangesBeispiel124')
  await submit.click()
  await expect(page.getByRole('status')).toHaveText('Prüfe dein Postfach.')
})


test('verification waits for a click and then offers login', async ({ page }) => {
  const token = 'a'.repeat(64)
  let requests = 0
  await page.route('**/api/auth/verify', route => {
    expect(route.request().postDataJSON()).toEqual({ token })
    requests++
    return route.fulfill({ json: { message: 'E-Mail bestätigt.' } })
  })
  await page.goto('/login-register#verify=' + token)
  await expect(page.getByRole('button', { name: 'Adresse bestätigen' })).toBeVisible()
  expect(requests).toBe(0)
  await page.getByRole('button', { name: 'Adresse bestätigen' }).click()
  await expect(page.getByRole('status')).toHaveText('E-Mail bestätigt.')
  await expect(page.getByRole('heading', { name: 'Schön, dich zu sehen' })).toBeVisible()
  expect(requests).toBe(1)
})

test('requests a reset and confirms a matching new password', async ({ page }) => {
  const email = 'alex@example.org'
  const token = 'b'.repeat(64)
  await page.route('**/api/auth/forgot-password', route => {
    expect(route.request().postDataJSON()).toEqual({ email })
    return route.fulfill({ status: 202, json: { message: 'Prüfe dein Postfach.' } })
  })
  await page.goto('/login')
  await page.getByRole('button', { name: 'Passwort vergessen?' }).click()
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByRole('button', { name: 'Rücksetzlink anfordern' }).click()
  await expect(page.getByRole('status')).toHaveText('Prüfe dein Postfach.')

  await page.goto('/login-register#reset=' + token)
  const password = 'Ein neues langes Passwort'
  await page.getByPlaceholder('Mindestens 15 Zeichen').fill(password)
  const confirmation = page.getByLabel('Passwort wiederholen')
  await confirmation.fill('Ein anderes Passwort')
  await page.getByRole('button', { name: 'Passwort speichern' }).click()
  await expect(confirmation).toHaveJSProperty('validationMessage', 'Die Passwörter stimmen nicht überein.')
  await page.route('**/api/auth/reset-password', route => {
    expect(route.request().postDataJSON()).toEqual({ token, password })
    return route.fulfill({ json: { message: 'Passwort geändert.' } })
  })
  await confirmation.fill(password)
  await page.getByRole('button', { name: 'Passwort speichern' }).click()
  await expect(page.getByRole('status')).toHaveText('Passwort geändert.')
  await expect(page.getByRole('heading', { name: 'Schön, dich zu sehen' })).toBeVisible()
})

test('shows a clear message when the server rejects the request', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({ status: 403, body: 'Forbidden' }))
  await page.goto('/login')
  await page.getByLabel('E-Mail-Adresse').fill('alex@example.org')
  await page.getByPlaceholder('Dein Passwort').fill('irgendein Passwort')
  await page.getByRole('button', { name: 'Anmelden', exact: true }).last().click()
  await expect(page.getByRole('status')).toContainText('vom Server abgelehnt')
})

test('signed-in users opening the login go to the dashboard', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ status: 204 }))
  await page.goto('/login')
  await expect(page).toHaveURL(/\/$/)
})

test('email links stay on the auth page even with a session', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ status: 204 }))
  await page.goto('/login-register#reset=' + 'c'.repeat(64))
  await expect(page.getByRole('heading', { name: 'Neues Passwort festlegen' })).toBeVisible()
  await expect(page).toHaveURL(/\/login-register$/)
})
