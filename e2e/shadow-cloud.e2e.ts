import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const prefix = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0]
    const pc = { ...base, id: 'shade', name: 'Ombra inventata', coreRules: 'manual', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'specialization', spellcastTrait: 'finesse', level: 5, proficiency: 3,
      hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 2, hope: 3, scars: 0, dead: false, unconscious: false,
      traits: { agility: 0, strength: 0, finesse: 2, instinct: 0, presence: 0, knowledge: 0 }, classState: { cloaked: false }, hf: {}, effects: [], resources: [], domainCards: [], advancements: [],
      beastform: null, companion: null, multiclass: undefined, primaryWeapon: { id: 'blade', name: 'Lama inventata', source: 'custom', category: 'primary', tier: 2, trait: 'Finesse', range: 'Melee', damage: 'd8+1', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null, armor: null, inventoryWeapons: [], notes: 'GM_ONLY identità segreta' }
    const template = { id: 'guard', name: 'Guardia inventata', source: 'custom', tier: 2, type: 'Standard', description: '', motives: '', difficulty: 12, major: 10, severe: 20, hp: 6, stress: 3, atk: 0, attackName: 'Colpo', range: 'Melee', damage: 'd6', damageType: 'phy', experiences: [], features: [] }
    const combat = { id: 'cloud-battle', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['Nord', 'Sud'].map((name, i) => ({ id: `enemy-${i}`, label: `Guardia ${name}`, template, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: 'GM_ONLY obiettivo della guardia' })) }
    const campaign = { ...JSON.parse(localStorage.getItem(prefix + 'campaign')!), frame: null, adventures: [] }
    const playerScreen = { ...JSON.parse(localStorage.getItem(prefix + 'playerScreen')!), blackout: false, sceneTitle: 'Campo pubblico', sceneText: 'Il gruppo entra nella sala.', image: 'none' }
    for (const [key, value] of Object.entries({ pcs: [pc], campaign, combat, playerScreen, fear: 3, log: [], lastRoll: null })) localStorage.setItem(prefix + key, JSON.stringify(value))
  })
  await page.goto('/#/sessione')
  await page.reload()
}

const read = (page: Page) => page.evaluate(() => {
  const prefix = 'daggerheart-gm-helper:'
  return { pc: JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0], lastRoll: JSON.parse(localStorage.getItem(prefix + 'lastRoll')!), fear: JSON.parse(localStorage.getItem(prefix + 'fear')!), combat: JSON.parse(localStorage.getItem(prefix + 'combat')!), log: JSON.parse(localStorage.getItem(prefix + 'log')!) }
})
async function dicePanel(page: Page) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('shade')
  return dice
}
async function castCloud(page: Page, hope = 11, fear = 3) {
  const dice = await dicePanel(page)
  await dice.getByRole('checkbox', { name: 'Nube di Tenebra · dichiara Incantesimo 15 prima di tirare', exact: true }).check()
  await expect(dice.getByLabel('Tratto', { exact: true })).toHaveValue('finesse')
  await expect(dice.getByLabel('Difficoltà', { exact: true })).toHaveValue('15')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(String(hope))
  await dice.getByLabel('Dado Paura', { exact: true }).fill(String(fear))
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect.poll(async () => (await read(page)).lastRoll?.declaration?.feature).toBe('shadow-cloud')
  await dice.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await page.goto('/#/pg/shade/classe')
}
async function openCloud(page: Page) {
  await page.locator('.pc-editor-main').getByRole('button', { name: 'Conferma Nube di Tenebra dal tiro…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Conferma Nube di Tenebra', exact: true })
}
const vision = (dialog: Locator) => dialog.getByRole('checkbox', { name: 'Il GM conferma l’area Ravvicinata e le visuali bloccate selezionate.', exact: true })
async function createCloud(page: Page) {
  const dialog = await openCloud(page)
  await dialog.getByRole('checkbox', { name: 'Guardia Nord', exact: true }).check()
  await vision(dialog).check()
  await dialog.getByRole('button', { name: 'Applica la nube dal tiro riuscito', exact: true }).click()
  await expect(dialog).toBeHidden()
}

const errors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const messages: string[] = []; errors.set(page, messages)
  page.on('pageerror', (error) => messages.push(error.message))
})
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))

test('Nube nativa: conferme, visuali, Undo, durata persistita e privacy sui tre desktop', async ({ page, context }, info) => {
  await seed(page)
  await page.goto('/#/pg/shade/classe')
  await expect(page.locator('.pc-editor-main').getByRole('button', { name: 'Conferma Nube di Tenebra dal tiro…', exact: true })).toBeDisabled()
  await castCloud(page)
  const settled = await read(page)
  expect(settled.lastRoll).toMatchObject({ hope: 11, fear: 3, total: 16, declaration: { pcId: 'shade', trait: 'finesse', spell: true, attack: false, difficulty: 15, resourcesApplied: true, feature: 'shadow-cloud' } })
  const dialog = await openCloud(page)
  await vision(dialog).check()
  await dialog.getByRole('checkbox', { name: 'Guardia Nord', exact: true }).check()
  await expect(vision(dialog)).not.toBeChecked()
  await expect(dialog.getByRole('button', { name: 'Applica la nube dal tiro riuscito', exact: true })).toBeDisabled()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`nube-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await vision(dialog).check()
  await dialog.getByRole('button', { name: 'Applica la nube dal tiro riuscito', exact: true }).click()
  const created = await read(page)
  expect(created.pc.shadowCloud).toMatchObject({ active: true, combatId: 'cloud-battle', blockedEnemyIds: ['enemy-0'] })
  expect(created.pc.classState.cloaked).toBe(false)
  expect(created.pc.conditions).not.toContain('hidden')
  expect(created.pc.hope).toBe(settled.pc.hope); expect(created.pc.stressMarked).toBe(settled.pc.stressMarked)
  expect(created.lastRoll).toEqual(settled.lastRoll); expect(created.fear).toBe(settled.fear)
  await page.reload()
  await page.locator('.pc-editor-main').getByRole('button', { name: 'Aggiorna visuali della nube…', exact: true }).click()
  const scope = page.getByRole('dialog', { name: 'Visibilità della Nube di Tenebra', exact: true })
  await scope.getByRole('checkbox', { name: 'Guardia Nord', exact: true }).uncheck()
  await scope.getByRole('checkbox', { name: 'Guardia Sud', exact: true }).check()
  await vision(scope).check()
  await scope.getByRole('button', { name: 'Aggiorna visuali senza un nuovo tiro', exact: true }).click()
  expect((await read(page)).pc.shadowCloud.blockedEnemyIds).toEqual(['enemy-1'])
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pc.shadowCloud.blockedEnemyIds).toEqual(['enemy-0'])
  await page.locator('.pc-editor-main').getByRole('button', { name: 'Termina Nube di Tenebra (GM)', exact: true }).click()
  expect((await read(page)).pc.shadowCloud.active).toBe(false)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pc.shadowCloud.active).toBe(true)
  await page.locator('.pc-editor-main').getByRole('button', { name: 'Termina Nube di Tenebra (GM)', exact: true }).click()
  await page.reload()
  await expect(page.locator('.pc-editor-main').getByRole('button', { name: 'Conferma Nube di Tenebra dal tiro…', exact: true })).toBeDisabled()
  expect((await read(page)).pc.shadowCloud.rollId).toBe(settled.lastRoll.declaration.id)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.getByRole('heading', { name: 'Campo pubblico', exact: true })).toBeVisible()
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('Ammantato verso:')
})

test('Attacco Furtivo dalla nube vale soltanto contro il bersaglio oscurato', async ({ page }) => {
  await seed(page); await castCloud(page); await createCloud(page)
  const dice = await dicePanel(page)
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  const target = dice.getByLabel('Bersaglio per la visuale della Nube di Tenebra', { exact: true })
  await target.selectOption('enemy-0')
  await expect(dice.getByText('Ammantato contro questo bersaglio: Attacco Furtivo già incluso.', { exact: true })).toBeVisible()
  await dice.getByLabel('Difficoltà', { exact: true }).fill('10')
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Tira danni 3d8+1+3d6', exact: true })).toBeVisible()
  await target.selectOption('enemy-1')
  await expect(dice.getByText('Nessun beneficio della nube contro questo bersaglio.', { exact: true })).toBeVisible()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Tira danni 3d8+1', exact: true })).toBeVisible()
  expect((await read(page)).pc.classState.cloaked).toBe(false)
})

test('conflitto persistito durante la conferma GM blocca la nube senza sovrascrivere dati', async ({ page }) => {
  await seed(page); await castCloud(page)
  const dialog = await openCloud(page)
  await vision(dialog).check()
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '9'))
  const before = await read(page)
  await dialog.getByRole('button', { name: 'Applica la nube dal tiro riuscito', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato')
  expect(await read(page)).toEqual(before)
})

test('annullamento e tiro fallito non creano una nube né riapplicano premi', async ({ page }) => {
  await seed(page); await castCloud(page, 7, 3)
  const settled = await read(page)
  let dialog = await openCloud(page)
  await vision(dialog).check()
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(settled)
  dialog = await openCloud(page)
  await vision(dialog).check()
  await dialog.getByRole('button', { name: 'Applica la nube dal tiro riuscito', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('non è riuscito')
  expect(await read(page)).toEqual(settled)
})
