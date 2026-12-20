import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Patto inventato', classId: 'warlock', subclass: "Patto dell'Ira", subclassStage: 'specialization', level: 5, hope: 2, hf: { favor: 5 }, notes: 'GM_ONLY patrono' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([pc, { ...base, id: 'ally', name: 'Alleato inventato' }, { ...base, id: 'out', name: 'Assente inventato', hope: 5, notes: 'GM_ONLY assente' }]))
    const c = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    c.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p', 'ally'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(c))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: 'GM_ONLY nemico', motives: '', attackName: 'Attacco originale', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro originale', startedAt: 0, gmActivations: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template, hpMarked: 1, stressMarked: 2, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY avversario' }] }))
    localStorage.setItem(`${k}fear`, '4')
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return dice
}
async function roll(dice: ReturnType<Page['getByRole']>, difficulty = '5') {
  await dice.getByLabel('Difficoltà', { exact: true }).fill(difficulty)
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('11')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) }
})
async function open(page: Page) {
  await page.getByRole('button', { name: 'Umilia i Miei Nemici…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Umilia i Miei Nemici · Patto inventato', exact: true })
}
async function choose(d: ReturnType<Page['getByRole']>, favor = '2') {
  await d.getByRole('combobox', { name: 'Bersaglio di Umilia i Miei Nemici', exact: true }).selectOption('a')
  await d.getByLabel('Favori per Umilia i Miei Nemici', { exact: true }).fill(favor)
  await d.getByLabel('Confermo bersaglio, momento e conseguenza non ancora risolta', { exact: true }).check()
}

test('Umilia: azione non offensiva, annullamento, costo unico e traboccamento senza ripetere l’attacco', async ({ page, context }, info) => {
  const dice = await seed(page); await roll(dice)
  const before = await read(page)
  let d = await open(page); await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await choose(d, '6')
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Favore insufficiente'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Favori per Umilia i Miei Nemici', { exact: true }).fill('2')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`umilia-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    const box = await d.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width)
  }
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Favori spesi: 2. Il bersaglio segna 1 Stress e 1 PF')
  await expect(d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true })).toHaveCount(0)
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ hope: 3, hf: { favor: 3 } })
  expect(after.pcs.slice(1)).toEqual(before.pcs.slice(1))
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 3, hpMarked: 2, acted: false })
  expect(after.fear).toBe(4); expect(after.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  await d.getByLabel('Chiudi', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Umilia i Miei Nemici…', exact: true })).toHaveCount(0)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('Umilia i Miei Nemici')
  await roll(dice); d = await open(page); await choose(d, '1')
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  expect((await read(page)).pcs[0].effects.filter((e: { id: string }) => e.id.startsWith('hf:humiliate:'))).toHaveLength(1)
})

test('Umilia conserva la natura del tiro: cambiare la casella Reazione prepara solo il prossimo', async ({ page }) => {
  const dice = await seed(page)
  await dice.getByLabel('Tiro di reazione', { exact: true }).check(); await roll(dice)
  await expect(page.getByRole('button', { name: 'Umilia i Miei Nemici…', exact: true })).toHaveCount(0)
  await dice.getByLabel('Tiro di reazione', { exact: true }).uncheck()
  await expect(page.getByRole('button', { name: 'Umilia i Miei Nemici…', exact: true })).toHaveCount(0)
  await roll(dice); await dice.getByLabel('Tiro di reazione', { exact: true }).check()
  const d = await open(page); await choose(d, '1')
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  expect((await read(page)).pcs[0].hf.favor).toBe(4)
})

test('Umilia senza Difficoltà: il successo richiede una conferma distinta', async ({ page }) => {
  const dice = await seed(page); await roll(dice, '')
  const before = await read(page), d = await open(page); await choose(d, '1')
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Conferma successo'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Confermo che il tiro senza Difficoltà è riuscito', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Favori spesi: 1. Il bersaglio segna 1 Stress')
})

test('Umilia: finestra obsoleta non sovrascrive Favori o scontro aggiornati altrove', async ({ page, context }) => {
  const dice = await seed(page); await roll(dice)
  const d = await open(page); await choose(d, '2')
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hf.favor = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  await other.close(); const before = await read(page)
  await d.getByRole('button', { name: 'Conferma Favori e conseguenza', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
})
