import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { wolf?: boolean; scars?: number; other?: boolean; assassin?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ wolf = false, scars = 3, other = false, assassin = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'Leader inventato', level: 1, coreRules: 'manual', classId: assassin ? 'assassin' : 'warrior', subclass: assassin ? 'Gilda degli Avvelenatori' : '', subclassStage: 'foundation', scars, hope: 3, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: wolf ? 5 : 0, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: null, secondaryWeapon: null, hf: { transformation: wolf ? 'werewolf' : null, wolfForm: wolf }, notes: 'GM_ONLY Umbra' }
    const q = { ...p, id: 'q', name: 'Partner inventato', scars: 2, hope: 4 }
    const c = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    c.frame = { id: other ? 'other' : 'imp-frame-l-era-di-umbra', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs: [p, q], campaign: c, combat: null, fear: 0, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.evaluate(() => { Math.random = () => 0 })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'fear', 'combat', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function open(page: Page, crit = false) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('5')
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) { await d.getByLabel(`Speranza ${i}`, { exact: true }).fill(crit ? '6' : '8'); await d.getByLabel(`Paura ${i}`, { exact: true }).fill(crit ? '6' : '3') }
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  return d
}
const prepare = (d: Locator) => d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
const apply = (d: Locator) => d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
async function bases(d: Locator, dice = false) {
  await d.getByLabel('Danni partecipante 1', { exact: true }).fill(dice ? 'd6' : '4')
  await d.getByLabel('Danni partecipante 2', { exact: true }).fill(dice ? 'd8' : '5')
}
const rollDamage = (d: Locator) => d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()

test('Combinato: basi senza Cicatrici, rilanci, annullamento, Undo e riservatezza', async ({ page, context }, info) => {
  await seed(page); const before = await read(page); let d = await open(page)
  await prepare(d); await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }).getByLabel('Chiudi', { exact: true }).click()
  d = await open(page); await prepare(d); await apply(d); const paid = await read(page)
  await bases(d)
  for (let i = 0; i < 2; i++) { await rollDamage(d); await expect(d.getByText('14 danni fisici', { exact: true })).toBeVisible(); expect(await read(page)).toEqual(paid) }
  await expect(d).toContainText('Leader inventato: +3; Partner inventato: +2')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`combinato-cicatrici-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }).getByLabel('Chiudi', { exact: true }).click()
  await page.keyboard.press('Control+z'); expect((await read(page)).pcs).toEqual(before.pcs)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Combinato critico: bonus fisso fuori dal massimo, niente Furia dopo il recupero', async ({ page }) => {
  await seed(page, { wolf: true }); const d = await open(page, true); await prepare(d); await apply(d); await bases(d, true); await rollDamage(d)
  await expect(d.getByText('21 danni fisici', { exact: true })).toBeVisible()
  expect((await read(page)).log.map((l: { text: string }) => l.text).join(' ')).not.toContain('Furia Ululante')
})

test('Combinato con Speranza: due Furie, proprietari distinti e persistenza', async ({ page }) => {
  await seed(page, { wolf: true }); const d = await open(page); await prepare(d); await apply(d)
  const state = await read(page), text = state.log[0].text
  expect(text).toContain('Leader inventato: Furia Ululante: 4 danni fisici'); expect(text).toContain('Partner inventato: Furia Ululante: 3 danni fisici')
  expect(state.pcs.every((p: { hf: { wolfForm: boolean }; stressMarked: number }) => !p.hf.wolfForm && p.stressMarked === 6)).toBe(true)
  await page.reload(); expect((await read(page)).pcs).toEqual(state.pcs)
})

test('altro modello mantiene il danno combinato ordinario', async ({ page }) => {
  await seed(page, { other: true }); const d = await open(page); await prepare(d); await apply(d); await bases(d); await rollDamage(d)
  await expect(d.getByText('9 danni fisici', { exact: true })).toBeVisible(); await expect(d).not.toContainText('Cicatrici già incluse')
})

test('Cicatrici non valide impediscono la preparazione e qualsiasi dado', async ({ page }) => {
  await seed(page, { scars: 7 }); const d = await open(page), before = await read(page)
  await page.evaluate(() => { Math.random = () => { throw new Error('Non deve tirare') } }); await prepare(d)
  await expect(d.getByRole('alert')).toContainText('Cicatrici'); expect(await read(page)).toEqual(before)
})

for (const phase of ['prepare', 'apply', 'damage'] as const) test(`campagna salvata altrove blocca ${phase}`, async ({ page }) => {
  await seed(page); const d = await open(page)
  if (phase !== 'prepare') await prepare(d)
  if (phase === 'damage') { await apply(d); await bases(d, true) }
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.frame.id = 'other'; localStorage.setItem(k, JSON.stringify(c)); Math.random = () => { throw new Error('Non deve tirare') } })
  const before = await read(page)
  if (phase === 'prepare') await prepare(d); else if (phase === 'apply') await apply(d); else await rollDamage(d)
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})

for (const problem of ['none', 'scars', 'saved'] as const) test(`tossine e Furia: ${problem}`, async ({ page }) => {
  await seed(page, { wolf: true, assassin: true, scars: problem === 'scars' ? 7 : 3 }); await page.goto('/#/pg/p'); await page.reload(); await page.evaluate(() => { Math.random = () => 0 })
  await page.getByRole('button', { name: 'Prepara tossine', exact: true }).click()
  const d = page.getByRole('alertdialog')
  if (problem !== 'none') await page.evaluate((problem) => { if (problem === 'saved') { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.frame.id = 'other'; localStorage.setItem(k, JSON.stringify(c)) } Math.random = () => { throw new Error('Non deve tirare') } }, problem)
  const before = await read(page)
  await d.getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  if (problem === 'none') { const after = await read(page); expect(after.pcs[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } }); expect(after.log[0].text).toContain('Furia Ululante: 4 danni fisici'); await page.keyboard.press('Control+z'); expect((await read(page)).pcs).toEqual(before.pcs) }
  else { await expect(page.getByRole('status')).toContainText(problem === 'scars' ? 'Cicatrici' : 'Tavolo modificato'); expect(await read(page)).toEqual(before) }
})

test('Dualità con Speranza segna ultimo Stress e include le Cicatrici nella Furia', async ({ page }) => {
  await seed(page, { wolf: true }); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p'); await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill('8'); await d.getByLabel('Dado Paura', { exact: true }).fill('3')
  const extra = d.getByLabel('Somma dei dadi extra', { exact: true }); if (await extra.count()) await extra.fill('1')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  const state = await read(page); expect(state.pcs[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } }); expect(state.log.map((l: { text: string }) => l.text).join(' ')).toContain('Furia Ululante: 4 danni fisici')
})
