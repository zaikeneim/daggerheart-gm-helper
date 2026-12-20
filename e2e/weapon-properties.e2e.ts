import { expect, test, type Page } from '@playwright/test'

/** Armi, scorte e testi inventati; solo i titoli delle proprietà vengono dal manuale. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, patch: Record<string, unknown>) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  return page.evaluate((patch) => {
    const k = 'daggerheart-gm-helper:pcs', base = JSON.parse(localStorage.getItem(k)!)[0]
    localStorage.setItem(k, JSON.stringify([{ ...base, name: 'Eroe inventato', coreRules: 'manual', proficiency: 1, hpMarked: 3, stressMarked: 3, effects: [], ...patch }]))
    return base.id as string
  }, patch)
}
const weapon = (feature: string) => ({ id: 'w', name: 'Bastone inventato', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 2, feature, source: 'custom' })
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])

test('Versatile: il secondo profilo cambia tratto, portata e dado del danno di questo attacco', async ({ page }) => {
  await seed(page, { primaryWeapon: weapon('Versatile: testo inventato — Presenza, Ravvicinata, d10.') })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(d.getByText('Proprietà Versatile: gestita dall’app (statistiche o capacità sul danno già tirato)', { exact: true })).toBeVisible()
  await d.getByLabel('Versatile: secondo profilo (Presenza, Ravvicinata, d10)', { exact: true }).check()
  await d.getByLabel('Difficoltà', { exact: true }).fill('5'); await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill('9'); await d.getByLabel('Dado Paura', { exact: true }).fill('2')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(d.getByRole('button', { name: /^Tira danni 1d10/ })).toBeVisible()
})

test('proprietà senza procedura: segnalata da risolvere al tavolo', async ({ page }) => {
  await seed(page, { primaryWeapon: weapon('Esplosivo: testo inventato.') })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(d.getByText('Proprietà Esplosivo: da risolvere al tavolo', { exact: true })).toBeVisible()
})

test('consumabili: alternativa scelta all’uso, condizioni come promemoria sulla scheda', async ({ page }) => {
  const id = await seed(page, { items: [
    { id: 'tonic', name: 'Tonico inventato', kind: 'consumable', quantity: 2, text: 'Libera 2 PF o 2 Stress' },
    { id: 'charm', name: 'Amuleto inventato', kind: 'consumable', quantity: 1, text: 'Quando entri in combattimento libera 1 PF' },
  ] })
  await page.goto(`/#/pg/${id}/inventario`); await page.reload()
  const tonic = page.locator('.stack.tight').filter({ has: page.getByText('Tonico inventato', { exact: true }) }).first()
  await expect(tonic.getByText('a scelta', { exact: true })).toBeVisible()
  await tonic.getByRole('button', { name: 'Usa', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Scegli l’effetto · Tonico inventato', exact: true })
  await modal.getByRole('button', { name: 'Libera 2 Stress', exact: true }).click()
  await expect.poll(async () => (await read(page)).stressMarked).toBe(1)
  let pc = await read(page)
  expect(pc.hpMarked).toBe(3); expect(pc.items.find((i: { id: string }) => i.id === 'tonic').quantity).toBe(1)
  const charm = page.locator('.stack.tight').filter({ has: page.getByText('Amuleto inventato', { exact: true }) }).first()
  await expect(charm.getByText('al tavolo', { exact: true })).toBeVisible()
  await charm.getByRole('button', { name: 'Usa', exact: true }).click()
  await expect.poll(async () => (await read(page)).effects.some((e: { name: string }) => e.name === 'Da risolvere: Amuleto inventato')).toBe(true)
  pc = await read(page)
  expect(pc.hpMarked).toBe(3)
})
