import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, group = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((group) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = ['p', 'a', 'out'].map((id) => ({ ...base, id, name: `Eroe ${id} inventato`, classId: 'assassin', subclass: 'Gilda dei Carnefici', hope: 4, notes: 'GM_ONLY note', effects: group && id !== 'out' ? [1, 2].map((n) => ({ id: `hf:entry-exit:${id}-${n}`, name: `Entra & Esci · Via ${n} di ${id}`, source: 'Assassino', expires: 'manual', conditions: [] })) : [] }))
    localStorage.setItem(`${k}pcs`, JSON.stringify(pcs))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.adventures = [{ adventureId: 'invented', title: 'Prova originale', status: 'active', pcIds: group ? ['p', 'a'] : ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(campaign)); localStorage.setItem(`${k}fear`, '4')
  }, group)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (p: Page) => p.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: JSON.parse(localStorage.getItem(`${k}fear`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
async function acquire(page: Page, label: string) {
  await page.getByRole('button', { name: 'Entra & Esci…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Entra & Esci', exact: true })
  await d.getByLabel('Riferimento dell’informazione (solo GM)', { exact: true }).fill(label)
  await d.getByLabel('Confermo luogo visibile, informazione del GM e costo di 1 Speranza', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
}
async function dice(page: Page) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  return d
}
async function rollValues(d: ReturnType<Page['getByRole']>, extra?: string) {
  await d.getByLabel('Dado Speranza', { exact: true }).fill('11'); await d.getByLabel('Dado Paura', { exact: true }).fill('2')
  if (extra) await d.getByLabel('Dado di vantaggio o svantaggio', { exact: true }).fill(extra)
}
test('informazioni parallele: titoli privati, costo per risposta e consumo della sola selezione', async ({ page, context }, info) => {
  await seed(page); await acquire(page, 'Percorso riservato A'); await acquire(page, 'Percorso riservato B')
  let out = await read(page); expect(out.pcs[0].hope).toBe(2); expect(out.pcs[0].effects).toHaveLength(2)
  expect(JSON.stringify(out.log)).not.toContain('Percorso riservato')
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('Percorso riservato')
  const d = await dice(page); await d.getByText('Informazioni di Entra & Esci (2)', { exact: true }).click()
  await d.getByLabel('Questo tiro usa: Entra & Esci · Percorso riservato A', { exact: true }).check(); await rollValues(d, '5')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`informazioni-parallele-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  out = await read(page); expect(out.pcs[0].hope).toBe(3); expect(out.pcs[0].effects).toHaveLength(1); expect(out.pcs[0].effects[0].name).toContain('Percorso riservato B')
  await d.getByLabel('Questo tiro si basa sull’informazione di Entra & Esci · vantaggio', { exact: true }).check(); await rollValues(d, '5')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  out = await read(page); expect(out.pcs[0].hope).toBe(4); expect(out.pcs[0].effects).toHaveLength(0)
  expect(out.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(2)
})
test('due informazioni nello stesso tiro: una fonte di vantaggio, annullata da uno svantaggio', async ({ page }) => {
  await seed(page); await acquire(page, 'Via inventata A'); await acquire(page, 'Via inventata B')
  const d = await dice(page); await d.getByText('Informazioni di Entra & Esci (2)', { exact: true }).click()
  for (const title of ['Via inventata A', 'Via inventata B']) await d.getByLabel(`Questo tiro usa: Entra & Esci · ${title}`, { exact: true }).check()
  await d.getByLabel('Svantaggi', { exact: true }).fill('1'); await rollValues(d)
  await expect(d.getByLabel('Dado di vantaggio o svantaggio', { exact: true })).toHaveCount(0)
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click(); await expect(d.getByText('15', { exact: true })).toBeVisible()
  expect((await read(page)).pcs[0].effects).toHaveLength(0)
})
test('Gruppo: ogni partecipante seleziona le proprie informazioni, anteprima pura e riferimenti non proiettati', async ({ page, context }, info) => {
  await seed(page, true); await dice(page); const before = await read(page)
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByLabel('Modalità', { exact: true }).selectOption('group'); await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) {
    await d.getByText(`Informazioni di Entra & Esci ${i} (2)`, { exact: true }).click()
    const id = i === 1 ? 'p' : 'a'
    await d.getByLabel(`Entra & Esci ${i}: Entra & Esci · Via 1 di ${id}`, { exact: true }).check()
    if (i === 1) await d.getByLabel('Entra & Esci 1: Entra & Esci · Via 2 di p', { exact: true }).check()
    await d.getByLabel(`Speranza ${i}`, { exact: true }).fill(i === 1 ? '11' : '3'); await d.getByLabel(`Paura ${i}`, { exact: true }).fill(i === 1 ? '2' : '8')
    await d.getByLabel(`d6 vantaggio/svantaggio ${i}`, { exact: true }).fill(i === 1 ? '5' : '4')
  }
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click(); expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    const labels = d.locator('.entry-exit-choices').first().locator('label')
    const first = await labels.nth(0).boundingBox(), second = await labels.nth(1).boundingBox()
    expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height)
    expect(await labels.evaluateAll((items) => items.every((el) => el.scrollWidth <= el.clientWidth))).toBe(true)
    await page.screenshot({ path: info.outputPath(`informazioni-gruppo-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  const out = await read(page); expect(out.pcs[0].effects).toHaveLength(0); expect(out.pcs[1].effects).toHaveLength(1); expect(out.pcs[1].effects[0].name).toBe('Entra & Esci · Via 2 di a')
  expect(out.pcs[2]).toEqual(before.pcs[2]); expect(out.pcs.map((p: { hope: number }) => p.hope)).toEqual([5, 4, 4])
  expect(JSON.stringify(out.log)).not.toContain('Via 1 di')
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('Via 2 di a')
})
