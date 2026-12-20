import { expect, test, type Locator, type Page } from '@playwright/test'

/** Personaggi e trasformazioni inventati; Dualità al tavolo per esiti certi. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, first: Record<string, unknown>, second: Record<string, unknown> = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ first, second }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const traits = { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }
    const a = { ...base, id: 'a', name: 'Eroe trasformato', traits, hope: 5, stressMax: 6, stressMarked: 0, coreRules: 'manual', hf: { ...base.hf, ...first } }
    const b = { ...base, id: 'b', name: 'Compagno inventato', traits, hope: 5, stressMax: 6, stressMarked: 0, coreRules: 'manual', ...second }
    localStorage.setItem(`${k}pcs`, JSON.stringify([a, b])); localStorage.setItem(`${k}fear`, '2')
  }, { first, second })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  return d
}
const saved = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
const prepare = (d: Locator) => d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
const apply = (d: Locator) => d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
async function dice(d: Locator, hope1: string, fear1: string, hope2: string, fear2: string) {
  await d.getByLabel('Speranza 1', { exact: true }).fill(hope1); await d.getByLabel('Paura 1', { exact: true }).fill(fear1)
  await d.getByLabel('Speranza 2', { exact: true }).fill(hope2); await d.getByLabel('Paura 2', { exact: true }).fill(fear2)
}

test('Vampiro nel Combinato: Nutrirsi accetta la Paura d20 e consuma un gettone alla conferma', async ({ page }) => {
  const d = await seed(page, { transformation: 'vampire', feedTokens: 2 })
  await d.getByLabel('Nutrirsi 1 · 1 gettone per il Dado Paura d20 (2 rimasti)', { exact: true }).check()
  await dice(d, '9', '18', '3', '4')
  await prepare(d)
  await expect(d.getByText(/Leader: \d+ · Speranza 9, Paura 18/)).toBeVisible()
  await expect(d.getByText('Eroe trasformato: 1 gettone Nutrirsi', { exact: true })).toBeVisible()
  expect((await saved(page)).pcs[0].hf.feedTokens).toBe(2)
  await apply(d)
  await expect.poll(async () => (await saved(page)).pcs[0].hf.feedTokens).toBe(1)
  await page.reload()
  expect((await saved(page)).pcs[0].hf.feedTokens).toBe(1)
})

test('Semidio nel Combinato fallito: il Fardello va scelto e aggiunge una sola Paura', async ({ page }) => {
  const d = await seed(page, { transformation: 'demigod' })
  await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('25')
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await dice(d, '3', '5', '2', '4')
  await prepare(d)
  const burden = d.getByRole('group', { name: 'Fardello della Divinità · Eroe trasformato', exact: true })
  await expect(burden).toBeVisible()
  await apply(d)
  await expect(d.getByText(/Fardello della Divinità: scegli/)).toBeVisible()
  expect((await saved(page)).fear).toBe(2)
  await burden.getByLabel('Il GM ottiene 1 Paura', { exact: true }).check()
  await apply(d)
  // con Paura il Combinato dà 2 Paure ai due attori, più il Fardello
  await expect.poll(async () => (await saved(page)).fear).toBe(5)
  const pcs = (await saved(page)).pcs
  expect(pcs.map((p: { stressMarked: number }) => p.stressMarked)).toEqual([0, 0])
})

test('Esperienze nel Combinato: il partner paga la propria e la somma solo al proprio tiro', async ({ page }) => {
  const d = await seed(page, {}, { experiences: [{ name: 'Mestiere inventato', bonus: 2 }] })
  await d.getByRole('group', { name: /Esperienze di Compagno inventato/ }).getByLabel('Mestiere inventato +2', { exact: true }).check()
  await dice(d, '8', '3', '8', '3')
  await prepare(d)
  await expect(d.getByText(/Compagno inventato: Esperienze Mestiere inventato, 1 Speranza, \+2 al proprio tiro/)).toBeVisible()
  await expect(d.getByText(/Compagno inventato: 13 · Speranza 8, Paura 3/)).toBeVisible()
  await d.getByRole('radio').nth(1).check()
  await apply(d)
  // iniziatore: 3 Speranze del Combinato, +1 con Speranza; partner: 1 Speranza per l'Esperienza, +1 con Speranza
  await expect.poll(async () => (await saved(page)).pcs.map((p: { hope: number }) => p.hope)).toEqual([3, 5])
})
