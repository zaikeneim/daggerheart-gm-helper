import { expect, test, type Locator, type Page } from '@playwright/test'

const names = ['Ada inventata', 'Berto inventato']
async function seed(page: Page, options: { otherFrame?: boolean; courage?: boolean; hope?: number; scars?: number } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = ['p', 'q', 'r'].map((id, i) => ({ ...base, id, name: ['Ada inventata', 'Berto inventato', 'Assente inventato'][i], classId: 'warrior', subclass: options.courage && i === 0 ? 'Chiamata del Coraggio' : '', subclassStage: options.courage && i === 0 ? 'specialization' : 'foundation', coreRules: 'manual', level: 3, hpMax: 6, hpMarked: options.courage && i === 0 ? 4 : 3, stressMax: 6, stressMarked: 3, hope: options.hope ?? 2, scars: options.scars ?? 0, armorMarked: 1, unconscious: false, dead: false, hf: {}, effects: [], resources: [], domainCards: [], classState: {}, companion: null, beastform: null }))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: options.otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    campaign.notes = 'PRIVATO: Umbra inventata'
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Avventura originale', status: 'active', pcIds: ['p', 'q'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    campaign.tables = [{ id: 'darkness', name: 'Oscurità in agguato', die: 12, afterRest: true, note: 'Nota inventata', entries: [{ from: 1, to: 12, text: 'Tabella generica inventata', fear: 9 }] }]
    localStorage.setItem(`${k}pcs`, JSON.stringify(pcs)); localStorage.setItem(`${k}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${k}fear`, '0'); localStorage.setItem(`${k}combat`, 'null'); localStorage.setItem(`${k}lastRoll`, 'null'); localStorage.setItem(`${k}log`, '[]')
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.evaluate(() => { Math.random = () => 0.5 })
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), campaign: JSON.parse(localStorage.getItem(`${k}campaign`)!), fear: Number(localStorage.getItem(`${k}fear`)), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), lastRoll: JSON.parse(localStorage.getItem(`${k}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) }
})
async function open(page: Page) {
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Riposo', exact: true })
  for (const name of names) for (const move of ['Prima', 'Seconda']) await d.getByLabel(`${move} mossa di ${name}`, { exact: true }).selectOption('none')
  return d
}
const prepare = async (d: Locator, where = 'away') => {
  await d.getByRole('combobox', { name: 'Pira Sacra', exact: true }).selectOption(where)
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
}
const rolls = async (d: Locator, gm: string, values: string[] = []) => {
  await d.getByRole('spinbutton', { name: 'D12 Oscurità del GM', exact: true }).fill(gm)
  for (let i = 0; i < values.length; i++) await d.getByRole('spinbutton', { name: `Risultato Veglia di ${names[i]}`, exact: true }).fill(values[i])
  await d.getByRole('button', { name: 'Conferma o tira i dadi dell’Oscurità', exact: true }).click()
}

test('Veglia consuma una mossa; riposo e scelta del massimo restano senza scritture fino alla conferma', async ({ page }, info) => {
  await seed(page)
  const before = await read(page), d = await open(page)
  for (const name of names) await d.getByLabel(`Prima mossa di ${name}`, { exact: true }).selectOption('watch')
  await d.getByLabel('Seconda mossa di Ada inventata', { exact: true }).selectOption('stress')
  await d.getByLabel('Dado mossa 2 di Ada inventata', { exact: true }).fill('1')
  await prepare(d); expect(await read(page)).toEqual(before)
  await rolls(d, '1', ['5', '12']); expect(await read(page)).toEqual(before)
  await d.getByRole('checkbox', { name: 'Sostituisci con il risultato più alto di Veglia', exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`umbra-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hpMarked: 3, stressMarked: 0, hope: 3 }); expect(after.pcs[1]).toMatchObject({ hpMarked: 3, stressMarked: 3, hope: 3 })
  expect(after.pcs[2]).toEqual(before.pcs[2]); expect(after.fear).toBe(3); expect(after.lastRoll).toBeNull()
  expect(after.log.filter((e: { kind: string }) => e.kind === 'rest')).toHaveLength(1)
  await expect(d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true })).toHaveCount(0)
  await expect(d).not.toContainText('Tabella generica inventata')
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('la sentinella può conservare il dado migliore del GM; il premio rispetta le Cicatrici', async ({ page }) => {
  await seed(page, { hope: 4, scars: 2 })
  const d = await open(page); await d.getByLabel('Prima mossa di Ada inventata', { exact: true }).selectOption('watch')
  await prepare(d); await rolls(d, '12', ['1'])
  await expect(d.getByRole('checkbox', { name: 'Sostituisci con il risultato più alto di Veglia', exact: true })).not.toBeChecked()
  await d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true }).click()
  expect((await read(page)).pcs[0].hope).toBe(4)
})

test('Pira Sacra: nessuna tabella ma normale Paura del riposo breve o lungo', async ({ page }) => {
  for (const long of [false, true]) {
    await seed(page); const d = await open(page)
    if (long) await d.getByRole('button', { name: 'Riposo lungo (alcune ore)', exact: true }).click()
    await prepare(d, 'near')
    await expect(d).toContainText('Pira Sacra vicina: nessun tiro')
    await expect(d.getByRole('button', { name: 'Conferma o tira i dadi dell’Oscurità', exact: true })).toHaveCount(0)
    expect((await read(page)).fear).toBe(long ? 5 : 3)
    await d.getByLabel('Chiudi', { exact: true }).click()
  }
})

test('senza Veglia il d12 aggiunge solo la Paura prevista; esito mostruoso non crea avversari da solo', async ({ page }) => {
  for (const [value, fear] of [['1', 3], ['3', 5], ['6', 4], ['10', 3]] as const) {
    await seed(page); const d = await open(page); await prepare(d); await rolls(d, value)
    await expect(d.getByRole('checkbox', { name: 'Sostituisci con il risultato più alto di Veglia', exact: true })).toHaveCount(0)
    await d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true }).click()
    const after = await read(page); expect(after.fear).toBe(fear); expect(after.combat).toBeNull(); expect(after.pcs[0].hope).toBe(2)
    await d.getByLabel('Chiudi', { exact: true }).click()
  }
})

test('luogo obbligatorio e dadi invalidi bloccano senza consumare il riposo; annullare scarta anche i recuperi', async ({ page }) => {
  await seed(page); const before = await read(page), d = await open(page)
  await d.getByLabel('Prima mossa di Ada inventata', { exact: true }).selectOption('wounds')
  await d.getByLabel('Dado mossa 1 di Ada inventata', { exact: true }).fill('4')
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Pira Sacra'); expect(await read(page)).toEqual(before)
  await prepare(d); await rolls(d, '13'); await expect(d.getByRole('alert')).toContainText('da 1 a 12')
  expect(await read(page)).toEqual(before)
  await d.getByRole('button', { name: 'Annulla questo riposo', exact: true }).click(); expect(await read(page)).toEqual(before)
})

test('riposo breve interrotto non tira Oscurità; lungo interrotto risolve come breve', async ({ page }) => {
  await seed(page); let d = await open(page)
  await d.getByRole('checkbox', { name: /^Interrotto/ }).check()
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect((await read(page)).fear).toBe(0); await expect(d).toContainText('Riposo breve interrotto')
  await d.getByLabel('Chiudi', { exact: true }).click()
  await seed(page); d = await open(page)
  await d.getByRole('button', { name: 'Riposo lungo (alcune ore)', exact: true }).click()
  await d.getByRole('checkbox', { name: /^Interrotto/ }).check()
  await prepare(d); await rolls(d, '3'); await d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true }).click()
  expect((await read(page)).fear).toBe(5)
})

test('salvataggio concorrente prima dei dadi o della conferma blocca l’intero riposo', async ({ page }) => {
  for (const afterDice of [false, true]) {
    await seed(page); const d = await open(page); await prepare(d)
    if (afterDice) await rolls(d, '12')
    await page.evaluate(() => { const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!); pcs[0].hope = 1; localStorage.setItem(key, JSON.stringify(pcs)) })
    const before = await read(page)
    await d.getByRole('button', { name: afterDice ? 'Applica riposo e Oscurità' : 'Conferma o tira i dadi dell’Oscurità', exact: true }).click()
    await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
    await d.getByRole('button', { name: 'Annulla questo riposo', exact: true }).click()
  }
})

test('d20 di Veglia dopo il riposo: risultato oltre tabella richiede esito concordato', async ({ page }) => {
  await seed(page, { courage: true }); const d = await open(page)
  await d.getByLabel('Prima mossa di Ada inventata', { exact: true }).selectOption('watch')
  await prepare(d); await d.getByRole('combobox', { name: 'Dado Speranza di Ada inventata', exact: true }).selectOption('20')
  await rolls(d, '1', ['19']); await d.getByRole('checkbox', { name: 'Sostituisci con il risultato più alto di Veglia', exact: true }).check()
  await expect(d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true })).toBeDisabled()
  await d.getByRole('combobox', { name: /^Esito concordato con il GM/ }).selectOption('12')
  await d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true }).click()
  expect((await read(page)).pcs[0].hope).toBe(3); await expect(d).toContainText('esito concordato 12')
})

test('Undo ripristina risorse e Paura; schermo giocatori non mostra scelte o note private', async ({ page, context }) => {
  await seed(page); const before = await read(page), d = await open(page)
  await prepare(d); await rolls(d, '12'); await d.getByRole('button', { name: 'Applica riposo e Oscurità', exact: true }).click()
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  expect((await read(page)).fear).toBe(before.fear)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: Umbra inventata')
  await expect(players.getByRole('checkbox', { name: 'Sostituisci con il risultato più alto di Veglia', exact: true })).toHaveCount(0)
})

test('altro modello conserva il riposo e le tabelle generiche senza aggiungere Veglia', async ({ page }) => {
  await seed(page, { otherFrame: true }); const d = await open(page)
  await expect(d.getByRole('combobox', { name: 'Pira Sacra', exact: true })).toHaveCount(0)
  expect(await d.getByLabel('Prima mossa di Ada inventata', { exact: true }).locator('option[value="watch"]').count()).toBe(0)
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d).toContainText('Oscurità in agguato'); expect((await read(page)).fear).toBe(3)
})
