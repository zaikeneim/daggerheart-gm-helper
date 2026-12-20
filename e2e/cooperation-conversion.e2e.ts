import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, mode = 'help') {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const traits = { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }
    const a = { ...base, id: 'a', name: 'Eroe inventato', traits, hope: 4, community: 'Affrancata', notes: 'GM_ONLY a', classState: { vanished: true, cloaked: true } }
    const b = { ...a, id: 'b', name: 'Alleato inventato', ancestry: 'Aetheris', classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'specialization', hf: { transformation: 'werewolf', wolfForm: true }, notes: 'GM_ONLY b' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([a, b, { ...a, id: 'c', name: 'Fonte inventata', ancestry: 'Aetheris' }, { ...a, id: 'absent', name: 'Assente inventato', ancestry: 'Aetheris' }]))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.adventures = [{ adventureId: 'invented', title: 'Originale', status: 'active', pcIds: ['a', 'b', 'c'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${k}campaign`, JSON.stringify(campaign)); localStorage.setItem(`${k}fear`, '4')
  })
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption(mode)
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await d.getByLabel('Speranza 1', { exact: true }).fill('2'); await d.getByLabel('Paura 1', { exact: true }).fill('8')
  if (mode === 'help') await d.getByLabel(/Aiuto d6 · valore al tavolo/).fill('4')
  else { await d.getByLabel('Speranza 2', { exact: true }).fill('2'); await d.getByLabel('Paura 2', { exact: true }).fill('8') }
  return d
}
const saved = (page: Page) => page.evaluate(() => {
  const read = (field: string) => JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${field}`)!)
  return { pcs: read('pcs'), fear: read('fear'), log: read('log'), last: read('lastRoll') }
})
const prepare = (d: Locator) => d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
const apply = (d: Locator) => d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
async function choose(d: Locator, name: string, value: string, confirm = true) {
  const g = d.getByRole('group', { name: `Conversione per ${name}`, exact: true })
  await g.getByText('Se il tiro è con Paura · privilegi HF', { exact: true }).click()
  await g.getByRole('combobox', { name: 'Conversione condizionale Paura in Speranza', exact: true }).selectOption(value)
  if (confirm) await g.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  return g
}

test('Aiuto: conferma separata, anteprima pura, un solo esito e persistenza privata', async ({ page, context }, info) => {
  const d = await seed(page); await prepare(d); const before = await saved(page)
  const g = await choose(d, 'Eroe inventato', 'freed:a', false)
  await expect(d.getByRole('group', { name: 'Conversione per Alleato inventato', exact: true })).toHaveCount(0)
  await expect(g.locator('option')).not.toContainText(['Assente inventato'])
  await apply(d); await expect(d.getByRole('alert')).toContainText('Conferma il privilegio'); expect(await saved(page)).toEqual(before)
  await g.getByLabel('Confermo il privilegio e, per Aura Benedetta, l’alleato Ravvicinato', { exact: true }).check()
  await expect(d.getByText(/Speranza 2, Paura 8 · Fallito con Speranza/)).toBeVisible()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await g.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    const box = await g.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath(`cooperazione-conversione-${width}.png`) })
  }
  await apply(d); const out = await saved(page)
  expect(out.pcs.map((p: { hope: number }) => p.hope)).toEqual([5, 3, 4, 4]); expect(out.fear).toBe(4)
  expect(out.pcs[0]).toMatchObject({ classState: { vanished: true }, resources: [{ id: 'hf:freeborne-hope', current: 0 }] })
  expect(out.pcs[3]).toEqual(before.pcs[3]); expect(out.log.filter((e: { data?: { roll?: unknown } }) => e.data?.roll)).toHaveLength(1)
  await expect(d.getByRole('button', { name: 'Esito applicato una sola volta', exact: true })).toBeDisabled()
  const player = await context.newPage(); await player.goto('/?schermo=giocatori')
  await expect(player.locator('body')).not.toContainText('GM_ONLY'); await expect(player.locator('body')).not.toContainText('Senza Vincoli')
  await page.reload(); expect((await saved(page)).pcs[0].resources[0].current).toBe(0)
})
test('Gruppo: conversione della sola reazione senza premi o Stress del Lupo', async ({ page }) => {
  const d = await seed(page, 'group'); await prepare(d); await choose(d, 'Alleato inventato', 'freed:b'); await apply(d)
  const out = await saved(page)
  expect(out.pcs[1]).toMatchObject({ hope: 4, stressMarked: 0, classState: { vanished: true }, resources: [{ id: 'hf:freeborne-hope', current: 0 }] })
  expect(out.pcs[0].hope).toBe(4); expect(out.fear).toBe(5); expect(out.last.kind).toBe('fear')
})
test('Gruppo: due scelte sulla stessa Aura rifiutate atomicamente, poi correggibili senza ritirare', async ({ page }) => {
  const d = await seed(page, 'group'); await prepare(d); const before = await saved(page)
  await choose(d, 'Eroe inventato', 'blessed:c'); const g = await choose(d, 'Alleato inventato', 'blessed:c')
  await apply(d); await expect(d.getByRole('alert')).toContainText('Conversione non disponibile'); expect(await saved(page)).toEqual(before)
  await g.getByRole('combobox').selectOption('freed:b'); await g.getByRole('checkbox').check(); await apply(d)
  const out = await saved(page); expect(out.fear).toBe(4); expect(out.pcs[0].hope).toBe(5); expect(out.pcs[1].hope).toBe(4)
  expect(out.pcs[2].resources).toContainEqual(expect.objectContaining({ id: 'hf:blessed-aura', current: 0 }))
})
test('Combinato: cambiare risultato scarta la conversione dell’altro tiro, non la paga', async ({ page }) => {
  const d = await seed(page, 'tag'); await prepare(d); await choose(d, 'Eroe inventato', 'freed:a')
  await d.getByRole('radio').nth(1).check()
  await expect(d.getByRole('group', { name: 'Conversione per Eroe inventato', exact: true })).toHaveCount(0)
  await choose(d, 'Alleato inventato', 'freed:b'); await apply(d)
  const out = await saved(page); expect(out.pcs.map((p: { hope: number }) => p.hope)).toEqual([2, 5, 4, 4]); expect(out.fear).toBe(4)
  expect((out.pcs[0].resources ?? []).some((r: { id: string }) => r.id === 'hf:freeborne-hope')).toBe(false)
  expect(out.pcs[1].resources).toContainEqual(expect.objectContaining({ id: 'hf:freeborne-hope', current: 0 }))
  expect(out.pcs[1].stressMarked).toBe(1)
})
test('Aiuto Incantato precede la conversione: cambio scelta senza consumo di Senza Vincoli', async ({ page }) => {
  const d = await seed(page); await d.getByLabel('Il beneficiario lancia un incantesimo (d8 del Primordiale)', { exact: true }).check()
  await d.getByLabel(/Aiuto d8 · valore al tavolo/).fill('4'); await prepare(d); await choose(d, 'Eroe inventato', 'freed:a')
  await d.getByRole('combobox', { name: 'Aiuto Incantato · scambia i risultati dopo il tiro', exact: true }).selectOption('b')
  await expect(d.getByRole('group', { name: 'Conversione per Eroe inventato', exact: true })).toHaveCount(0)
  await apply(d); const out = await saved(page)
  expect((out.pcs[0].resources ?? []).some((r: { id: string }) => r.id === 'hf:freeborne-hope')).toBe(false)
  expect(out.pcs[1].resources).toContainEqual(expect.objectContaining({ id: 'core:enchanted-help', current: 0 })); expect(out.fear).toBe(4)
})
test('nota del diario salvata altrove blocca la conferma senza sovrascrivere o pagare', async ({ page }) => {
  const d = await seed(page); await prepare(d); await choose(d, 'Eroe inventato', 'freed:a')
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:log', JSON.stringify([{ id: 'new', ts: 1, kind: 'note', text: 'GM_ONLY nuova nota' }])))
  const before = await saved(page); await apply(d)
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await saved(page)).toEqual(before)
})
