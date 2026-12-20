import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { bound?: boolean; ammo?: number; stress?: number; wolf?: boolean; otherFrame?: boolean; partnerAmmo?: number } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ bound = true, ammo = 6, stress = 0, wolf = false, otherFrame = false, partnerAmmo = 6 }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = ['p', 'q'].map((id, i) => {
      const weapon = { id: `w${id}`, name: `Revolver inventato ${id}`, source: 'custom', tier: 1, category: 'primary', trait: 'Finesse', range: 'Far', damage: 'd8+1', damageType: 'phy', burden: 1, feature: 'Sei Colpi, testo inventato' }
      return { ...base, id, name: i ? 'Partner inventato' : 'Tiratore inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, proficiency: 1, hope: 6, scars: 0, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: i ? 0 : stress, dead: false, unconscious: false, traits: { agility: 3, strength: 0, finesse: 3, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: weapon, secondaryWeapon: null, beastform: null, companion: null, hf: wolf && !i ? { transformation: 'werewolf', wolfForm: true } : {}, classState: {}, effects: [], domainCards: [], resources: bound ? [{ id: `colossus:six-shots:w${id}`, name: `Munizioni · ${weapon.name}`, source: 'Sei Colpi', current: i ? partnerAmmo : ammo, max: 6, refresh: 'manual' }] : [], notes: 'GM_ONLY Munizioni' }
    })
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-il-colosso-delle-terre-aride', name: 'Il Colosso delle Terre Aride', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs, campaign, combat: null, fear: 0, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/pg/p/equipaggiamento'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
const ammo = (p: { resources: { id: string; current: number }[] }) => p.resources.find((r) => r.id.startsWith('colossus:six-shots:'))!.current
async function dice(page: Page) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
async function attack(d: Locator, critical = false) {
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill(critical ? '6' : '1')
  await d.getByLabel('Dado Paura', { exact: true }).fill(critical ? '6' : '2')
  await d.getByLabel('Difficoltà', { exact: true }).fill(critical ? '5' : '30')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}

test('gestione esplicita, munizioni già spese, persistenza e viste desktop', async ({ page }, info) => {
  await seed(page, { bound: false }); const before = await read(page)
  await page.getByText('Gestisci Sei Colpi per questa arma…', { exact: true }).click()
  await page.getByRole('checkbox', { name: 'Confermo che questa arma primaria a una mano possieda Sei Colpi', exact: true }).check()
  await page.getByLabel('Munizioni attuali').fill('4')
  expect(await read(page)).toEqual(before)
  await page.getByRole('button', { name: 'Registra Munizioni di Sei Colpi', exact: true }).click()
  expect(ammo((await read(page)).pcs[0])).toBe(4)
  await expect(page.getByText('Sei Colpi · 4/6 Munizioni', { exact: true })).toBeVisible()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.getByRole('region', { name: 'Sei Colpi', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`six-shots-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  const after = await read(page); expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(before.fear)
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('anche il mancato consuma un colpo; critico e ripetizione del danno non consumano gettoni aggiuntivi', async ({ page }) => {
  await seed(page); const d = await dice(page)
  await attack(d); expect(ammo((await read(page)).pcs[0])).toBe(5)
  await attack(d, true); expect(ammo((await read(page)).pcs[0])).toBe(4)
  const before = await read(page)
  for (let i = 0; i < 2; i++) await d.getByRole('button', { name: /^Tira danni/ }).click()
  const after = await read(page); expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear)
})

test('scarico blocca prima di dadi, costi ed esito; nessuna inferenza dal nome o fuori modello', async ({ page }) => {
  await seed(page, { ammo: 0 }); let d = await dice(page), before = await read(page)
  await attack(d); await expect(d.getByRole('alert')).toContainText('munizioni esaurite'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Chiudi', { exact: true }).click()
  await seed(page, { bound: false }); d = await dice(page); await attack(d)
  expect((await read(page)).pcs[0].resources).toEqual([])
  await d.getByLabel('Chiudi', { exact: true }).click()
  await seed(page, { ammo: 0, otherFrame: true }); d = await dice(page); before = await read(page); await attack(d)
  expect(ammo((await read(page)).pcs[0])).toBe(0); expect((await read(page)).lastRoll).not.toEqual(before.lastRoll)
})

test('ricarica: un solo Stress, tutti i colpi, Undo, ricarica della pagina e riservatezza', async ({ page, context }) => {
  await seed(page, { ammo: 2 }); const before = await read(page)
  await page.getByRole('button', { name: 'Ricarica Sei Colpi · 1 Stress', exact: true }).click()
  const after = await read(page); expect(ammo(after.pcs[0])).toBe(6); expect(after.pcs[0].stressMarked).toBe(1); expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(before.fear)
  await expect(page.getByRole('button', { name: 'Ricarica Sei Colpi · 1 Stress', exact: true })).toBeDisabled()
  await page.keyboard.press('Control+z'); expect((await read(page)).pcs).toEqual(before.pcs)
  await page.reload(); expect((await read(page)).pcs).toEqual(before.pcs)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Stress pieno non ricarica; ultima casella in Forma di Lupo conserva la Furia ordinaria', async ({ page }) => {
  await seed(page, { ammo: 1, stress: 6 }); const before = await read(page)
  await page.getByRole('button', { name: 'Ricarica Sei Colpi · 1 Stress', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Stress'); expect(await read(page)).toEqual(before)
  await seed(page, { ammo: 1, stress: 5, wolf: true }); await page.getByRole('button', { name: 'Ricarica Sei Colpi · 1 Stress', exact: true }).click()
  const after = await read(page); expect(after.pcs[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } }); expect(ammo(after.pcs[0])).toBe(6)
  expect(after.log.some((e: { text: string }) => e.text.includes('Furia Ululante'))).toBe(true)
})

for (const mode of ['setup', 'reload', 'attack'] as const) test(`salvataggio concorrente blocca ${mode}`, async ({ page }) => {
  await seed(page, { bound: mode !== 'setup', ammo: 2 })
  let d: Locator | undefined
  if (mode === 'setup') { await page.getByText('Gestisci Sei Colpi per questa arma…', { exact: true }).click(); await page.getByRole('checkbox', { name: 'Confermo che questa arma primaria a una mano possieda Sei Colpi', exact: true }).check() }
  if (mode === 'attack') d = await dice(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.frame = null; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page)
  if (mode === 'attack') await attack(d!)
  else await page.getByRole('button', { name: mode === 'setup' ? 'Registra Munizioni di Sei Colpi' : 'Ricarica Sei Colpi · 1 Stress', exact: true }).click()
  await expect((d ?? page).getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})

async function combined(page: Page) {
  const d = await dice(page)
  await d.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const c = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await c.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await c.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) { await c.getByLabel(`Speranza ${i}`, { exact: true }).fill('8'); await c.getByLabel(`Paura ${i}`, { exact: true }).fill('2') }
  for (const name of ['Tiratore inventato', 'Partner inventato']) await c.getByRole('checkbox', { name: new RegExp(`^${name}: questo è un attacco`) }).check()
  await c.getByLabel('Confermo collaborazione, portata e presupposti narrativi').check()
  return c
}

test('Combinato: bozza senza scritture, annullamento e una Munizione per entrambi soltanto alla conferma', async ({ page }) => {
  await seed(page); const before = await read(page); let c = await combined(page)
  await c.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click(); expect(await read(page)).toEqual(before)
  await c.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  await page.getByRole('complementary', { name: 'Tiro di dadi' }).getByLabel('Chiudi', { exact: true }).click()
  c = await combined(page); await c.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await c.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  expect((await read(page)).pcs.map(ammo)).toEqual([5, 5])
})

test('partner scarico blocca il Combinato prima dei costi del leader', async ({ page }) => {
  await seed(page, { partnerAmmo: 0 }); const before = await read(page), c = await combined(page)
  await c.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await expect(c.getByRole('alert')).toContainText('munizioni esaurite'); expect(await read(page)).toEqual(before)
})
