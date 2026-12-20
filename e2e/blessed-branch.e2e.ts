import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, otherFrame = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((otherFrame) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = ['p', 'q', 'r', 'dead'].map((id, i) => ({ ...base, id, name: ['Ada inventata', 'Berto inventato', 'Assente inventato', 'Morto inventato'][i], hope: i === 1 ? 4 : 1, scars: i === 1 ? 1 : 0, hpMarked: i === 1 ? 6 : 2, hpMax: 6, unconscious: i === 1, dead: i === 3, resources: [], effects: [], companion: null }))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    campaign.notes = 'PRIVATO: Pira inventata'
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Avventura originale', status: 'active', pcIds: ['p', 'q', 'dead'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}pcs`, JSON.stringify(pcs)); localStorage.setItem(`${k}campaign`, JSON.stringify(campaign))
    localStorage.setItem(`${k}fear`, '2'); localStorage.setItem(`${k}combat`, 'null'); localStorage.setItem(`${k}lastRoll`, 'null'); localStorage.setItem(`${k}log`, '[]')
  }, otherFrame)
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), campaign: JSON.parse(localStorage.getItem(`${k}campaign`)!), fear: Number(localStorage.getItem(`${k}fear`)), combat: JSON.parse(localStorage.getItem(`${k}combat`)!), lastRoll: JSON.parse(localStorage.getItem(`${k}lastRoll`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) }
})
async function open(page: Page) {
  await page.getByRole('button', { name: 'Accendi un Ramo Benedetto…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Accensione del Ramo Benedetto', exact: true })
}

test('accensione esplicita: soli presenti, limiti, nessun altro costo e persistenza', async ({ page }, info) => {
  await seed(page); const before = await read(page), d = await open(page)
  const apply = d.getByRole('button', { name: 'Applica la Speranza ai presenti', exact: true })
  await expect(apply).toBeDisabled()
  await expect(d.getByRole('checkbox', { name: /Assente|Morto/ })).toHaveCount(0)
  await d.getByRole('checkbox', { name: /^Ada/ }).check()
  await d.getByRole('checkbox', { name: /^Confermo/ }).check()
  await d.getByRole('checkbox', { name: /^Berto/ }).check()
  await expect(d.getByRole('checkbox', { name: /^Confermo/ })).not.toBeChecked()
  await expect(apply).toBeDisabled()
  await d.getByLabel('Luogo o nome della Pira (facoltativo)').fill('Radura inventata')
  await d.getByRole('checkbox', { name: /^Confermo/ }).check()
  expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`pyre-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await apply.click()
  const after = await read(page)
  expect(after.pcs).toEqual(before.pcs.map((pc: { id: string; hope: number }) => ({ ...pc, hope: pc.id === 'p' ? 4 : pc.id === 'q' ? 5 : pc.hope })))
  expect({ ...after, pcs: before.pcs, log: before.log }).toEqual(before)
  expect(after.log).toHaveLength(1)
  await expect(d.getByRole('status')).toContainText('Berto inventato +1 Speranze (5/5)')
  await expect(d.getByRole('status')).toContainText('Radura inventata')
  await expect(apply).toHaveCount(0)
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('annullare non scrive e un PG non selezionato resta invariato', async ({ page }) => {
  await seed(page); const before = await read(page); let d = await open(page)
  await d.getByRole('checkbox', { name: /^Ada/ }).check()
  await d.getByRole('checkbox', { name: /^Confermo/ }).check()
  await d.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
  d = await open(page)
  await expect(d.getByRole('checkbox', { name: /^Ada/ })).not.toBeChecked()
  await d.getByRole('checkbox', { name: /^Ada/ }).check()
  await d.getByRole('checkbox', { name: /^Confermo/ }).check()
  await d.getByRole('button', { name: 'Applica la Speranza ai presenti', exact: true }).click()
  const after = await read(page)
  expect(after.pcs[0].hope).toBe(4); expect(after.pcs.slice(1)).toEqual(before.pcs.slice(1))
})

for (const key of ['pcs', 'campaign'] as const) test(`salvataggio concorrente di ${key} blocca tutta l’accensione`, async ({ page }) => {
  await seed(page); const d = await open(page)
  await d.getByRole('checkbox', { name: /^Ada/ }).check(); await d.getByRole('checkbox', { name: /^Confermo/ }).check()
  await page.evaluate((key) => {
    const k = `daggerheart-gm-helper:${key}`, value = JSON.parse(localStorage.getItem(k)!)
    if (key === 'pcs') value[0].hope = 2
    else value.notes = 'Modifica concorrente'
    localStorage.setItem(k, JSON.stringify(value))
  }, key)
  const before = await read(page)
  await d.getByRole('button', { name: 'Applica la Speranza ai presenti', exact: true }).click()
  await expect(d.getByRole('alert')).toBeVisible(); expect(await read(page)).toEqual(before)
})

test('Undo ripristina insieme tutti i presenti; schermo giocatori senza comandi o note private', async ({ page, context }) => {
  await seed(page); const before = await read(page), d = await open(page)
  await d.getByRole('checkbox', { name: /^Ada/ }).check(); await d.getByRole('checkbox', { name: /^Berto/ }).check()
  await d.getByRole('checkbox', { name: /^Confermo/ }).check()
  await d.getByRole('button', { name: 'Applica la Speranza ai presenti', exact: true }).click()
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.keyboard.press('Control+z')
  expect((await read(page)).pcs).toEqual(before.pcs)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: Pira inventata')
  await expect(players.getByRole('button', { name: /Accendi un Ramo/ })).toHaveCount(0)
})

test('altri modelli non espongono il Ramo Benedetto', async ({ page }) => {
  await seed(page, true)
  await expect(page.getByRole('button', { name: 'Accendi un Ramo Benedetto…', exact: true })).toHaveCount(0)
})
