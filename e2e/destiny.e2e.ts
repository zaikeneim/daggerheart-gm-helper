import { expect, type Page, test } from '@playwright/test'

async function setup(page: Page, level = 8, counts = [0, 0, 0, 0]) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ level, counts }) => {
    const key = 'daggerheart-gm-helper:', pcs = JSON.parse(localStorage.getItem(`${key}pcs`)!), c = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    pcs[0].level = level; c.notes = 'SEGRETO DESTINO GM inventato'
    c.trackers = counts.map((value, i) => ({ id: `d${i + 1}`, name: `Traccia inventata ${i + 1}`, rule: `doom-${i + 1}`, value, perPc: false, pcValues: {}, min: 0, max: null, sessionReset: 'none', note: '' }))
    localStorage.setItem(`${key}pcs`, JSON.stringify(pcs)); localStorage.setItem(`${key}campaign`, JSON.stringify(c)); localStorage.setItem(`${key}session`, '4'); localStorage.setItem(`${key}fear`, '2')
  }, { level, counts })
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
async function open(page: Page) {
  await page.getByRole('button', { name: 'Gestisci Traccia del Destino' }).click()
  const dialog = page.getByRole('dialog', { name: 'Traccia del Destino', exact: true })
  await expect(dialog).toBeVisible(); return dialog
}
async function confirm(page: Page, name: string) {
  const dialog = page.getByRole('dialog', { name: 'Traccia del Destino', exact: true })
  await dialog.getByRole('checkbox', { name: 'Confermo le caselle e il momento della risoluzione, non ancora applicata' }).check()
  await dialog.getByRole('button', { name, exact: true }).click()
}
async function activate(page: Page) {
  const dialog = await open(page)
  await confirm(page, 'Attiva la traccia strutturata'); await dialog.getByRole('button', { name: 'Chiudi', exact: true }).filter({ hasText: 'Chiudi' }).click()
}
const saved = (page: Page) => page.evaluate(() => ({ campaign: JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), log: localStorage.getItem('daggerheart-gm-helper:log') }))

test('attivazione annullabile, prerequisiti, rango e sessione unica con persistenza', async ({ page }) => {
  await setup(page, 1)
  const before = await saved(page), draft = await open(page)
  await expect(draft.getByRole('checkbox', { name: 'Rango 1 · Casella 2', exact: true })).toBeDisabled()
  await draft.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await saved(page)).toEqual(before)
  await activate(page)
  const dialog = await open(page)
  await dialog.locator('summary').filter({ hasText: 'Rango 2 ·' }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Rango 2 · Casella 1', exact: true })).toBeDisabled()
  await dialog.locator('summary').filter({ hasText: 'Rango 1 ·' }).click()
  await dialog.getByRole('checkbox', { name: 'Rango 1 · Casella 1', exact: true }).check()
  await confirm(page, 'Registra fine sessione una volta')
  await expect(dialog.getByRole('status')).toContainText('sessione 4')
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).filter({ hasText: 'Chiudi' }).click()
  const after = await saved(page)
  expect(after.campaign.destiny.marked).toEqual(['1.1']); expect(after.campaign.destiny.resolvedSessions).toEqual([4]); expect(after.fear).toBe(2); expect(after.pcs).toEqual(before.pcs)
  const repeat = await open(page)
  await repeat.getByRole('checkbox', { name: 'Rango 1 · Casella 2', exact: true }).check()
  await confirm(page, 'Registra fine sessione una volta')
  await expect(repeat.getByRole('alert')).toContainText('Sessione già risolta')
  expect(await saved(page)).toEqual(after)
  await repeat.getByRole('button', { name: 'Annulla', exact: true }).click(); await page.reload()
  await expect(page.getByRole('button', { name: 'Elimina Traccia inventata 1', exact: true })).toBeDisabled()
  const players = await page.context().newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('SEGRETO DESTINO GM'); await expect(players.locator('body')).not.toContainText('Traccia del Destino')
})

test('ricostruzione storica e annidamento: nessun addebito della Paura passata, layout desktop', async ({ page }, info) => {
  await setup(page, 8, [0, 0, 0, 3])
  const dialog = await open(page)
  await confirm(page, 'Attiva la traccia strutturata')
  await expect(dialog.getByRole('alert')).toContainText('non corrispondono')
  await dialog.locator('summary').filter({ hasText: 'Rango 4 ·' }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 12', exact: true })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 10', exact: true }).check()
  await expect(dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 11', exact: true })).toBeEnabled()
  await dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 11', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 12', exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`destiny-${width}.png`) })
    const bounds = await dialog.boundingBox(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    const heading = await dialog.getByRole('heading', { name: 'Traccia del Destino', exact: true }).boundingBox()
    expect(heading!.y).toBeGreaterThanOrEqual(0); expect(heading!.y + heading!.height).toBeLessThanOrEqual(1000)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await confirm(page, 'Attiva la traccia strutturata')
  const after = await saved(page)
  expect(after.campaign.destiny.marked).toEqual(['4.10', '4.10.1', '4.10.1.1']); expect(after.fear).toBe(2)
})

test('deroga motivata e rettifica: Paura cumulativa una volta, nessuna restituzione', async ({ page }) => {
  await setup(page); await activate(page)
  const dialog = await open(page)
  await dialog.locator('summary').filter({ hasText: 'Rango 4 ·' }).click()
  await dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 1', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Rango 4 · Casella 2', exact: true }).check()
  const before = await saved(page)
  await confirm(page, 'Registra fine sessione una volta')
  await expect(dialog.getByRole('alert')).toContainText('deroga'); expect(await saved(page)).toEqual(before)
  await dialog.getByRole('checkbox', { name: 'Deroga di ritmo del GM: nessuna casella o più di una' }).check()
  await dialog.getByLabel('Motivazione privata della conferma').fill('SEGRETO RITMO inventato')
  await confirm(page, 'Registra fine sessione una volta')
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).filter({ hasText: 'Chiudi' }).click()
  expect((await saved(page)).fear).toBe(3)
  const correction = await open(page)
  await correction.getByRole('button', { name: 'Rettifica GM', exact: true }).click()
  await correction.locator('summary').filter({ hasText: 'Rango 4 ·' }).click()
  await correction.getByRole('checkbox', { name: 'Rango 4 · Casella 1', exact: true }).uncheck()
  await correction.getByRole('checkbox', { name: 'Rango 4 · Casella 2', exact: true }).uncheck()
  await correction.getByLabel('Motivazione privata della conferma').fill('SEGRETO RETTIFICA inventato')
  await confirm(page, 'Conferma rettifica senza ripetere effetti')
  const after = await saved(page)
  expect(after.fear).toBe(3); expect(after.campaign.destiny.resolvedSessions).toEqual([4]); expect(after.campaign.trackers[3].value).toBe(0)
  expect(after.log).not.toContain('SEGRETO RITMO'); expect(after.log).not.toContain('SEGRETO RETTIFICA')
})

test('salvataggio cambiato dopo l’apertura non viene sovrascritto dalla conferma', async ({ page }) => {
  await setup(page); await activate(page)
  const dialog = await open(page)
  await dialog.getByRole('checkbox', { name: 'Rango 1 · Casella 1', exact: true }).check()
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '7'))
  await confirm(page, 'Registra fine sessione una volta')
  await expect(dialog.getByRole('alert')).toContainText('altrove')
  const after = await saved(page); expect(after.fear).toBe(7); expect(after.campaign.destiny.marked).toEqual([])
})

test('riepilogo Sessione: anche il contatore precedente applica la Paura del quarto rango', async ({ page }) => {
  await setup(page, 8, [0, 0, 0, 2]); await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Traccia inventata 4 più', exact: true }).click()
  expect((await saved(page)).fear).toBe(4); expect((await saved(page)).campaign.trackers[3].value).toBe(3)
})
