import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, enabled = true, generic = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, generic }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const card = { id: 'own', card: { id: 'imp-invented', name: 'Carni Innaturali', domain: 'Dread', level: 8, type: 'Spell', recallCost: 1, source: 'import', text: 'GM_ONLY testo inventato per la prova.' }, inLoadout: true, exhausted: generic, tokens: 3, ...(enabled ? { mechanic: 'dread-unnatural-flesh' } : {}), ...(generic ? { usage: { max: 1, used: 1, refresh: 'longRest', hopeCost: 1, stressCost: 1, armorCost: 0 } } : {}) }
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...base, id: 'p', name: 'Mago inventato', level: 8, classId: 'wizard', subclass: 'Scuola della Conoscenza', hope: 4, armorMarked: 2, stressMarked: 3, domainCards: [card], notes: 'GM_ONLY note' }, { ...base, id: 'out', name: 'Assente inventato', hope: 5 }]))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.adventures = [{ adventureId: 'invented', title: 'Prova originale', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(campaign)); localStorage.setItem(`${k}fear`, '4')
  }, { enabled, generic })
  await page.goto('/#/pg/p/origini'); await page.reload()
}
const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function dice(page: Page, reaction = false, hope = '2', fear = '11') {
  await page.goto('/#/sessione'); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  if (reaction) await d.getByLabel('Tiro di reazione', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill(hope); await d.getByLabel('Dado Paura', { exact: true }).fill(fear)
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  return d
}
async function open(page: Page) {
  await page.getByRole('button', { name: 'Carni Innaturali · recupera Armatura…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Carni Innaturali · recupero Armatura', exact: true })
}
test('automatismo esplicito, conferma sostituzione generica, persistenza e riserva senza doppio bonus', async ({ page }, info) => {
  await seed(page, false, true)
  const before = await read(page), label = page.getByLabel('Automatismi verificati · Carni Innaturali', { exact: true })
  await expect(label).not.toBeChecked(); await label.click()
  let modal = page.getByRole('alertdialog', { name: 'Attivare gli automatismi di Carni Innaturali?', exact: true })
  await modal.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  await label.click(); modal = page.getByRole('alertdialog', { name: 'Attivare gli automatismi di Carni Innaturali?', exact: true })
  await expect(modal).toContainText('limiti e costi generici'); await modal.getByRole('button', { name: 'Attiva automatismi', exact: true }).click()
  let pc = (await read(page)).pcs[0]
  expect(pc.domainCards[0]).toMatchObject({ mechanic: 'dread-unnatural-flesh', tokens: 3, exhausted: false }); expect(pc.domainCards[0].usage).toBeUndefined()
  expect(pc.armor).toEqual(before.pcs[0].armor); expect(pc.hope).toBe(4); expect(pc.stressMarked).toBe(3)
  await expect(page.getByRole('button', { name: 'Limiti e costi…', exact: true })).toHaveCount(0)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`carni-carta-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await page.reload(); await expect(label).toBeChecked()
  await page.getByRole('button', { name: '→ Riserva', exact: true }).click()
  const roller = await dice(page); await expect(page.getByRole('button', { name: 'Carni Innaturali · recupera Armatura…', exact: true })).toHaveCount(0)
  await roller.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/pg/p/origini'); await label.click()
  modal = page.getByRole('alertdialog', { name: 'Disattivare gli automatismi della carta?', exact: true })
  await modal.getByRole('button', { name: 'Disattiva automatismi', exact: true }).click()
  pc = (await read(page)).pcs[0]; expect(pc.domainCards[0].mechanic).toBeUndefined(); expect(pc.armorMarked).toBe(2); expect(pc.hope).toBe(4)
})
test('Paura: annullamento e recupero unico senza ripetere premi o esporre note GM', async ({ page, context }, info) => {
  await seed(page); await dice(page)
  const before = await read(page); expect(before.fear).toBe(5)
  let d = await open(page); await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await expect(d.getByRole('button', { name: 'Spendi 2 Speranze e recupera 1 Armatura', exact: true })).toBeDisabled()
  await d.getByLabel('Confermo il tiro con Paura e il recupero non ancora applicato', { exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`carni-recupero-${width}.png`) })
    const b = await d.boundingBox(); expect(b!.x).toBeGreaterThanOrEqual(0); expect(b!.x + b!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Spendi 2 Speranze e recupera 1 Armatura', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Recuperata 1 Casella Armatura, spese 2 Speranze')
  const after = await read(page); expect(after.pcs[0]).toMatchObject({ hope: 2, armorMarked: 1, stressMarked: 3, hpMarked: 0 })
  expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.fear).toBe(5)
  expect(after.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  await d.getByLabel('Chiudi', { exact: true }).click(); await expect(page.getByRole('button', { name: 'Carni Innaturali · recupera Armatura…', exact: true })).toHaveCount(0)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await page.reload(); expect((await read(page)).pcs[0]).toMatchObject({ hope: 2, armorMarked: 1, domainCards: [{ mechanic: 'dread-unnatural-flesh' }] })
})
test('reazione con Paura paga solo la carta; Speranza e critico non propongono il recupero', async ({ page }) => {
  await seed(page); const d = await dice(page, true)
  expect((await read(page)).fear).toBe(4)
  const modal = await open(page); await modal.getByLabel('Confermo il tiro con Paura e il recupero non ancora applicato', { exact: true }).check()
  await modal.getByRole('button', { name: 'Spendi 2 Speranze e recupera 1 Armatura', exact: true }).click(); await modal.getByLabel('Chiudi', { exact: true }).click()
  expect((await read(page)).pcs[0]).toMatchObject({ hope: 2, armorMarked: 1 }); expect((await read(page)).fear).toBe(4)
  for (const [hope, fear] of [['11', '2'], ['6', '6']]) {
    await d.getByLabel('Dado Speranza', { exact: true }).fill(hope); await d.getByLabel('Dado Paura', { exact: true }).fill(fear)
    await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Carni Innaturali · recupera Armatura…', exact: true })).toHaveCount(0)
  }
})
test('recupero obsoleto non sovrascrive la scheda salvata da un’altra finestra', async ({ page, context }) => {
  await seed(page); await dice(page); const modal = await open(page)
  await modal.getByLabel('Confermo il tiro con Paura e il recupero non ancora applicato', { exact: true }).check()
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hope = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  await other.close(); const before = await read(page)
  await modal.getByRole('button', { name: 'Spendi 2 Speranze e recupera 1 Armatura', exact: true }).click()
  await expect(modal.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra'); expect(await read(page)).toEqual(before)
})
