import { expect, test, type Locator, type Page } from '@playwright/test'

/** Regole aggiuntive collegate ai flussi dell'app: personaggi, carte e oggetti inventati o riconosciuti per nome. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

type Seed = { cards?: unknown[]; items?: unknown[]; weapon?: string; armor?: string; stress?: number }
async function seed(page: Page, { cards = [], items = [], weapon, armor, stress = 0 }: Seed) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ cards, items, weapon, armor, stress }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = {
      ...base, id: 'p', name: 'Eroina inventata', classId: 'wizard', subclass: 'Scuola della Conoscenza', coreRules: 'manual', level: 5, proficiency: 2, hope: 3, scars: 0,
      hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: stress, armorMarked: 0, dead: false, unconscious: false, effects: [], resources: [], items,
      traits: { agility: 2, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 1 },
      domainCards: cards.map((card, i) => ({ id: `card-${i}`, card, inLoadout: true, exhausted: false, tokens: 0 })),
      primaryWeapon: weapon ? { id: 'w', name: 'Balestra inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Far', damage: 'd8', damageType: 'phy', burden: 1, feature: weapon } : null,
      secondaryWeapon: null,
      armor: armor ? { id: 'a', name: 'Giaco inventato', source: 'custom', tier: 1, baseMajor: 5, baseSevere: 11, baseScore: 3, feature: armor } : base.armor,
    }
    for (const [key, value] of Object.entries({ pcs: [pc], combat: null, fear: 0, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, { cards, items, weapon, armor, stress })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'lastRoll', 'log'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function roll(page: Page, hope: number, fear: number, setup?: (d: Locator) => Promise<unknown>) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  if (setup) await setup(d)
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill(String(hope))
  await d.getByLabel('Dado Paura', { exact: true }).fill(String(fear))
  await d.getByRole('button', { name: /^Registra il tiro/ }).click()
  return d
}

test('Volare da «Usa carta…»: ogni tiro azione registrato consuma un gettone', async ({ page }) => {
  await seed(page, { cards: [{ id: 'raw-flight', name: 'Volare', domain: 'Arcana', level: 3, type: 'Spell', recallCost: 1, text: '', source: 'custom' }] })
  await page.goto('/#/pg/p/origini'); await page.reload()
  await page.getByRole('button', { name: 'Usa carta…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Usa Volare', exact: true })
  await dialog.getByRole('combobox', { name: /^Esito del tiro risolto al tavolo/ }).selectOption('success')
  await dialog.getByRole('checkbox', { name: /^Confermo portate/ }).check()
  await dialog.getByRole('button', { name: 'Conferma azione della carta', exact: true }).click()
  await expect(dialog.getByText(/Volare attivo · 2 gettoni/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).first().click()
  await page.goto('/#/sessione'); await page.reload()
  await roll(page, 8, 3)
  await expect.poll(async () => (await read(page)).pcs[0].coreCards.ongoing[0].tokens).toBe(1)
})

test('Usa carta: dopo una modifica da un’altra finestra ricarica e riconferma senza applicare due volte la carta', async ({ page }, info) => {
  await seed(page, { cards: [{ id: 'raw-flight', name: 'Volare', domain: 'Arcana', level: 3, type: 'Spell', recallCost: 1, text: '', source: 'custom' }] })
  await page.goto('/#/pg/p/origini'); await page.reload()
  await page.getByRole('button', { name: 'Usa carta…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Usa Volare', exact: true })
  await dialog.getByRole('combobox', { name: /^Esito del tiro risolto al tavolo/ }).selectOption('success')
  const other = await page.context().newPage()
  await other.goto('/#/sessione')
  await other.getByRole('button', { name: 'Paura 2', exact: true }).click()
  await other.close()
  const confirmation = dialog.getByRole('checkbox', { name: /^Confermo portate/ })
  await confirmation.check()
  await dialog.getByRole('button', { name: 'Conferma azione della carta', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato')
  expect((await read(page)).pcs[0].hope).toBe(3)
  await page.screenshot({ path: info.outputPath('rivedi-carta.png') })
  await dialog.getByRole('button', { name: 'Ricarica il tavolo e rivedi' }).click()
  await expect(confirmation).toBeFocused()
  await expect(confirmation).not.toBeChecked()
  await expect(dialog.getByRole('combobox', { name: /^Esito del tiro risolto al tavolo/ })).toHaveValue('success')
  await expect(dialog.getByRole('button', { name: 'Conferma azione della carta', exact: true })).toBeDisabled()
  await confirmation.check()
  await dialog.getByRole('button', { name: 'Conferma azione della carta', exact: true }).click()
  const state = await read(page)
  expect(state.pcs[0].hope).toBe(3)
  expect(state.pcs[0].coreCards.ongoing).toHaveLength(1)
  expect(state.pcs[0].coreCards.resolvedEvents.filter((event: string) => event.startsWith('action:FlightActivate:'))).toHaveLength(1)
  await expect(dialog.getByRole('button', { name: 'Conferma azione della carta', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!))).toBe(2)
})

test('Pozione del Viaggiatore: +1 al prossimo tiro di Agilità, poi l’effetto scade', async ({ page }) => {
  await seed(page, { items: [{ id: 'potion', kind: 'consumable', name: 'Pozione del Viaggiatore', text: 'Testo inventato.', quantity: 2 }] })
  await page.goto('/#/pg/p/inventario'); await page.reload()
  await expect(page.getByText('temporaneo', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Usa', exact: true }).click()
  await expect.poll(async () => (await read(page)).pcs[0].effects.map((e: { name: string }) => e.name)).toEqual(['Pozione del Viaggiatore'])
  expect((await read(page)).pcs[0].items[0].quantity).toBe(1)
  await page.goto('/#/sessione'); await page.reload()
  await roll(page, 5, 3, (d) => d.getByRole('combobox', { name: 'Tratto', exact: true }).selectOption('agility'))
  await expect.poll(async () => (await read(page)).lastRoll?.total).toBe(11)
  const after = await read(page)
  expect(after.pcs[0].effects).toEqual([])
  expect(after.log.some((l: { text: string }) => l.text.includes('Pozione del Viaggiatore'))).toBe(true)
})

test('Ricarica: controllo d6 dopo l’attacco, attacco bloccato finché non si ricarica con 1 Stress', async ({ page }) => {
  await seed(page, { weapon: 'Ricarica: testo inventato.' })
  await page.goto('/#/sessione'); await page.reload()
  const d = await roll(page, 8, 3, (dice) => dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary'))
  const reload = d.getByRole('region', { name: 'Ricarica', exact: true })
  await reload.getByRole('spinbutton', { name: 'd6 Ricarica', exact: true }).fill('1')
  await reload.getByRole('button', { name: 'Controllo Ricarica dopo l’attacco', exact: true }).click()
  await expect(reload).toContainText('da ricaricare prima del prossimo attacco')
  await d.getByLabel('Dado Speranza', { exact: true }).fill('8'); await d.getByLabel('Dado Paura', { exact: true }).fill('3')
  const before = await read(page)
  await d.getByRole('button', { name: /^Registra il tiro/ }).click()
  await expect(d.getByRole('alert').first()).toContainText('ricarica')
  expect((await read(page)).pcs).toEqual(before.pcs)
  await reload.getByRole('button', { name: 'Ricarica l’arma · 1 Stress', exact: true }).click()
  await expect(reload).toContainText('pronta')
  expect((await read(page)).pcs[0].stressMarked).toBe(1)
})

test('Foderata: 1 Stress annulla un danno Minore senza segnare PF', async ({ page }) => {
  await seed(page, { armor: 'Foderata: testo inventato.' })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Subisce danni', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Danni a Eroina inventata', exact: true })
  await dialog.getByRole('spinbutton').first().fill('6')
  await dialog.getByRole('checkbox', { name: /^Foderata: segna 1 Stress/ }).check()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => (await read(page)).pcs[0].stressMarked).toBe(1)
  expect((await read(page)).pcs[0]).toMatchObject({ hpMarked: 0, armorMarked: 0 })
})
