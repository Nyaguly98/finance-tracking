import { expect, test, type Page } from '@playwright/test'

type Entry = Record<string, unknown> & { id: string }

/** Logs in and serves /api/transactions from memory. */
async function mockApi(page: Page, initial: Entry[] = []) {
  const entries = [...initial]
  let next = 1
  await page.route(/\/api\/auth\/(session|activity)$/, (route) =>
    route.fulfill({ status: 204, headers: { 'X-Session-Remaining-Ms': '1800000' } }),
  )
  await page.route('**/api/transactions**', async (route) => {
    const request = route.request()
    const id = new URL(request.url()).pathname.split('/')[3]
    if (request.method() === 'GET') return route.fulfill({ json: entries })
    if (request.method() === 'POST') {
      const entry = { ...request.postDataJSON(), id: String(next++).padStart(24, '0') }
      entries.push(entry)
      return route.fulfill({ status: 201, json: entry })
    }
    const index = entries.findIndex((entry) => entry.id === id)
    if (request.method() === 'PUT') {
      entries[index] = { ...request.postDataJSON(), id }
      return route.fulfill({ json: entries[index] })
    }
    entries.splice(index, 1)
    return route.fulfill({ status: 204 })
  })
  return entries
}

const spotify: Entry = {
  id: 'a'.repeat(24), type: 'expense', name: 'Spotify', amountCents: 1299, interval: 'monthly',
  startDate: '2027-01-01', endDate: null, installmentMonths: null, totalAmountCents: null,
  category: 'subscriptions', note: null,
}

test('creates an installment expense', async ({ page }) => {
  const entries = await mockApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Hinzufügen' }).click()

  const dialog = page.getByRole('dialog', { name: 'Neuer Eintrag' })
  await expect(dialog.getByRole('radio', { name: 'Ausgabe' })).toBeChecked()
  await expect(dialog.getByLabel('Intervall')).toHaveValue('once')

  await dialog.getByLabel('Name').fill('Klarna Fernseher')
  await dialog.getByLabel('Betrag').fill('49,90')
  await dialog.getByLabel('Intervall').selectOption('installment')
  await dialog.getByLabel('Kategorie').selectOption('loans')
  await dialog.getByLabel('Erste Rate').fill('2027-01-15')
  await dialog.getByLabel('Anzahl Monate').fill('12')
  await dialog.getByLabel('Gesamtsumme').fill('598,80')
  await expect(dialog.getByText('12 Raten à 49,90 € = 598,80 € · letzte Rate im Dezember 2027')).toBeVisible()
  await dialog.getByRole('button', { name: 'Speichern' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText('Klarna Fernseher')).toBeVisible()
  await expect(page.getByText('Kredite & Raten · 12 Raten ab 15.01.2027')).toBeVisible()
  expect(entries[0]).toMatchObject({
    type: 'expense', amountCents: 4990, interval: 'installment', installmentMonths: 12, totalAmountCents: 59880,
  })
})

test('switching to income changes the categories', async ({ page }) => {
  const entries = await mockApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Hinzufügen' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Einnahme').click()
  await dialog.getByLabel('Name').fill('Gehalt')
  await dialog.getByLabel('Betrag').fill('2.500')
  await dialog.getByLabel('Intervall').selectOption('monthly')
  await dialog.getByLabel('Kategorie').selectOption('salary')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('+2.500,00 €')).toBeVisible()
  expect(entries[0]).toMatchObject({ type: 'income', amountCents: 250000, category: 'salary' })
})

test('edits and deletes with the hover icons', async ({ page }) => {
  const entries = await mockApi(page, [spotify])
  await page.goto('/')
  const row = page.getByRole('listitem').filter({ hasText: 'Spotify' })
  await row.hover()
  await row.getByRole('button', { name: 'Spotify bearbeiten' }).click()
  const dialog = page.getByRole('dialog', { name: 'Eintrag bearbeiten' })
  await expect(dialog.getByLabel('Betrag')).toHaveValue('12,99')
  await dialog.getByLabel('Betrag').fill('13,99')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(row.getByText('−13,99 €')).toBeVisible()

  await row.hover()
  await row.getByRole('button', { name: 'Spotify löschen' }).click()
  await page.getByRole('dialog', { name: 'Eintrag löschen?' }).getByRole('button', { name: 'Löschen' }).click()
  await expect(row).toHaveCount(0)
  expect(entries).toHaveLength(0)
})

test.describe('touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('swipe left reveals the delete button', async ({ page }) => {
    const entries = await mockApi(page, [spotify])
    await page.goto('/')
    const content = page.getByRole('listitem').filter({ hasText: 'Spotify' }).locator('.content')
    await expect(content.getByRole('button', { name: 'Spotify löschen' })).toBeHidden()

    const box = (await content.boundingBox())!
    const y = box.y + box.height / 2
    const pointer = { pointerType: 'touch', pointerId: 1, isPrimary: true, clientY: y }
    await content.dispatchEvent('pointerdown', { ...pointer, clientX: box.x + 300 })
    for (const x of [280, 240, 200, 180]) await content.dispatchEvent('pointermove', { ...pointer, clientX: box.x + x })
    await content.dispatchEvent('pointerup', { ...pointer, clientX: box.x + 180 })

    await page.getByRole('button', { name: 'Löschen', exact: true }).click()
    await expect(page.getByText('Spotify')).toHaveCount(0)
    expect(entries).toHaveLength(0)
  })
})
