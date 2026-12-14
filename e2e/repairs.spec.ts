import { expect, test, type Page } from '@playwright/test'

const newItem = async (page: Page, model: string, cost: string): Promise<void> => {
  await page.goto('./repairs/items')
  await page.getByRole('button', { name: 'Nowy przedmiot' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Producent' }).fill('Sony')
  await dialog.getByRole('combobox', { name: 'Model' }).fill(model)
  await dialog.getByLabel('Koszt zakupu').fill(cost)
  await dialog.getByRole('button', { name: 'Dodaj przedmiot' }).click()
  await expect(page.getByRole('heading', { name: model })).toBeVisible()
}

const moveTo = async (page: Page, status: string): Promise<void> => {
  await page.getByRole('button', { name: 'Przenieś do…' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: status, exact: true }).click()
}

test('takes an item from purchase to a profitable sale', async ({ page }) => {
  await newItem(page, 'PS2 Slim', '80')
  await expect(page.locator('.code-badge-large')).toHaveText('C0001')

  await moveTo(page, 'Odebrane')
  await page.getByRole('dialog').getByRole('button', { name: 'Przenieś' }).click()

  await moveTo(page, 'Zdiagnozowane')
  let dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Usterka 1' }).fill('Napęd nie czyta płyt')
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click()

  await moveTo(page, 'Naprawione')
  dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Kup nową część' }).click()
  await dialog.getByRole('combobox', { name: 'Część' }).fill('Laser KHS-400C')
  await dialog.getByLabel('Cena za sztukę').fill('45')
  await dialog.getByLabel('Kupiono').fill('3')
  await dialog.getByLabel('Użyto tutaj').fill('1')
  await dialog.getByRole('button', { name: 'Przenieś' }).click()
  await expect(page.locator('.detail-parts')).toContainText('Laser KHS-400C')

  await moveTo(page, 'Wystawione')
  dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Platforma sprzedaży' }).fill('OLX')
  await dialog.getByLabel('Cena wystawienia').fill('250')
  await dialog.getByRole('button', { name: 'Przenieś' }).click()

  await moveTo(page, 'Sprzedane')
  dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Cena końcowa')).toHaveValue('250')
  await dialog.getByLabel('Opłaty i wysyłka').fill('10')
  await dialog.getByRole('button', { name: 'Przenieś' }).click()
  await expect(page.locator('.profit-panel .metric-gain')).toContainText('115,00')

  await page.getByRole('link', { name: 'Sprzedane', exact: true }).click()
  await expect(page.locator('.sold-table .profit-badge.gain')).toContainText('115,00')

  await page.getByRole('link', { name: 'Magazyn części' }).click()
  await expect(page.locator('.stock-table .stock-remaining')).toHaveText('2')

  await page.getByRole('link', { name: 'Przegląd' }).click()
  await expect(page.locator('.stat-card').filter({ hasText: /^Wydane/ })).toContainText('215,00')
  await expect(page.locator('.stat-card').filter({ hasText: /^Przychód/ })).toContainText('240,00')
})

test('tracks a parts donor sold piece by piece and blocks deleting it', async ({ page }) => {
  await newItem(page, 'Wii na części', '60')
  await page.getByRole('button', { name: 'Wydziel przedmiot…' }).first().click()
  let dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Model' }).fill('Napęd DVD')
  await dialog.getByRole('button', { name: 'Wydziel i dodaj kolejny' }).click()
  await expect(dialog.locator('.success-banner')).toContainText('P0002 · Napęd DVD')
  await dialog.getByRole('combobox', { name: 'Model' }).fill('Zasilacz')
  await dialog.getByRole('button', { name: 'Wydziel', exact: true }).click()
  await expect(page.locator('.repair-detail .page-lead .status-pill')).toHaveText('Rozdzielone')
  await expect(page.locator('.child-list li')).toHaveCount(2)

  page.once('dialog', (confirm) => void confirm.accept())
  await page.getByRole('button', { name: 'Usuń' }).click()
  await expect(page.getByRole('alert')).toContainText('Ten zakup ma jeszcze wydzielone przedmioty.')

  await page.locator('.child-list').getByRole('link', { name: /Napęd DVD/ }).click()
  await moveTo(page, 'Sprzedane')
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Cena końcowa').fill('50')
  await dialog.getByRole('button', { name: 'Przenieś' }).click()

  await page.getByRole('link', { name: 'Sprzedane', exact: true }).click()
  const row = page.locator('.sold-table .repair-table-row').filter({ hasText: 'C0001' })
  await expect(row.locator('.profit-badge.loss')).toContainText('10,00')
  await expect(row).toContainText('w toku')
})

test('moves a card on the board by dragging it and finds items by code', async ({ page }) => {
  await page.goto('./settings/data')
  await page.getByRole('button', { name: 'Załaduj demo serwisu' }).click()
  await page.getByRole('link', { name: 'Serwis Konsol' }).click()
  await page.getByRole('link', { name: 'Tablica' }).click()

  const card = page.locator('.repair-card').filter({ hasText: 'Game Boy Color' })
  const target = page.locator('.board-column.status-received')
  const from = await card.boundingBox()
  const to = await target.boundingBox()
  if (!from || !to) throw new Error('Board is not visible')
  await page.mouse.move(from.x + 20, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 40, from.y + 30, { steps: 5 })
  await page.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 15 })
  await page.mouse.up()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Odebrane')
  await dialog.getByRole('button', { name: 'Przenieś' }).click()
  await expect(target.locator('.repair-card').filter({ hasText: 'Game Boy Color' })).toBeVisible()

  const title = page.locator('.repair-card').filter({ hasText: 'Xbox 360 wireless controller' }).locator('.repair-card-title')
  const diagnosed = page.locator('.board-column.status-diagnosed')
  const grab = await title.boundingBox()
  const drop = await diagnosed.boundingBox()
  if (!grab || !drop) throw new Error('Board is not visible')
  await page.mouse.move(grab.x + 10, grab.y + 8)
  await page.mouse.down()
  await page.mouse.move(grab.x + 30, grab.y + 20, { steps: 5 })
  await page.mouse.move(drop.x + drop.width / 2, drop.y + 120, { steps: 15 })
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toContainText('Zdiagnozowane')
  await expect(page).toHaveURL(/\/repairs\/board$/)
  await page.getByRole('dialog').getByRole('button', { name: 'Anuluj' }).click()

  const code = await page.locator('.repair-card').filter({ hasText: 'Mega Drive II' }).locator('.code-badge').innerText()
  await page.getByLabel('Znajdź kod…').fill(code.toLowerCase())
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Mega Drive II' })).toBeVisible()
})
