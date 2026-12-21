import { expect, test, type Page } from '@playwright/test'
import { liveConsole } from './live-fixture.ts'

/** Colossi nella plancia compatta (predefinita). Adattamento dei casi chiave di colossus-combat.e2e.ts; dati inventati. */
async function seed(page: Page, configured = true, fatal = false) {
  await page.addInitScript(() => localStorage.setItem('cuore-della-tavola:table-layout', 'compact'))
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ configured, fatal }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'PG inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, hope: 6, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, resources: [{ id: 'core:tag-team', name: 'Tiro Combinato', max: 1, current: 0, refresh: 'session', source: 'core' }], notes: 'GM_ONLY Personaggio' }
    const template = { id: 't', name: 'Nemico inventato', tier: 1, type: 'Solo', description: '', motives: '', difficulty: 5, major: 2, severe: 4, hp: 3, stress: 5, atk: 1, attack: 'Attacco inventato', damage: 'd6', damageType: 'phy', range: 'Melee', experiences: [], features: [{ name: 'Carico inventato', kind: 'Action', text: 'Effetto concordato.', stressCost: 2 }, { name: 'Passivo inventato', kind: 'Passive', text: 'Effetto concordato.' }], source: 'custom' }
    const combat = { id: 'c', name: 'Scontro inventato', environment: null, startedAt: 0, adversaries: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: `Segmento ${id.toUpperCase()}`, template: { ...template, id: `t-${id}` }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, defeated: false, acted: false, notes: 'GM_ONLY Nemico' })), ...(configured ? { colossi: [{ id: 'g', name: 'Colosso inventato', segmentIds: ['a', 'b', 'c'], major: 10, severe: 20, stress: 6, stressMarked: 0, brokenIds: [], fatalIds: fatal ? ['a'] : [], cohesion: {} }] } : {}) }
    if (configured) for (const a of combat.adversaries.slice(0, 3)) Object.assign(a.template, { major: 10, severe: 20, stress: 6 })
    for (const [key, value] of Object.entries({ pcs: [p, { ...p, id: 'q', name: 'Partner inventato' }], combat, fear: 6, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, { configured, fatal })
  await page.goto('/#/scontro'); await page.reload(); await page.evaluate(() => { Math.random = () => 0 })
  await page.getByText('Ambiente e strumenti dello scontro', { exact: true }).click()
  const panel = page.locator('details', { has: page.getByText('Colossi · segmenti dello scontro', { exact: true }) }).last()
  await panel.locator(':scope > summary').click()
  return panel
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'combat', 'fear', 'log'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
const group = (page: Page) => page.getByRole('region', { name: 'Colosso Colosso inventato', exact: true })

test('Combinato ripetuto nella console durante il Colosso: Speranza e limite di sessione conservati', async ({ page }) => {
  await seed(page)
  await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Tiro libero', exact: true }).click()
  for (let n = 0; n < 2; n++) {
    const console = liveConsole(page)
    await console.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
    const cooperation = console.getByRole('region', { name: 'Cooperazione al tavolo', exact: true })
    await cooperation.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
    await cooperation.getByLabel('Difficoltà del tiro', { exact: true }).fill('5')
    await cooperation.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
    for (const i of [1, 2]) {
      await cooperation.getByLabel(`Speranza ${i}`, { exact: true }).fill('8')
      await cooperation.getByLabel(`Paura ${i}`, { exact: true }).fill('3')
    }
    await cooperation.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
    await expect(cooperation).toContainText('senza limite per sessione')
    await cooperation.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
    await cooperation.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
    if (n === 0) {
      await console.getByRole('button', { name: 'Chiudi azione', exact: true }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
      await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Tiro libero', exact: true }).click()
    }
  }
  const state = await read(page)
  expect(state.pcs[0].hope).toBe(2)
  expect(state.pcs[0].resources.find((r: { id: string }) => r.id === 'core:tag-team').current).toBe(0)
})
const inspectorOf = async (page: Page, segment: string) => {
  const actor = page.getByRole('button', { name: new RegExp(`^${segment} PF`) })
  // a 1280 px roster e dettagli sono pannelli alternativi
  if (!(await actor.isVisible())) await page.getByRole('button', { name: 'Attori al tavolo', exact: true }).click()
  await actor.click()
  return page.getByRole('region', { name: 'Dettagli attore' })
}
async function damage(page: Page, segment: string) {
  const inspector = await inspectorOf(page, segment)
  await inspector.getByPlaceholder('Danni', { exact: true }).fill('20')
  await inspector.getByRole('button', { name: 'Applica', exact: true }).click()
  return inspector
}
async function payFeature(page: Page, segment: string, name = 'Carico inventato') {
  const inspector = await inspectorOf(page, segment)
  const feature = inspector.getByRole('button', { name, exact: true })
  if (!(await feature.isVisible())) await inspector.getByText('Usa una caratteristica · costi e Riflettori', { exact: true }).click()
  await feature.click()
  const console = liveConsole(page)
  await console.getByRole('button', { name: 'Risolvi al tavolo · conferma costi' }).click()
  await console.getByLabel('Confermo momento, portata e costi della caratteristica').check()
  await console.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
  return console
}
async function closeAction(page: Page) {
  await liveConsole(page).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('alertdialog', { name: 'Chiudere l’azione?', exact: true }).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await expect(liveConsole(page)).toBeHidden()
}
const stress = (state: Awaited<ReturnType<typeof read>>) => state.combat.adversaries.map((a: { stressMarked: number }) => a.stressMarked)

test('Colosso esplicito: bozza pura, soglie condivise e riservatezza', async ({ page, context }) => {
  const panel = await seed(page, false), before = await read(page)
  await panel.getByRole('textbox', { name: 'Nome del colosso', exact: true }).fill('Colosso inventato')
  for (const name of ['Segmento A', 'Segmento B', 'Segmento C']) await panel.getByRole('checkbox', { name: `Segmento: ${name}`, exact: true }).check()
  expect(await read(page)).toEqual(before)
  await panel.getByRole('button', { name: 'Collega i segmenti · Stress condiviso iniziale 0', exact: true }).click()
  const state = await read(page)
  expect(state.combat.colossi).toHaveLength(1)
  expect(state.combat.adversaries[0].template).toMatchObject({ major: 10, severe: 20, stress: 6 })
  expect(state.combat.adversaries[3].template).toMatchObject({ major: 2, severe: 4, stress: 5 })
  await group(page).getByRole('checkbox', { name: 'Fatale: Segmento A', exact: true }).check()
  expect((await read(page)).combat.colossi[0].fatalIds).toEqual(['a'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('Coesioni')
})

test('Stress condiviso dai costi delle azioni, con Riflettori distinti', async ({ page }) => {
  await seed(page)
  await payFeature(page, 'Segmento A')
  let state = await read(page)
  expect(stress(state).slice(0, 3)).toEqual([2, 2, 2])
  expect(state.fear).toBe(6)
  await closeAction(page)
  await payFeature(page, 'Segmento B')
  state = await read(page)
  expect(stress(state).slice(0, 3)).toEqual([4, 4, 4])
  expect(stress(state)[3]).toBe(0)
  expect(state.fear).toBe(5)
})

test('Spezzato: nessuna azione o costo, rimozione esplicita', async ({ page }) => {
  await seed(page)
  await group(page).getByRole('checkbox', { name: 'Spezzato: Segmento A', exact: true }).check()
  const before = await read(page)
  const console = await payFeature(page, 'Segmento A')
  await expect(console.getByRole('alert')).toContainText('Spezzato')
  expect(await read(page)).toEqual(before)
  await group(page).getByRole('checkbox', { name: 'Spezzato: Segmento A', exact: true }).uncheck()
  expect((await read(page)).combat.colossi[0].brokenIds).toEqual([])
})

test('Fatale: danno ordinario sconfigge tutti, Undo ripristina insieme, ricarica conserva PF distinti', async ({ page }) => {
  await seed(page, true, true)
  await expect(group(page).getByRole('checkbox', { name: 'Fatale: Segmento A', exact: true })).toBeChecked()
  const before = await read(page)
  await damage(page, 'Segmento A')
  let state = await read(page)
  expect(state.combat.adversaries.slice(0, 3).every((a: { defeated: boolean }) => a.defeated)).toBe(true)
  expect(state.combat.adversaries.map((a: { hpMarked: number }) => a.hpMarked)).toEqual([3, 0, 0, 0])
  await page.keyboard.press('Control+z')
  expect((await read(page)).combat).toEqual(before.combat)
  await damage(page, 'Segmento A')
  await page.reload()
  state = await read(page)
  expect(state.combat.adversaries.map((a: { hpMarked: number }) => a.hpMarked)).toEqual([3, 0, 0, 0])
})

test('Coesione: una sola distruzione non basta; due sconfiggono il colosso', async ({ page }) => {
  await seed(page)
  for (const name of ['Segmento A', 'Segmento B']) await group(page).getByRole('textbox', { name: `Coesioni di ${name}`, exact: true }).fill('A')
  await group(page).getByRole('button', { name: 'Applica le Coesioni di Colosso inventato', exact: true }).click()
  await damage(page, 'Segmento A')
  expect((await read(page)).combat.adversaries[2].defeated).toBe(false)
  await damage(page, 'Segmento B')
  const state = await read(page)
  expect(state.combat.adversaries.slice(0, 3).every((a: { defeated: boolean }) => a.defeated)).toBe(true)
  expect(state.combat.adversaries[3].defeated).toBe(false)
})

test('Coesione incompleta e salvataggio concorrente non modificano il gruppo', async ({ page }) => {
  const panel = await seed(page)
  await group(page).getByRole('textbox', { name: 'Coesioni di Segmento A', exact: true }).fill('A')
  let before = await read(page)
  await group(page).getByRole('button', { name: 'Applica le Coesioni di Colosso inventato', exact: true }).click()
  await expect(panel.getByRole('alert')).toContainText('due segmenti')
  expect(await read(page)).toEqual(before)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:combat', c = JSON.parse(localStorage.getItem(k)!); c.adversaries[0].hpMarked = 1; localStorage.setItem(k, JSON.stringify(c)) })
  before = await read(page)
  await group(page).getByRole('checkbox', { name: 'Spezzato: Segmento A', exact: true }).click()
  await expect(panel.getByRole('alert')).toContainText('Tavolo modificato')
  expect(await read(page)).toEqual(before)
})

async function spatialSeed(page: Page, brawler = false) {
  await seed(page)
  await page.evaluate((brawler) => {
    const k = 'daggerheart-gm-helper:', combat = JSON.parse(localStorage.getItem(`${k}combat`)!), pcs = JSON.parse(localStorage.getItem(`${k}pcs`)!)
    Object.assign(combat.colossi[0], { positions: { p: 'a' }, adjacency: { a: ['b'], b: ['a'] }, unclimbableIds: ['c'] })
    combat.adversaries[2].template.difficulty = 21
    pcs[0].primaryWeapon = { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
    if (brawler) Object.assign(pcs[0], { classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'specialization', level: 8 })
    localStorage.setItem(`${k}combat`, JSON.stringify(combat)); localStorage.setItem(`${k}pcs`, JSON.stringify(pcs))
  }, brawler)
  await page.reload()
  await page.evaluate(() => { Math.random = () => 0 })
  await page.getByText('Ambiente e strumenti dello scontro', { exact: true }).click()
  await page.getByText('Colossi · segmenti dello scontro', { exact: true }).click()
  const space = group(page).locator('details').filter({ has: page.getByText('Posizioni e adiacenze di Colosso inventato', { exact: true }) })
  await space.locator('summary').first().click()
  return space
}
async function spatialDice(page: Page) {
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  if (!(await dice.isVisible())) await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await dice.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await dice.getByRole('combobox', { name: 'Attacco con arma', exact: true }).selectOption('primary')
  await dice.getByRole('combobox', { name: 'Segmento bersaglio dell’attacco', exact: true }).selectOption('a')
  await dice.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check()
  await dice.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill('8')
  await dice.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill('2')
  return dice
}
async function moveTo(page: Page, target: string, reason = '') {
  const g = group(page)
  await g.getByRole('combobox', { name: 'Destinazione sul colosso', exact: true }).selectOption(target)
  if (reason) await g.getByRole('textbox', { name: 'Motivo del movimento speciale o della correzione GM', exact: true }).fill(reason)
  await g.getByRole('checkbox', { name: 'Confermo movimento e relativo tiro già risolti con il GM', exact: true }).check()
  await g.getByRole('button', { name: 'Registra la posizione', exact: true }).click()
}

test('Posizioni: movimento atomico, Undo, adiacenza, correzione speciale e ricarica', async ({ page, context }) => {
  const space = await spatialSeed(page), before = await read(page)
  await expect(space).toContainText('Difficoltà per effetti sull’intero colosso: 21')
  await moveTo(page, 'b')
  let state = await read(page)
  expect(state.combat.colossi[0].positions).toEqual({ p: 'b' })
  expect(state.pcs).toEqual(before.pcs)
  expect(state.combat.adversaries).toEqual(before.combat.adversaries)
  expect(state.fear).toBe(before.fear)
  await page.keyboard.press('Control+z')
  expect((await read(page)).combat).toEqual(before.combat)
  await moveTo(page, 'c')
  await expect(space.getByRole('alert')).toContainText('non è scalabile')
  expect((await read(page)).combat).toEqual(before.combat)
  await moveTo(page, 'c', 'GM_ONLY Volo concordato con il GM')
  expect((await read(page)).combat.colossi[0].positions).toEqual({ p: 'c' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.reload()
  state = await read(page)
  expect(state.combat.colossi[0].positions).toEqual({ p: 'c' })
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Adiacenze e crollo espliciti: nessun movimento o danno implicito', async ({ page }) => {
  const space = await spatialSeed(page), before = await read(page)
  await space.getByText('Configura adiacenze e segmenti non scalabili', { exact: true }).click()
  await space.getByRole('checkbox', { name: 'Adiacenti: Segmento A e Segmento B', exact: true }).uncheck()
  await moveTo(page, 'b')
  await expect(space.getByRole('alert')).toContainText('non sono adiacenti')
  expect((await read(page)).combat.colossi[0].positions).toEqual({ p: 'a' })
  await space.getByRole('checkbox', { name: 'Adiacenti: Segmento A e Segmento C', exact: true }).check()
  await space.getByRole('checkbox', { name: 'Il GM conferma che il colosso è crollato', exact: true }).check()
  await moveTo(page, 'c')
  const state = await read(page)
  expect(state.combat.colossi[0].positions).toEqual({ p: 'c' })
  expect(state.combat.adversaries).toEqual(before.combat.adversaries)
})

test('Occupante: attacco base vietato, eccezione solo con caratteristica e conferma distinta', async ({ page }) => {
  await spatialSeed(page)
  const inspector = await inspectorOf(page, 'Segmento A')
  await inspector.getByRole('button', { name: 'Attacca', exact: true }).click()
  const d = liveConsole(page), before = await read(page)
  await d.getByLabel('Bersaglio', { exact: true }).selectOption('p')
  const permission = d.getByRole('checkbox', { name: 'Il testo della caratteristica permette di colpire chi occupa il segmento', exact: true })
  await expect(permission).toBeDisabled()
  await d.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('attacco base')
  expect(await read(page)).toEqual(before)
  await d.getByText('Caratteristica, costi e danni', { exact: true }).click()
  await d.getByRole('combobox', { name: 'Caratteristica dell’attacco', exact: true }).selectOption('0')
  await d.getByRole('checkbox', { name: 'Confermo i costi di attivazione della caratteristica', exact: true }).check()
  await d.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('attacco base')
  expect(await read(page)).toEqual(before)
  await permission.check()
  await d.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  expect((await read(page)).combat.colossi[0].stressMarked).toBe(2)
})

test('Attacco del PG: vantaggio sul segmento occupato, d6 obbligatorio e annullamento con svantaggio', async ({ page }) => {
  await spatialSeed(page)
  const dice = await spatialDice(page)
  const button = dice.getByRole('button', { name: /^Registra il tiro/ }), d6 = dice.getByRole('spinbutton', { name: 'Dado di vantaggio o svantaggio', exact: true })
  await expect(dice).toContainText('Vantaggio automatico: il PG occupa questo segmento')
  await expect(button).toBeDisabled()
  await d6.fill('4')
  await button.click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!).total)).toBe(14)
  // dopo il tiro registrato il modulo si blocca: un nuovo tiro è una nuova azione
  await closeAction(page)
  const again = await spatialDice(page)
  await again.getByRole('spinbutton', { name: 'Svantaggi', exact: true }).fill('1')
  await expect(again.getByRole('spinbutton', { name: 'Dado di vantaggio o svantaggio', exact: true })).toHaveCount(0)
  await again.getByRole('button', { name: /^Registra il tiro/ }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!).total)).toBe(10)
})

test('Posizione cambiata solo nel salvataggio: nessun tiro, costo o log', async ({ page }) => {
  await spatialSeed(page)
  const dice = await spatialDice(page)
  await dice.getByRole('spinbutton', { name: 'Dado di vantaggio o svantaggio', exact: true }).fill('4')
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:combat', c = JSON.parse(localStorage.getItem(k)!)
    c.colossi[0].positions.p = 'b'; localStorage.setItem(k, JSON.stringify(c))
    Math.random = () => { throw new Error('RNG non autorizzato') }
  })
  const before = await read(page)
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  await expect(dice.getByRole('alert')).toContainText('Tavolo modificato')
  expect(await read(page)).toEqual(before)
})

test('Combinato contro il segmento occupato: d6 distinto e vantaggio per il solo attaccante presente', async ({ page }) => {
  await spatialSeed(page)
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('region', { name: 'Cooperazione al tavolo', exact: true }), before = await read(page)
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByRole('combobox', { name: 'Attacco del PG contro un segmento 1', exact: true }).selectOption('a')
  await d.getByRole('checkbox', { name: 'Dadi della Dualità al tavolo', exact: true }).check()
  for (const i of [1, 2]) { await d.getByRole('spinbutton', { name: `Speranza ${i}`, exact: true }).fill('8'); await d.getByRole('spinbutton', { name: `Paura ${i}`, exact: true }).fill('2') }
  await d.getByRole('checkbox', { name: 'Confermo collaborazione, portata e presupposti narrativi', exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('d6')
  expect(await read(page)).toEqual(before)
  await d.getByRole('spinbutton', { name: 'd6 vantaggio/svantaggio 1', exact: true }).fill('4')
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await expect(d).toContainText('Leader: 14')
  await expect(d).toContainText('Partner inventato: 10')
  expect(await read(page)).toEqual(before)
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  expect((await read(page)).pcs[0].hope).toBe(4)
})

test('Circondato con fonti diverse fra segmenti richiede risoluzione al tavolo prima dei costi', async ({ page }) => {
  await spatialSeed(page, true)
  const dice = await spatialDice(page)
  await dice.getByRole('checkbox', { name: 'Usa Circondato in questo attacco', exact: true }).check()
  await dice.getByRole('combobox', { name: 'Bersaglio originario di Circondato', exact: true }).selectOption('a')
  await dice.getByRole('group', { name: 'Bersagli aggiuntivi di Circondato', exact: true }).getByRole('checkbox', { name: 'Segmento B', exact: true }).check()
  await dice.getByRole('checkbox', { name: 'Confermo tutti i bersagli di Circondato entro Mischia', exact: true }).check()
  await dice.getByRole('spinbutton', { name: 'Dado di vantaggio o svantaggio', exact: true }).fill('4')
  const before = await read(page)
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  await expect(dice.getByRole('alert')).toContainText('fonti di vantaggio differenti')
  expect(await read(page)).toEqual(before)
})

test('Eccezione delle soglie: conserva la preparazione delle singole istanze', async ({ page }) => {
  const panel = await seed(page, false)
  await panel.getByRole('textbox', { name: 'Nome del colosso', exact: true }).fill('Colosso con soglie proprie')
  await panel.getByRole('checkbox', { name: 'Eccezione del colosso: conserva le soglie proprie già preparate per ogni segmento', exact: true }).check()
  await expect(panel.getByRole('spinbutton', { name: 'Soglia Maggiore comune', exact: true })).toBeDisabled()
  for (const name of ['Segmento A', 'Segmento B']) await panel.getByRole('checkbox', { name: `Segmento: ${name}`, exact: true }).check()
  await panel.getByRole('button', { name: 'Collega i segmenti · Stress condiviso iniziale 0', exact: true }).click()
  const state = await read(page)
  expect(state.combat.colossi[0].ownThresholds).toBe(true)
  expect(state.combat.adversaries[0].template).toMatchObject({ major: 2, severe: 4, stress: 6 })
  expect(state.combat.adversaries[2].template).toMatchObject({ major: 2, severe: 4, stress: 5 })
})

test('Movimento con salvataggio concorrente: nessuna modifica parziale', async ({ page }) => {
  const space = await spatialSeed(page)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:combat', c = JSON.parse(localStorage.getItem(k)!); c.colossi[0].positions.p = 'c'; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page)
  await moveTo(page, 'b')
  await expect(space.getByRole('alert')).toContainText('Tavolo modificato')
  expect(await read(page)).toEqual(before)
})

test('Combinato ripetuto durante il Colosso: costo Speranza, nessun uso di sessione aggiuntivo', async ({ page }) => {
  await seed(page)
  for (let round = 0; round < 2; round++) {
    await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
    await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
    const d = page.getByRole('region', { name: 'Cooperazione al tavolo', exact: true })
    await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
    await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('5')
    await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
    for (const i of [1, 2]) { await d.getByLabel(`Speranza ${i}`, { exact: true }).fill('8'); await d.getByLabel(`Paura ${i}`, { exact: true }).fill('3') }
    await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
    await expect(d).toContainText('senza limite per sessione')
    await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
    await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
    await closeAction(page)
  }
  const state = await read(page)
  expect(state.pcs[0].hope).toBe(2)
  expect(state.pcs[0].resources.find((r: { id: string }) => r.id === 'core:tag-team').current).toBe(0)
})

