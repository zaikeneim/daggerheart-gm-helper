import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { board?: boolean; value?: number; interlude?: boolean; coil?: number; installed?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ board = false, value = 1, interlude = false, coil = 4, installed = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'PG inventato', level: 1, coreRules: 'manual', classId: 'wizard', subclass: '', hpMax: 6, hpMarked: 3, stressMax: 6, stressMarked: 3, hope: 2, effects: [], resources: [], classState: {}, hf: {}, dead: false, unconscious: false, notes: 'GM_ONLY Personaggio' }
    const c = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    c.notes = 'GM_ONLY Campagna'
    c.adventures = [{ adventureId: 'synthetic', title: 'Avventura inventata', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    if (board) c.motherboard = { enabled: true, designs: [{ id: 'd', name: 'Progetto inventato', tier: 1, cost: { coil: 2 }, relics: 0, note: '' }], pcs: { p: { quantum: 5, scrap: { coil }, relics: [], upgrades: installed ? [{ id: 'u', designId: 'd', name: 'Potenziamento inventato', note: '', installed: false, spent: { scrap: { coil: 2 }, relics: [] } }] : [] } } }
    else { c.colossus = { phase: interlude ? 'interlude' : 'hunt', felled: 0 }; c.trackers = [{ id: 'power', name: 'Potere di Kudamat', value: 90, min: 0, max: 100, perPc: false, pcValues: {}, note: '', sessionReset: 'none' }, { id: 'acc', name: 'Indicatore di Accumulo', value, min: 1, max: 4, perPc: false, pcValues: {}, note: '', sessionReset: 'none' }] }
    for (const [key, state] of Object.entries({ pcs: [p, { ...p, id: 'r', name: 'Assente inventato' }], campaign: c, fear: 0, combat: null, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(state))
  }, options)
  await page.goto('/#/sessione'); await page.reload(); await page.evaluate(() => { Math.random = () => 0 })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'fear', 'log', 'combat', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function open(page: Page) { await page.getByRole('button', { name: 'Riposo', exact: true }).click(); return page.getByRole('dialog', { name: 'Riposo', exact: true }) }
const apply = (d: Locator) => d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
const close = (d: Locator) => d.getByLabel('Chiudi', { exact: true }).click()
const first = (d: Locator) => d.getByRole('combobox', { name: 'Prima mossa di PG inventato', exact: true })
const second = (d: Locator) => d.getByRole('combobox', { name: 'Seconda mossa di PG inventato', exact: true })
const access = (d: Locator) => d.getByRole('checkbox', { name: 'Confermo accesso al Reticolo per PG inventato tramite briglia o altri mezzi', exact: true }).check()
const table = (d: Locator) => d.getByRole('textbox', { name: 'd12 di Kudamat al tavolo (vuoto = app)', exact: true })

test('Ikonis: annullamento, mossa e materiali insieme, Undo, persistenza e riservatezza', async ({ page, context }, info) => {
  await seed(page, { board: true }); const before = await read(page); let d = await open(page)
  await first(d).selectOption('craft'); await close(d); expect(await read(page)).toEqual(before)
  d = await open(page); await first(d).selectOption('craft')
  await d.getByRole('combobox', { name: 'Progetto Ikonis mossa 1 di PG inventato', exact: true }).selectOption('d')
  await access(d); await second(d).selectOption('wounds'); await d.getByRole('spinbutton', { name: 'Dado mossa 2 di PG inventato', exact: true }).fill('1')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`reticolo-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await apply(d); await expect(d).toContainText('materiali spesi (una mossa di Interludio)')
  const after = await read(page); expect(after.campaign.motherboard.pcs.p.scrap.coil).toBe(2); expect(after.campaign.motherboard.pcs.p.upgrades).toHaveLength(1); expect(after.pcs[0].hpMarked).toBe(1); expect(after.pcs[1]).toEqual(before.pcs[1])
  await close(d); await page.keyboard.press('Control+z'); expect((await read(page)).campaign).toEqual(before.campaign); expect((await read(page)).pcs).toEqual(before.pcs)
  d = await open(page); await first(d).selectOption('craft'); await d.getByRole('combobox', { name: 'Progetto Ikonis mossa 1 di PG inventato', exact: true }).selectOption('d'); await second(d).selectOption('none'); await access(d); await apply(d); await close(d)
  const saved = await read(page); await page.reload(); expect((await read(page)).campaign).toEqual(saved.campaign)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

for (const invalid of ['lattice', 'materials'] as const) test(`Ikonis: ${invalid} non applica cure, dadi o materiali parziali`, async ({ page }) => {
  await seed(page, { board: true, coil: 0 }); const d = await open(page)
  if (invalid === 'materials') { await second(d).selectOption('craft'); await d.getByRole('combobox', { name: 'Progetto Ikonis mossa 2 di PG inventato', exact: true }).selectOption('d'); await access(d) }
  const before = await read(page); await page.evaluate(() => { Math.random = () => { throw new Error('Nessun dado previsto') } }); await apply(d)
  await expect(d.getByRole('alert')).toContainText(invalid === 'lattice' ? 'Reticolo' : 'Mancano'); expect(await read(page)).toEqual(before)
})

for (const mode of ['board', 'hunt'] as const) test(`${mode}: salvataggio concorrente blocca prima del riposo`, async ({ page }) => {
  await seed(page, { board: mode === 'board' }); const d = await open(page); if (mode === 'board') await access(d)
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.notes = 'Nota esterna'; localStorage.setItem(k, JSON.stringify(c)); Math.random = () => { throw new Error('Nessun dado previsto') } })
  const before = await read(page); await apply(d); await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})

test('Ikonis: scambiare un potenziamento richiede l’interludio confermato', async ({ page }) => {
  await seed(page, { board: true, installed: true }); await page.goto('/#/campagna/strumenti')
  const m = page.locator('details', { has: page.getByText('Modulo La Scheda Madre', { exact: true }) }); await m.locator('summary').click()
  const swap = m.getByRole('checkbox', { name: 'Potenziamento inventato', exact: true }); await swap.click()
  await expect(m.getByRole('alert')).toContainText('interludio'); expect((await read(page)).campaign.motherboard.pcs.p.upgrades[0].installed).toBe(false)
  await m.getByRole('checkbox', { name: 'Confermo che PG inventato si trova durante un interludio per scambiare potenziamenti', exact: true }).check(); await swap.check()
  expect((await read(page)).campaign.motherboard.pcs.p.upgrades[0].installed).toBe(true)
})

test('Caccia: saturazione nel riposo con massimo dei d12, unico aggiornamento, Undo e ricarica', async ({ page }, info) => {
  await seed(page, { value: 3 }); const before = await read(page); let d = await open(page)
  await table(d).fill('3 9 2 5')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`kudamat-${width}.png`) }) }
  await apply(d); await expect(d).toContainText('Potere di Kudamat +9'); const after = await read(page)
  expect(after.campaign.trackers.map((t: { value: number }) => t.value)).toEqual([99, 1]); expect(after.pcs[1]).toEqual(before.pcs[1])
  await close(d); await page.keyboard.press('Control+z'); expect((await read(page)).campaign).toEqual(before.campaign)
  d = await open(page); await table(d).fill('3 9 2 5'); await apply(d); await close(d); const saved = await read(page); await page.reload(); expect((await read(page)).campaign).toEqual(saved.campaign)
})

test('Caccia: d12 incompleti bloccano prima delle cure e dei dadi', async ({ page }) => {
  await seed(page, { value: 3 }); const d = await open(page); await table(d).fill('3 9'); const before = await read(page)
  await page.evaluate(() => { Math.random = () => { throw new Error('Nessun dado previsto') } }); await apply(d)
  await expect(d.getByRole('alert')).toContainText('4 risultati'); expect(await read(page)).toEqual(before)
})

test('Caccia: riposo breve interrotto registra solo la casella, senza cure', async ({ page }) => {
  await seed(page); const d = await open(page); await d.getByRole('checkbox', { name: /^Interrotto/ }).check(); await apply(d)
  const state = await read(page); expect(state.pcs[0].hpMarked).toBe(3); expect(state.campaign.trackers[1].value).toBe(2); expect(state.fear).toBe(0)
})

test('Intermezzo: un riposo lungo non segna Accumulo', async ({ page }) => {
  await seed(page, { interlude: true }); const d = await open(page); await d.getByRole('button', { name: 'Riposo lungo (alcune ore)', exact: true }).click(); await apply(d)
  expect((await read(page)).campaign.trackers[1].value).toBe(1)
})

test('Caccia: montaggio esteso richiede una scelta esplicita dei riposi', async ({ page }) => {
  await seed(page); const d = await open(page); await d.getByRole('button', { name: 'Interludio esteso (giorni)', exact: true }).click(); const before = await read(page); await apply(d)
  await expect(d.getByRole('alert')).toContainText('montaggio'); expect(await read(page)).toEqual(before)
  await d.getByRole('combobox', { name: 'Riposi nel montaggio', exact: true }).selectOption('long'); await apply(d)
  expect((await read(page)).campaign.trackers[1].value).toBe(3)
})

for (const result of ['cancel', 'stale'] as const) test(`Colosso sconfitto: ${result} prima dei d12`, async ({ page }) => {
  await seed(page); await page.goto('/#/campagna/strumenti'); const p = page.locator('details', { has: page.getByText('Il Risveglio di Kudamat', { exact: true }) }); await p.locator('summary').click()
  await page.evaluate(() => { Math.random = () => { throw new Error('Nessun dado prima della conferma') } }); const before = await read(page)
  await p.getByRole('button', { name: 'Colosso sconfitto', exact: true }).click(); const d = page.getByRole('alertdialog')
  if (result === 'cancel') { await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before) }
  else { await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.notes = 'Modifica esterna'; localStorage.setItem(k, JSON.stringify(c)) }); const changed = await read(page); await d.getByRole('button', { name: 'Conferma', exact: true }).click(); await expect(p.getByRole('status')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(changed) }
})
