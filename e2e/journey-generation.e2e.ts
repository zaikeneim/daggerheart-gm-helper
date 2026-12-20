import { expect, test, type Page } from '@playwright/test'

const headings: Record<string, [string, number, number]> = {
  habitat: ['Habitat (d20)', 1, 20], encounters: ['Incontri (d8 + d6)', 2, 14], terrain: ['Terreno (d4)', 1, 4], rumors: ['Voci (d100)', 1, 100],
  trade: ['Esportazioni (d20)', 1, 20], peculiarities: ['Particolarità (d12)', 1, 12], crises: ['Crisi (d10)', 1, 10], motivations: ['Motivazioni (d10)', 1, 10],
  politics: ['Struttura Politica (d8)', 1, 8], size: ['Dimensione (d6)', 1, 6], population: ['Popolazione (d4)', 1, 4], names: ['Nome dell’Insediamento (d100×2)', 1, 100],
}
/** Tabelle sintetiche nel formato dell'import italiano: nessun testo del manuale. */
const mechanics = Object.entries(headings).map(([key, [title, min, max]]) => {
  const rows = Array.from({ length: max - min + 1 }, (_, i) => `${max === 100 ? String(min + i === 100 ? '00' : min + i).padStart(2, '0') : min + i} Inventato${key}${min + i}`)
  return `${title}\n\n${rows.join(' ')}\n\n`
}).join('')

async function seed(page: Page, withTables = true) {
  await page.goto('/#/pg')
  // il primo PG fa salvare lo stato iniziale, poi si sostituisce solo la campagna
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ mechanics, withTables }) => {
    const k = 'daggerheart-gm-helper:', c = JSON.parse(localStorage.getItem(k + 'campaign')!)
    c.frame = { id: 'journey-to-horizon', name: 'Modello inventato', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: withTables ? { mechanics } : {}, sessionZeroQuestions: [] }
    c.locations = []
    localStorage.setItem(k + 'campaign', JSON.stringify(c))
  }, { mechanics, withTables })
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const errors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const list: string[] = []; errors.set(page, list); page.on('pageerror', (e) => list.push(e.message)) })
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))

test('santuario: un tiro confermato alla volta, nome dai due d100 e salvataggio nei Luoghi', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Genera santuario e nome…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Genera un santuario del Cammino', exact: true })
  await d.getByRole('button', { name: 'Prepara i tiri della bozza', exact: true }).click()
  await page.evaluate(() => { Math.random = () => 0.4 })
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).locations)
  for (let i = 0; i < 9; i++) {
    await d.getByRole('checkbox', { name: 'Confermo il prossimo tiro della generazione.', exact: true }).check()
    await d.getByRole('button', { name: 'Risolvi il prossimo tiro', exact: true }).click()
  }
  await expect(d.getByText('Tutti i tiri sono risolti', { exact: false })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).locations)).toEqual(before)
  await d.getByRole('button', { name: 'Usa gli elementi come nome', exact: true }).click()
  await d.getByRole('checkbox', { name: 'Confermo questa bozza e i premi facoltativi selezionati.', exact: true }).check()
  await d.getByRole('button', { name: 'Salva luogo e premi selezionati', exact: true }).click()
  await expect(d).toHaveCount(0)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).locations)
  expect(saved).toHaveLength(1)
  expect(saved[0].name).toBe('Inventatonames41 Inventatonames41')
  expect(saved[0].markdown).toContain('Inventatotrade9')
  await page.keyboard.press('Control+z')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).locations)).toEqual([])
})

test('senza tabelle importate i comandi restano disattivati', async ({ page }) => {
  await seed(page, false)
  await expect(page.getByRole('button', { name: 'Genera regione…', exact: true })).toBeDisabled()
  await expect(page.getByText('Importa il modello italiano del Cammino', { exact: false })).toBeVisible()
})
