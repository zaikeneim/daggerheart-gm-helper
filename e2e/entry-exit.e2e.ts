import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { ready?: boolean; two?: boolean; multiclass?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = ['a', 'b', 'out'].map((id) => ({ ...base, id, name: id === 'a' ? 'Assassino inventato' : id === 'b' ? 'Alleato inventato' : 'Assente inventato', classId: options.multiclass ? 'warrior' : 'assassin', subclass: options.multiclass ? 'Chiamata del Coraggio' : 'Gilda dei Carnefici', level: 5, hope: 4, ...(options.multiclass ? { multiclass: { classId: 'assassin', subclass: 'Gilda degli Avvelenatori', spellcastTrait: 'knowledge' } } : {}), effects: options.ready && id !== 'out' ? [{ id: `hf:entry-exit:seed-${id}`, name: 'Entra & Esci · informazione pronta', source: 'Assassino', expires: 'manual', conditions: [] }] : [], notes: 'GM_ONLY informazione inventata' }))
    localStorage.setItem(`${k}pcs`, JSON.stringify(pcs))
    const c = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    c.adventures = [{ adventureId: 'invented', title: 'Prova originale', status: 'active', pcIds: options.two ? ['a', 'b'] : ['a'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(c)); localStorage.setItem(`${k}fear`, '4')
    localStorage.setItem(`${k}countdowns`, JSON.stringify([{ id: 'clock', name: 'Conto inventato', start: 6, current: 6, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }]))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), countdowns: JSON.parse(localStorage.getItem(`${k}countdowns`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function activate(page: Page) {
  await page.getByRole('button', { name: 'Entra & Esci…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Entra & Esci', exact: true })
  await d.getByLabel('Confermo luogo visibile, informazione del GM e costo di 1 Speranza', { exact: true }).check()
  return d
}
async function dice(page: Page) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return d
}
async function values(d: ReturnType<Page['getByRole']>, hope = '11', fear = '2', extra?: string) {
  await d.getByLabel('Dado Speranza', { exact: true }).fill(hope); await d.getByLabel('Dado Paura', { exact: true }).fill(fear)
  if (extra) await d.getByLabel('Dado di vantaggio o svantaggio', { exact: true }).fill(extra)
}
const infoLabel = 'Questo tiro si basa sull’informazione di Entra & Esci · vantaggio'

test('informazione pagata, tiro non pertinente intatto, vantaggio consumato solo sul tiro scelto', async ({ page }, testInfo) => {
  await seed(page)
  const before = await read(page); let c = await activate(page)
  await c.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  c = await activate(page); await c.getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  let state = await read(page); expect(state.pcs[0].hope).toBe(3)
  const id = state.pcs[0].effects.find((e: { id: string }) => e.id.startsWith('hf:entry-exit:')).id
  const d = await dice(page); await expect(d.getByLabel(infoLabel, { exact: true })).not.toBeChecked()
  await values(d, '2', '11'); await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  state = await read(page); expect(state.pcs[0].hope).toBe(3); expect(state.fear).toBe(5); expect(state.pcs[0].effects.some((e: { id: string }) => e.id === id)).toBe(true)
  await d.getByLabel(infoLabel, { exact: true }).check(); await values(d, '11', '2', '5')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: testInfo.outputPath(`informazione-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await expect(d.getByText('20', { exact: true })).toBeVisible()
  await expect(d.getByLabel(infoLabel, { exact: true })).toHaveCount(0)
  state = await read(page); expect(state.pcs[0].hope).toBe(4); expect(state.pcs[0].effects.some((e: { id: string }) => e.id === id)).toBe(false)
  expect(state.pcs.slice(1)).toEqual(before.pcs.slice(1)); expect(state.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(2)
  await d.getByLabel('Chiudi', { exact: true }).click(); c = await activate(page)
  await c.getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  state = await read(page); expect(state.pcs[0].hope).toBe(3); expect(state.pcs[0].effects.filter((e: { id: string }) => e.id.startsWith('hf:entry-exit:'))).toHaveLength(1)
  await page.reload(); expect((await read(page)).pcs[0].effects.some((e: { id: string }) => e.id.startsWith('hf:entry-exit:'))).toBe(true)
})
test('reazione pertinente senza premi ordinari; anteprima senza applicazione non consuma l’informazione', async ({ page }) => {
  await seed(page, { ready: true }); const d = await dice(page)
  await d.getByLabel('Tiro di reazione', { exact: true }).check(); await d.getByLabel(infoLabel, { exact: true }).check(); await values(d, '11', '2', '3')
  await d.getByLabel('Applica Speranza/Paura', { exact: true }).uncheck(); const before = await read(page)
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await expect(d.getByRole('alert')).toContainText('Applica Speranza/Paura attivo')
  expect(await read(page)).toEqual(before)
  await d.getByLabel('Applica Speranza/Paura', { exact: true }).check(); await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  const out = await read(page); expect(out.pcs[0].hope).toBe(4); expect(out.fear).toBe(4)
  expect(out.pcs[0].effects.some((e: { id: string }) => e.id.startsWith('hf:entry-exit:'))).toBe(false)
  expect(out.log.filter((e: { data?: { roll?: { reaction?: boolean } } }) => e.data?.roll?.reaction)).toHaveLength(1)
})

async function group(page: Page) {
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByLabel('Modalità', { exact: true }).selectOption('group'); await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) {
    await d.getByLabel(`Entra & Esci ${i} · il tiro si basa sull’informazione, con vantaggio`, { exact: true }).check()
    await d.getByLabel(`Speranza ${i}`, { exact: true }).fill(i === 1 ? '11' : '3')
    await d.getByLabel(`Paura ${i}`, { exact: true }).fill(i === 1 ? '2' : '8')
    await d.getByLabel(`d6 vantaggio/svantaggio ${i}`, { exact: true }).fill(i === 1 ? '4' : '2')
  }
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  return d
}
test('Gruppo: anteprima annullabile, fonti individuali consumate insieme e un solo premio del leader', async ({ page, context }, testInfo) => {
  await seed(page, { ready: true, two: true }); await dice(page); const before = await read(page)
  let d = await group(page); expect(await read(page)).toEqual(before)
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await group(page)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: testInfo.outputPath(`informazione-gruppo-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  await expect(d.getByRole('button', { name: 'Esito applicato una sola volta', exact: true })).toBeDisabled()
  const out = await read(page); expect(out.pcs.map((p: { hope: number }) => p.hope)).toEqual([5, 4, 4]); expect(out.fear).toBe(4)
  expect(out.pcs.slice(0, 2).some((p: { effects: { id: string }[] }) => p.effects.some((e) => e.id.startsWith('hf:entry-exit:')))).toBe(false)
  expect(out.pcs[2]).toEqual(before.pcs[2]); expect(out.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})
test('cooperazione: un conto aggiornato altrove invalida la conferma senza consumare informazioni', async ({ page, context }) => {
  await seed(page, { ready: true, two: true }); await dice(page); const d = await group(page)
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const k = 'daggerheart-gm-helper:countdowns', clocks = JSON.parse(localStorage.getItem(k)!); clocks[0].current = 3; localStorage.setItem(k, JSON.stringify(clocks)) }); await other.close()
  const before = await read(page)
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra'); expect(await read(page)).toEqual(before)
})
test('Assassino secondario: costo e informazione disponibili dalla Base senza privilegi della Speranza', async ({ page }) => {
  await seed(page, { multiclass: true }); const c = await activate(page)
  await c.getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  const out = await read(page); expect(out.pcs[0].hope).toBe(3); expect(out.pcs[0].effects.some((e: { id: string }) => e.id.startsWith('hf:entry-exit:'))).toBe(true)
})
