import { expect, test, type Locator, type Page } from '@playwright/test'

interface Seed { unarmed?: boolean; magicalSecondary?: boolean; baseOnly?: boolean; wolf?: boolean; scars?: number; umbra?: boolean; once?: boolean }
async function open(page: Page, mode: 'tag' | 'help' | 'group' = 'tag', options: Seed = {}) {
  await page.clock.install()
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ unarmed, magicalSecondary, baseOnly, wolf, scars = 0, umbra, once }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(k + 'pcs')!)[0]
    const weapon = { id: 'invented', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' }
    const a = { ...base, id: 'a', name: 'Leader inventato', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', coreRules: 'manual', level: 8, proficiency: 3, hope: 4, scars, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 3,
      traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, effects: [], resources: [], domainCards: [], advancements: [], multiclass: undefined, beastform: null, companion: null, classState: {}, hf: {}, primaryWeapon: weapon, secondaryWeapon: null,
    }
    const b = { ...a, id: 'b', name: 'Partner inventato', scars: 0 }
    if (unarmed) Object.assign(a, { primaryWeapon: null })
    if (magicalSecondary) Object.assign(a, { secondaryWeapon: { ...weapon, id: 'second', name: 'Arma magica inventata', category: 'secondary', damageType: 'mag' }, spellcastTrait: 'knowledge' })
    if (baseOnly) Object.assign(a, { classId: 'wizard', subclass: 'Scuola della Conoscenza', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } })
    if (wolf) Object.assign(a, { hf: { transformation: 'werewolf', wolfForm: true } })
    if (once) Object.assign(a, { effects: [{ id: 'once', name: 'Bonus privato inventato', source: 'GM privato', expires: 'attack', conditions: [], modifiers: { proficiency: 1, damage: 3 } }] })
    localStorage.setItem(k + 'pcs', JSON.stringify([a, b]))
    const campaign = JSON.parse(localStorage.getItem(k + 'campaign')!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova inventata', status: 'active', pcIds: ['a', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    campaign.frame = umbra ? { id: 'the-age-of-umbra', name: 'Modello inventato', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] } : null
    localStorage.setItem(k + 'campaign', JSON.stringify(campaign))
    for (const [key, value] of Object.entries({ combat: null, fear: 3, log: [], lastRoll: null })) localStorage.setItem(k + key, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption(mode)
  await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('5')
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of mode === 'help' ? [1] : [1, 2]) {
    await d.getByLabel(`Speranza ${i}`, { exact: true }).fill('6')
    await d.getByLabel(`Paura ${i}`, { exact: true }).fill('6')
  }
  if (mode === 'help') await d.getByLabel(/Aiuto d6 · valore al tavolo/).fill('2')
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  return d
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(k + 'pcs')!), fear: Number(localStorage.getItem(k + 'fear')), log: JSON.parse(localStorage.getItem(k + 'log')!), lastRoll: JSON.parse(localStorage.getItem(k + 'lastRoll')!), combat: JSON.parse(localStorage.getItem(k + 'combat')!) }
})
const select = (d: Locator, i: number, slot = 'primary') => d.getByRole('combobox', { name: `Ebrezza della Lotta · attacco ${i}`, exact: true }).selectOption(slot)
const prepare = (d: Locator) => d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
const apply = (d: Locator) => d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

test('Combinato: critico scelto del partner, premi per entrambi e Competenza congelata prima delle scadenze', async ({ page }, info) => {
  const d = await open(page, 'tag', { once: true }), before = await read(page)
  await select(d, 1); await select(d, 2)
  await d.getByLabel('Speranza 1', { exact: true }).fill('10'); await d.getByLabel('Paura 1', { exact: true }).fill('2')
  await prepare(d); expect(await read(page)).toEqual(before)
  await d.getByRole('radio').nth(1).check(); expect(await read(page)).toEqual(before)
  await apply(d)
  const saved = await read(page)
  expect(saved.pcs.map((p: { hope: number; stressMarked: number; proficiency: number }) => [p.hope, p.stressMarked, p.proficiency])).toEqual([[3, 1, 3], [6, 1, 3]])
  expect(saved.pcs[0].effects).toEqual([])
  await expect(d.getByLabel('Danni partecipante 1', { exact: true })).toHaveValue('5d8+5')
  await expect(d.getByLabel('Danni partecipante 1', { exact: true })).toHaveAttribute('readonly', '')
  await expect(d.getByLabel('Danni partecipante 2', { exact: true })).toHaveValue('4d8+2')
  await d.getByLabel('Dadi e bonus extra partecipante 1', { exact: true }).fill('d6+1')
  await page.evaluate(() => { Math.random = () => 0 })
  await d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()
  await expect(d.getByText('96 danni fisici', { exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()
  expect(await read(page)).toEqual(saved)
  await page.clock.fastForward(20_000)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    const section = d.locator('section').filter({ has: page.getByRole('heading', { name: 'Danno combinato', exact: true }) })
    await section.screenshot({ path: info.outputPath(`ebrezza-cooperativa-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await expect(d.getByRole('button', { name: 'Esito applicato una sola volta', exact: true })).toBeDisabled()
  await d.getByLabel('Chiudi', { exact: true }).click()
  await page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }).getByLabel('Chiudi', { exact: true }).click()
  await page.keyboard.press('Control+z')
  expect((await read(page)).pcs).toEqual(before.pcs)
  await page.reload(); expect((await read(page)).pcs).toEqual(before.pcs)
  const publicPage = await page.context().newPage()
  await publicPage.goto('/?schermo=giocatori')
  await expect(publicPage.locator('body')).toContainText(/Paura\s*3/)
  await expect(publicPage.locator('body')).not.toContainText('GM privato')
  await expect(publicPage.locator('body')).not.toContainText('Ebrezza della Lotta')
})

test('critico scartato: niente premi aggiuntivi e basi manuali disponibili', async ({ page }) => {
  const d = await open(page)
  await select(d, 1); await select(d, 2)
  await d.getByLabel('Speranza 2', { exact: true }).fill('10'); await d.getByLabel('Paura 2', { exact: true }).fill('2')
  await prepare(d); await d.getByRole('radio').nth(1).check(); await apply(d)
  expect((await read(page)).pcs.map((p: { hope: number; stressMarked: number }) => [p.hope, p.stressMarked])).toEqual([[2, 3], [5, 3]])
  await expect(d.getByLabel('Danni partecipante 1', { exact: true })).toBeEditable()
  await expect(d.getByLabel('Dadi e bonus extra partecipante 1', { exact: true })).toHaveCount(0)
})

for (const mode of ['help', 'group'] as const) test(`${mode}: solo il leader attacca, premi e danni del Colpo con entrambi i gruppi di dadi`, async ({ page }) => {
  const d = await open(page, mode, { unarmed: true })
  await select(d, 1, 'brawler')
  await expect(d.getByRole('combobox', { name: 'Ebrezza della Lotta · attacco 2', exact: true })).toHaveCount(0)
  await prepare(d); await apply(d)
  expect((await read(page)).pcs.map((p: { hope: number; stressMarked: number }) => [p.hope, p.stressMarked])).toEqual([[6, 1], [mode === 'help' ? 3 : 4, 3]])
  await expect(d.getByLabel('Danni partecipante 1', { exact: true })).toHaveValue('4d8+4d6')
  await page.evaluate(() => { Math.random = () => 0 })
  const saved = await read(page)
  await d.getByRole('button', { name: 'Tira i danni dell’attacco', exact: true }).click()
  await expect(d.getByText('64 danni fisici', { exact: true })).toBeVisible()
  expect(await read(page)).toEqual(saved)
})

test('arma magica secondaria: base propria, Cicatrici una volta e nessun dado extra moltiplicato', async ({ page }) => {
  const d = await open(page, 'help', { magicalSecondary: true, scars: 2, umbra: true })
  await select(d, 1, 'secondary'); await prepare(d); await apply(d)
  await expect(d.getByLabel('Danni partecipante 1', { exact: true })).toHaveValue('4d8+2')
  await expect(d.getByRole('combobox', { name: 'Tipo finale', exact: true })).toHaveValue('mag')
  await d.getByLabel('Dadi e bonus extra partecipante 1', { exact: true }).fill('d6')
  await page.evaluate(() => { Math.random = () => 0 })
  await d.getByRole('button', { name: 'Tira i danni dell’attacco', exact: true }).click()
  await expect(d.getByText('47 danni magici', { exact: true })).toBeVisible()
  expect((await read(page)).pcs[0]).toMatchObject({ hope: 4, stressMarked: 1, proficiency: 3 })
  await expect(d.getByText(/Cicatrici già incluse/)).toContainText('Leader inventato: +2')
})

test('Maestria primaria non promuove la Base multiclasse', async ({ page }) => {
  const d = await open(page, 'group', { baseOnly: true })
  await expect(d.getByRole('combobox', { name: 'Ebrezza della Lotta · attacco 1', exact: true })).toHaveCount(0)
  await prepare(d); await apply(d)
  expect((await read(page)).pcs[0]).toMatchObject({ hope: 5, stressMarked: 2 })
  await expect(d.getByRole('heading', { name: 'Danno dell’attacco', exact: true })).toHaveCount(0)
})

test('Lupo: premio dopo il costo del tiro, senza doppio evento o Competenza permanente', async ({ page }) => {
  const d = await open(page, 'group', { wolf: true })
  // l'attacco dichiarato in Forma di Lupo aggiunge il d10 della forma, tirato al tavolo
  await select(d, 1); await d.getByLabel('d10 Forma di Lupo 1', { exact: true }).fill('5'); await prepare(d); await apply(d)
  const state = await read(page)
  expect(state.pcs[0]).toMatchObject({ hope: 6, stressMarked: 2, proficiency: 3, hf: { wolfForm: true } })
  expect(state.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  expect(state.fear).toBe(3)
  await page.reload(); expect((await read(page)).pcs).toEqual(state.pcs)
})

for (const phase of ['apply', 'damage'] as const) test(`salvataggio concorrente blocca ${phase} senza premi o dadi`, async ({ page }) => {
  const d = await open(page)
  await select(d, 1); await prepare(d)
  if (phase === 'damage') { await apply(d); await d.getByLabel('Danni partecipante 2', { exact: true }).fill('1') }
  await page.evaluate(() => { localStorage.setItem('daggerheart-gm-helper:fear', '7') })
  const saved = await read(page)
  if (phase === 'apply') await apply(d)
  else await d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato')
  expect(await read(page)).toEqual(saved)
})

test('dadi extra non validi bloccano il danno senza ripetere premi', async ({ page }) => {
  const d = await open(page, 'help')
  await select(d, 1); await prepare(d); await apply(d)
  const saved = await read(page)
  await d.getByLabel('Dadi e bonus extra partecipante 1', { exact: true }).fill('non dadi')
  await d.getByRole('button', { name: 'Tira i danni dell’attacco', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Espressione di danno')
  expect(await read(page)).toEqual(saved)
})
