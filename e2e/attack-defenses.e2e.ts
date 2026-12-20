import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, kind: 'shield' | 'wizard' | 'water' | 'focus') {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((kind) => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const pc = { ...base, id: 'p', name: 'Eroe inventato', classId: kind === 'wizard' ? 'wizard' : kind === 'water' ? 'druid' : kind === 'focus' ? 'ranger' : 'sorcerer', subclass: kind === 'wizard' ? 'Scuola della Guerra' : kind === 'water' ? 'Custode degli Elementi' : kind === 'focus' ? 'Apripista' : 'Potere Elementale', subclassStage: kind === 'water' ? 'mastery' : 'specialization', hope: 3, proficiency: 2, stressMax: 3, stressMarked: 0, classState: kind === 'water' ? { channel: { element: 'water', aura: false, allies: [] } } : kind === 'focus' ? { rangerFocus: { targetId: 'a', label: 'Avversario inventato' } } : {} }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([pc]))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: '8', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    const enemy = { id: 'a', label: 'Avversario inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: kind === 'water' ? ['vulnerable'] : [], notes: '', ...(kind === 'water' ? { effects: [{ id: 'song', name: 'Canto inventato', source: 'Bardo inventato', conditions: ['vulnerable'] }] } : {}) }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [enemy] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '4')
  }, kind)
  await page.goto('/#/scontro'); await page.reload()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Avversario inventato', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Avversario inventato attacca', exact: true })
  await modal.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  return { card, modal }
}
const state = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
async function reactive(page: Page, modal: ReturnType<Page['getByRole']>, kind: string) {
  await modal.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await d.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption(`p:${kind}`)
  await d.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  return d
}

test('Scudo della Natura paga Stress e fa mancare soltanto questo attacco, non cambia Evasione permanente', async ({ page }, info) => {
  const { modal } = await seed(page, 'shield')
  await modal.getByLabel('Dado attacco', { exact: true }).fill('12'); await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: colpito · Evasione 10', { exact: true })).toBeVisible()
  const d = await reactive(page, modal, 'nature-shield')
  await d.getByLabel('D6 Scudo della Natura · vuoto per tirare nell’app', { exact: true }).fill('4')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`reazioni-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: mancato · Evasione 14', { exact: true })).toBeVisible()
  expect((await state(page)).pcs[0]).toMatchObject({ stressMarked: 1, evasionBonus: 0 })
  await expect(modal.getByRole('button', { name: 'Tira danni 8', exact: true })).toHaveCount(0)
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: colpito · Evasione 10', { exact: true })).toBeVisible()
  expect((await state(page)).combat.adversaries[0].activations).toBe(2)
})

test('Non Questa Volta ripete l’attacco condiviso, paga il Mago e ricalcola la barriera dopo il costo', async ({ page }) => {
  const { modal } = await seed(page, 'wizard')
  await modal.getByLabel('Dado attacco', { exact: true }).fill('14'); await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: colpito · Evasione 13', { exact: true })).toBeVisible()
  const d = await reactive(page, modal, 'wizard-attack')
  await d.getByLabel('Dadi attacco del rilancio · vuoto per tirare nell’app', { exact: true }).fill('12')
  await d.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: colpito · Evasione 11', { exact: true })).toBeVisible()
  const result = await state(page)
  expect(result.pcs[0].hope).toBe(0); expect(result.fear).toBe(4); expect(result.combat.adversaries[0].activations).toBe(1)
})

test('Acqua, canzone e annotazione manuale: terminare un effetto non cancella gli altri', async ({ page }) => {
  const { modal, card } = await seed(page, 'water')
  await modal.getByLabel('Dado attacco', { exact: true }).fill('18'); await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  const d = await reactive(page, modal, 'water-guard')
  await d.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  expect((await state(page)).combat.adversaries[0].effects).toHaveLength(2)
  await page.keyboard.press('Escape')
  await card.getByRole('button', { name: 'Termina Dominio di Acqua · Eroe inventato', exact: true }).click()
  await expect(card.getByRole('button', { name: 'Vulnerabile', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await card.getByRole('button', { name: 'Termina Canto inventato · Bardo inventato', exact: true }).click()
  await expect(card.getByRole('button', { name: 'Vulnerabile', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await card.getByRole('button', { name: 'Vulnerabile', exact: true }).click()
  await expect(card.getByRole('button', { name: 'Vulnerabile', exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('Predatore Furtivo aggiunge Evasione solo contro il Focus e permette la verifica manuale', async ({ page }) => {
  const { modal } = await seed(page, 'focus')
  await modal.getByLabel('Dado attacco', { exact: true }).fill('13'); await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: mancato · Evasione 14', { exact: true })).toBeVisible()
  await modal.getByText('Difese condizionali del Ranger', { exact: true }).click()
  await modal.getByLabel(/Predatore Furtivo \+2 contro il Focus/).uncheck()
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(modal.getByText('Eroe inventato: colpito · Evasione 12', { exact: true })).toBeVisible()
  expect((await state(page)).pcs[0].evasionBonus).toBe(0)
})
