import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const pcKey = 'daggerheart-gm-helper:pcs', base = JSON.parse(localStorage.getItem(pcKey)!)[0]
    const a = { ...base, id: 'a', name: 'Coraggioso inventato', classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'specialization', hpMarked: 4, hope: 2, notes: 'GM_ONLY viaggio' }
    const b = { ...base, id: 'b', name: 'Compagna inventata', classId: 'bard', subclass: 'Oratore', hope: 3 }
    localStorage.setItem(pcKey, JSON.stringify([a, b, { ...base, id: 'outside', name: 'Assente inventato' }]))
    const key = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(key)!)
    c.trackers = [{ id: 'e', name: 'Viaggio originale', rule: 'endurance', value: 0, perPc: true, pcValues: { a: 6, b: 1, outside: 4 }, min: 0, max: 6, note: '', sessionReset: 'none' }]
    c.adventures = [{ adventureId: 'synthetic', title: 'Viaggio inventato', status: 'active', pcIds: ['a', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(key, JSON.stringify(c)); localStorage.setItem('daggerheart-gm-helper:fear', '2')
  })
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), tracker: JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).trackers[0], fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), log: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!) }))
async function open(page: Page) {
  await page.getByRole('button', { name: 'Esagono selvaggio', exact: true }).click()
  return page.getByRole('dialog', { name: 'Resistenza · esagono selvaggio', exact: true })
}
test('Resistenza: annullamento, d20 fisico per PG, nessun premio ordinario e ricaricamento', async ({ page, context }, info) => {
  await seed(page); const before = await read(page)
  let d = await open(page)
  await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page)
  await expect(d).not.toContainText('Assente inventato')
  await d.getByLabel('Dado Speranza di Coraggioso inventato', { exact: true }).selectOption('20')
  await expect(d.getByLabel('Dado Speranza di Compagna inventata', { exact: true }).locator('option[value="20"]')).toHaveCount(0)
  await d.getByLabel('Risultato fisico di Coraggioso inventato', { exact: true }).fill('21')
  await d.getByLabel('Risultato fisico di Compagna inventata', { exact: true }).fill('10')
  await d.getByLabel('Confermo l’ingresso in un nuovo esagono selvaggio, non ancora risolto', { exact: true }).check()
  await d.getByRole('button', { name: 'Risolvi la Resistenza una volta', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('non valido'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Risultato fisico di Coraggioso inventato', { exact: true }).fill('17')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); expect((await d.getByLabel('Dado Speranza di Coraggioso inventato', { exact: true }).boundingBox())!.width).toBeGreaterThan(280); await page.screenshot({ path: info.outputPath(`resistenza-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Risolvi la Resistenza una volta', exact: true }).click()
  await expect(d.getByRole('list', { name: 'Esito della Resistenza', exact: true })).toContainText('d20 = 17')
  const after = await read(page)
  expect(after.tracker.pcValues).toEqual({ a: 5, b: 0, outside: 4 }); expect(after.fear).toBe(2)
  expect(after.pcs[0]).toEqual(before.pcs[0]); expect(after.pcs[2]).toEqual(before.pcs[2]); expect(after.pcs[1].hope).toBe(3)
  expect(after.pcs[1].effects).toContainEqual(expect.objectContaining({ id: 'journey-endurance', conditions: ['vulnerable'] }))
  expect(after.log.filter((l: { kind: string }) => l.kind === 'roll').length).toBe(before.log.filter((l: { kind: string }) => l.kind === 'roll').length)
  await expect(d.getByRole('button', { name: 'Risolvi la Resistenza una volta', exact: true })).toHaveCount(0)
  await page.reload(); expect((await read(page)).tracker.pcValues).toEqual(after.tracker.pcValues)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})
test('Resistenza: dialogo obsoleto non sovrascrive il gruppo aggiornato altrove', async ({ page, context }) => {
  await seed(page); const d = await open(page), before = await read(page)
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!); pcs[0].hpMarked = 3; localStorage.setItem(key, JSON.stringify(pcs)) })
  await d.getByLabel('Confermo l’ingresso in un nuovo esagono selvaggio, non ancora risolto', { exact: true }).check()
  await d.getByRole('button', { name: 'Risolvi la Resistenza una volta', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra')
  const after = await read(page); expect(after.pcs[0].hpMarked).toBe(3); expect(after.tracker).toEqual(before.tracker); expect(after.fear).toBe(before.fear)
})
