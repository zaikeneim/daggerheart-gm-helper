import { expect, test, type Locator, type Page } from '@playwright/test'

type Source = 'primary' | 'spell' | 'form' | 'companion'
async function seed(page: Page, options: { source?: Source; scars?: number; otherFrame?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ source = 'primary', scars = 3, otherFrame = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' }
    const pc = { ...base, id: 'p', name: 'PG inventato', classId: source === 'companion' ? 'ranger' : source === 'form' ? 'druid' : 'sorcerer', subclass: source === 'companion' ? 'Ferale' : 'Potere Primordiale', subclassStage: 'foundation', level: 1, proficiency: 1, coreRules: 'manual', hope: 2, scars, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, traits: { ...base.traits, agility: 3, knowledge: 3 }, spellcastTrait: 'knowledge', dead: false, unconscious: false, hf: {}, classState: {}, effects: [], resources: [], domainCards: [], advancements: [], primaryWeapon: weapon, secondaryWeapon: null, beastform: source === 'form' ? { name: 'Forma inventata', formIds: ['f'], tier: 1, kind: 'standard', traitBonuses: { agility: 1 }, evasion: 1, attack: { range: 'Melee', trait: 'agility', damage: 'd8', damageType: 'phy' }, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: false, since: 1 } : null, companion: source === 'companion' ? { name: 'Compagno inventato', species: 'Creatura inventata', experiences: [], attack: 'Attacco inventato', damageType: 'phy', stressMarked: 0, upgrades: [], viciousDie: 0, away: false } : null, notes: 'GM_ONLY Cicatrici' }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs: [pc], campaign, combat: null, fear: 4, lastRoll: null, log: [] })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'fear', 'combat', 'lastRoll', 'log'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function register(d: Locator, source: Source = 'primary', crit = false) {
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption(source === 'spell' ? '' : source === 'form' ? 'beastform' : source)
  if (source === 'spell') { await d.getByRole('checkbox', { name: /^Tiro da incantatore/ }).check(); await d.getByLabel('Danni dell’incantesimo', { exact: true }).fill('d8+2') }
  await d.getByLabel('Difficoltà', { exact: true }).fill('5')
  await d.getByLabel('Dado Speranza', { exact: true }).fill(crit ? '6' : '10')
  await d.getByLabel('Dado Paura', { exact: true }).fill(crit ? '6' : '2')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
const damageButton = (d: Locator) => d.getByRole('button', { name: /^Tira danni/ })
const scarCheckbox = (d: Locator) => d.getByRole('checkbox', { name: 'Aggiungi le Cicatrici del PG, non incluse nell’espressione', exact: true })

for (const source of ['primary', 'spell', 'form'] as const) for (const crit of [false, true]) test(`${source}, critico ${crit}: bonus fisso una volta anche ripetendo il tiro danni`, async ({ page }) => {
  const d = await seed(page, { source }); await register(d, source, crit)
  const before = await read(page); await page.evaluate(() => { Math.random = () => 0 })
  const expected = (source === 'form' ? 4 : 6) + (crit ? 8 : 0)
  for (let i = 0; i < 2; i++) {
    await damageButton(d).click()
    await expect(d.getByRole('status').filter({ has: page.locator('.total', { hasText: new RegExp(`^${expected}$`) }) })).toBeVisible()
    await expect(d.getByText(/La Forza dell’Odio: \+3 dalle Cicatrici già incluso/)).toBeVisible()
    const after = await read(page); expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear); expect(after.lastRoll).toEqual(before.lastRoll)
  }
})

test('il danno del compagno non usa le Cicatrici del Ranger; altri modelli conservano il danno ordinario', async ({ page }) => {
  let d = await seed(page, { source: 'companion' }); await register(d, 'companion'); await page.evaluate(() => { Math.random = () => 0 }); await damageButton(d).click()
  await expect(d.getByText(/La Forza dell’Odio:/)).toHaveCount(0)
  await d.getByLabel('Chiudi', { exact: true }).click()
  d = await seed(page, { otherFrame: true }); await register(d); await page.evaluate(() => { Math.random = () => 0 }); await damageButton(d).click()
  await expect(d.getByRole('status').filter({ has: page.locator('.total', { hasText: /^3$/ }) })).toBeVisible()
  await expect(d.getByText(/La Forza dell’Odio:/)).toHaveCount(0)
})

test('calcolo manuale esplicito: ripetizione senza accumulo, totale già comprensivo senza seconda aggiunta', async ({ page, context }, info) => {
  const d = await seed(page); await d.getByRole('button', { name: 'Danni', exact: true }).click()
  await d.getByLabel('Espressione danni', { exact: true }).fill('4')
  const before = await read(page)
  await scarCheckbox(d).check(); await damageButton(d).click()
  await expect(d.getByRole('alert')).toContainText('Scegli il PG'); expect(await read(page)).toEqual(before)
  await d.getByRole('combobox', { name: 'PG che infligge i danni', exact: true }).selectOption('p')
  for (let i = 0; i < 2; i++) { await damageButton(d).click(); await expect(d.getByRole('status').locator('.total')).toHaveText('7') }
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`scars-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await scarCheckbox(d).uncheck(); await d.getByLabel('Espressione danni', { exact: true }).fill('7'); await damageButton(d).click()
  await expect(d.getByRole('status').locator('.total')).toHaveText('7'); await expect(d.getByText(/La Forza dell’Odio:/)).toHaveCount(0)
  const after = await read(page); expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear)
  await page.reload(); expect(await read(page)).toEqual(after)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Cicatrici non valide bloccano il danno automatico prima di costi e dadi', async ({ page }) => {
  const d = await seed(page, { scars: 7 }); await register(d)
  const before = await read(page); await damageButton(d).click()
  await expect(d.getByRole('alert')).toContainText('correggi le Cicatrici'); expect(await read(page)).toEqual(before)
})

for (const mode of ['attack', 'manual'] as const) test(`salvataggio concorrente blocca il danno ${mode}`, async ({ page }) => {
  const d = await seed(page)
  if (mode === 'attack') await register(d)
  else { await d.getByRole('button', { name: 'Danni', exact: true }).click(); await scarCheckbox(d).check(); await d.getByRole('combobox', { name: 'PG che infligge i danni', exact: true }).selectOption('p') }
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].scars = 2; localStorage.setItem(k, JSON.stringify(pcs)) })
  const before = await read(page); await damageButton(d).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})
