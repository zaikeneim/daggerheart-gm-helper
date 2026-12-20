import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page, patch: Record<string, unknown>, marked = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(({ patch, marked }) => {
    const p = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...p, id: 'p', name: 'Ada inventata', classId: 'assassin', stressMarked: 0, stressMax: 3, ...patch }]))
    const template = { id: 't', name: 'Guardiano inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: '8', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    const enemy = (id: string) => ({ id, label: id === 'e' ? 'Guardiano inventato' : 'Altro inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '', marks: id === 'old' && marked ? [{ kind: 'hexed', pcId: 'p', tier: 1 }] : [] })
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Prova inventata', environment: null, startedAt: 0, adversaries: [enemy('e'), enemy('old')] }))
  }, { patch, marked })
  await page.goto('/#/scontro'); await page.reload()
}
async function open(page: Page) {
  await page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Guardiano inventato', exact: true }) }).getByRole('button', { name: '+ Effetto', exact: true }).click()
  return page.getByRole('dialog', { name: 'Effetto su Guardiano inventato', exact: true })
}
const read = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!) }))
test('Marchiare a Morte: conferma arma, annullamento, costo unico e persistenza', async ({ page }, info) => {
  await seed(page, { classId: 'wizard', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: 'agility' } })
  let d = await open(page)
  await d.getByLabel('Confermo portata e presupposti narrativi', { exact: true }).check()
  await expect(d.getByRole('button', { name: 'Applica', exact: true })).toBeDisabled()
  await d.getByLabel('Confermo un attacco riuscito con un’arma contro questo bersaglio', { exact: true }).check()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`marchio-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect((await read(page)).pcs[0].stressMarked).toBe(0)
  d = await open(page)
  await d.getByLabel('Confermo portata e presupposti narrativi', { exact: true }).check()
  await d.getByLabel('Confermo un attacco riuscito con un’arma contro questo bersaglio', { exact: true }).check()
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(d).not.toBeVisible(); await page.reload()
  const state = await read(page)
  expect(state.pcs[0].stressMarked).toBe(1); expect(state.combat.adversaries[0].marks).toEqual([{ kind: 'markedForDeath', pcId: 'p', tier: 1 }])
})
test('Stress esaurito non applica il Marchio e non trabocca in PF; correzione GM separata', async ({ page }) => {
  await seed(page, { stressMarked: 3 })
  const d = await open(page)
  await d.getByLabel('Confermo portata e presupposti narrativi', { exact: true }).check()
  await d.getByLabel('Confermo un attacco riuscito con un’arma contro questo bersaglio', { exact: true }).check()
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Stress')
  expect((await read(page)).combat.adversaries[0].marks).toEqual([])
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('manual')
  await d.getByLabel('Confermo portata e presupposti narrativi', { exact: true }).check()
  await expect(d.getByRole('button', { name: 'Applica', exact: true })).toBeDisabled()
  await d.getByRole('textbox', { name: 'Motivazione GM', exact: true }).fill('Costo già registrato al tavolo')
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  const s = await read(page)
  expect(s.pcs[0]).toMatchObject({ stressMarked: 3, hpMarked: 0 }); expect(s.combat.adversaries[0].marks).toHaveLength(1)
})
test('Maledizione: limite blocca senza costi né effetto parziale', async ({ page }) => {
  await seed(page, { classId: 'witch', spellcastTrait: 'knowledge', traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 1 } }, true)
  const d = await open(page)
  await d.getByLabel('Confermo portata e presupposti narrativi · bersaglio entro Lontana', { exact: true }).check()
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('limite')
  const s = await read(page)
  expect(s.pcs[0].stressMarked).toBe(0); expect(s.combat.adversaries[0].marks).toEqual([])
})
test('dialogo obsoleto non sovrascrive aggiornamenti arrivati da un’altra finestra', async ({ page }) => {
  await seed(page, {})
  const d = await open(page)
  await d.getByLabel('Confermo portata e presupposti narrativi', { exact: true }).check()
  await d.getByLabel('Confermo un attacco riuscito con un’arma contro questo bersaglio', { exact: true }).check()
  const other = await page.context().newPage(); await other.goto('/#/sessione')
  await other.getByRole('button', { name: 'Stress più', exact: true }).click()
  await expect.poll(async () => (await read(page)).pcs[0].stressMarked).toBe(1)
  // La finestra GM non si reidrata automaticamente: il dialogo verifica anche il salvataggio condiviso.
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('modificati')
  const saved = await read(page)
  expect(saved.combat.adversaries[0].marks).toEqual([]); expect(saved.pcs[0].stressMarked).toBe(1)
})
