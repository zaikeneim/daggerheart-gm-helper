import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const prefix = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0]
    const pc = { ...base, id: 'reborn', name: 'Renato inventato', coreRules: 'manual', classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'foundation', level: 5, proficiency: 3,
      hpMax: 6, hpMarked: 6, stressMax: 6, stressMarked: 2, hope: 3, scars: 1, dead: true, unconscious: false,
      hf: {}, effects: [], resources: [], advancements: [], classState: {}, companion: null, beastform: null, multiclass: undefined, notes: 'GM_ONLY patto del risveglio',
      domainCards: Array.from({ length: 3 }, (_, i) => ({ id: `owned-${i}`, card: { id: `card-${i}`, name: `Carta inventata ${i + 1}`, type: 'Spell', domain: 'Codex', level: 1, recallCost: 2, text: 'Effetto originale concordato al tavolo.', source: 'custom' }, inLoadout: true, tokens: i + 2, exhausted: true, usage: { max: 1, used: 1, refresh: 'manual', hopeCost: 0, stressCost: 0, armorCost: 0 } })) }
    const campaign = { ...JSON.parse(localStorage.getItem(prefix + 'campaign')!), adventures: [], frame: { id: 'dark-heart-of-andaluria', name: 'Andaluria originale', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] } }
    const playerScreen = { ...JSON.parse(localStorage.getItem(prefix + 'playerScreen')!), blackout: false, sceneTitle: 'Campo pubblico', sceneText: 'Il gruppo si prepara.', image: 'none' }
    const settings = { ...JSON.parse(localStorage.getItem(prefix + 'settings')!), hideHopeFear: false }
    for (const [key, value] of Object.entries({ pcs: [pc], campaign, settings, playerScreen, fear: 3, combat: null, countdowns: [], log: [], lastRoll: null })) localStorage.setItem(prefix + key, JSON.stringify(value))
  })
  await page.goto('/#/pg/reborn/scheda')
  await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const prefix = 'daggerheart-gm-helper:'
  return { pc: JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0], fear: JSON.parse(localStorage.getItem(prefix + 'fear')!), campaign: JSON.parse(localStorage.getItem(prefix + 'campaign')!), log: JSON.parse(localStorage.getItem(prefix + 'log')!) }
})
async function openRebirth(page: Page) {
  await page.getByRole('button', { name: 'Risveglio concordato del Rianimato…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Risveglio del Rianimato — Renato inventato', exact: true })
}
async function consent(dialog: Locator) {
  await dialog.getByRole('checkbox', { name: 'Il giocatore acconsente alla rinascita come Rianimato.', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Il GM e il giocatore hanno concordato il risveglio e il momento in cui avviene.', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Confermo un corpo disponibile; nessuna perdita permanente viene annullata.', exact: true }).check()
}
async function rebirth(page: Page) {
  const dialog = await openRebirth(page)
  await dialog.getByRole('combobox', { name: 'Carta da conservare in dotazione', exact: true }).selectOption('owned-1')
  await consent(dialog)
  await dialog.getByRole('button', { name: 'Conferma risveglio e dotazione 1', exact: true }).click()
  await expect(dialog).toBeHidden()
}
async function recoverTwoSlots(page: Page) {
  await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await dialog.getByRole('button', { name: 'Riposo breve (~1 ora)', exact: true }).click()
  await dialog.getByLabel('Prima mossa di Renato inventato', { exact: true }).selectOption('reanimatedLoadout')
  await dialog.getByLabel('Seconda mossa di Renato inventato', { exact: true }).selectOption('reanimatedLoadout')
  await dialog.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect.poll(async () => (await read(page)).pc.reanimatedLoadoutMax).toBe(3)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
}

const errors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const messages: string[] = []; errors.set(page, messages)
  page.on('pageerror', (error) => messages.push(error.message))
})
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))

test('risveglio concordato: tre conferme, una carta, nessuna cura, Undo e reload sui tre desktop', async ({ page, context }, info) => {
  await seed(page)
  const before = await read(page)
  let dialog = await openRebirth(page)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
  dialog = await openRebirth(page)
  const apply = dialog.getByRole('button', { name: 'Conferma risveglio e dotazione 1', exact: true })
  await expect(apply).toBeDisabled()
  await dialog.getByRole('combobox', { name: 'Carta da conservare in dotazione', exact: true }).selectOption('owned-1')
  await dialog.getByRole('checkbox', { name: 'Il giocatore acconsente alla rinascita come Rianimato.', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Il GM e il giocatore hanno concordato il risveglio e il momento in cui avviene.', exact: true }).check()
  await expect(apply).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'Confermo un corpo disponibile; nessuna perdita permanente viene annullata.', exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`risveglio-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await apply.click()
  const awakened = await read(page)
  expect(awakened.pc).toMatchObject({ dead: false, unconscious: false, reanimatedLoadoutMax: 1, hpMarked: 6, stressMarked: 2, hope: 3, scars: 1, hf: { transformation: 'reanimated' } })
  expect(awakened.pc.domainCards.map((card: { inLoadout: boolean }) => card.inLoadout)).toEqual([false, true, false])
  expect(awakened.pc.domainCards.map((card: { id: string; tokens: number; exhausted: boolean; usage: unknown }) => ({ id: card.id, tokens: card.tokens, exhausted: card.exhausted, usage: card.usage }))).toEqual(before.pc.domainCards.map((card: { id: string; tokens: number; exhausted: boolean; usage: unknown }) => ({ id: card.id, tokens: card.tokens, exhausted: card.exhausted, usage: card.usage })))
  await page.goto('/#/pg/reborn/origini')
  await expect(page.getByRole('heading', { name: 'Dotazione (1/1)', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Riserva (2)', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Richiama (−2 Stress)', exact: true }).first().click()
  const recall = page.getByRole('dialog', { name: 'Richiamo — Carta inventata 1', exact: true })
  await expect(recall.getByRole('button', { name: 'Conferma richiamo', exact: true })).toBeDisabled()
  await recall.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect((await read(page)).pc).toEqual(awakened.pc)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pc).toEqual(before.pc)
  await rebirth(page)
  await page.reload()
  expect((await read(page)).pc).toEqual(awakened.pc)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.getByRole('heading', { name: 'Campo pubblico', exact: true })).toBeVisible()
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('dotazione massima')
})

test('due mosse di riposo recuperano capacità tre senza curare né recuperare carte dalla riserva', async ({ page }) => {
  await seed(page); await rebirth(page)
  const before = await read(page)
  await recoverTwoSlots(page)
  const rested = await read(page)
  expect(rested.pc.reanimatedLoadoutMax).toBe(3)
  expect(rested.pc.hpMarked).toBe(before.pc.hpMarked)
  expect(rested.pc.stressMarked).toBe(before.pc.stressMarked)
  expect(rested.pc.domainCards).toEqual(before.pc.domainCards)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pc).toEqual(before.pc)
  expect((await read(page)).fear).toBe(before.fear)
  await recoverTwoSlots(page)
  await page.reload()
  expect((await read(page)).pc.reanimatedLoadoutMax).toBe(3)
  await page.goto('/#/pg/reborn/origini')
  await expect(page.getByRole('heading', { name: 'Dotazione (1/3)', exact: true })).toBeVisible()
})

for (const field of ['pcs', 'campaign'] as const) test(`salvataggio concorrente ${field}: nessuna rinascita o riduzione parziale`, async ({ page }) => {
  await seed(page)
  const dialog = await openRebirth(page)
  await consent(dialog)
  await page.evaluate((key) => {
    const name = `daggerheart-gm-helper:${key}`, value = JSON.parse(localStorage.getItem(name)!)
    if (key === 'pcs') value[0].hope = 4
    else value.frame.id = 'other'
    localStorage.setItem(name, JSON.stringify(value))
  }, field)
  const before = await read(page)
  await dialog.getByRole('button', { name: 'Conferma risveglio e dotazione 1', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato')
  expect(await read(page)).toEqual(before)
})
