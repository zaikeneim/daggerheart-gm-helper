import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
    const pc = { ...base, id: 'p', name: 'Guerriero inventato', classId: 'warrior', subclass: 'Chiamata dello Sterminatore', hope: 3, stressMarked: 2, primaryWeapon: weapon, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, effects: [{ id: 'future', name: 'Attacco futuro inventato', source: 'Test', conditions: [], expires: 'attack', modifiers: { attack: 4 } }] }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([pc]))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 20, damage: '1', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [{ name: 'Esperienza GM privata inventata', bonus: 3 }], features: [] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '4')
  })
  await page.goto('/#/scontro'); await page.reload()
  await page.getByRole('button', { name: 'Opportunità / Esperienze…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Reazioni · Nemico inventato', exact: true })
}
const state = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))

test('opportunità critica: due effetti, danno diretto al nemico e nessuna risorsa ordinaria da reazione', async ({ page }, info) => {
  const d = await open(page)
  await d.getByRole('combobox', { name: 'Tratto della procedura', exact: true }).selectOption('knowledge')
  await d.getByLabel('Dadi della procedura tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Speranza della reazione', { exact: true }).fill('6'); await d.getByLabel('Paura della reazione', { exact: true }).fill('6')
  await d.getByLabel('Confermo il tentativo di uscire dalla Mischia', { exact: true }).check()
  await d.getByRole('button', { name: 'Tira la reazione di opportunità', exact: true }).click()
  await expect(d.getByRole('heading', { name: 'Reazione: 12 · Critico: due effetti', exact: true })).toBeVisible()
  await d.getByLabel('Danno della tua arma primaria', { exact: true }).check()
  await d.getByLabel('Danno di opportunità', { exact: true }).fill('10')
  await d.getByRole('button', { name: 'Conferma opportunità una sola volta', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Scegli 2 effetti')
  await d.getByLabel('Impedisci lo spostamento · conferma narrativa GM', { exact: true }).check()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.getByRole('heading', { name: 'Reazioni · Nemico inventato', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`opportunita-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma opportunità una sola volta', exact: true }).click()
  const result = await state(page)
  expect(result.pcs[0]).toMatchObject({ hope: 3, stressMarked: 2 }); expect(result.pcs[0].effects).toHaveLength(1)
  expect(result.fear).toBe(4); expect(result.combat.adversaries[0]).toMatchObject({ hpMarked: 3, acted: false })
  expect(result.combat.resolvedEventIds).toHaveLength(1)
  await expect(d.getByRole('button', { name: 'Conferma opportunità una sola volta', exact: true })).toBeDisabled()
})

test('Esperienza sulla Difficoltà: richiesta singola e dati GM non proiettati', async ({ page }) => {
  const d = await open(page)
  await d.getByRole('combobox', { name: 'Procedura', exact: true }).selectOption('difficulty')
  await d.getByLabel('Motivo pubblico del tiro · facoltativo', { exact: true }).fill('Superare il varco')
  await d.getByLabel('Confermo pertinenza dell’Esperienza e momento del tiro', { exact: true }).check()
  await d.getByRole('button', { name: 'Spendi 1 Paura e prepara il tiro PG', exact: true }).click()
  const result = await state(page)
  expect(result.fear).toBe(3); expect(result.combat.adversaries[0].template.difficulty).toBe(12)
  const player = await page.context().newPage()
  await player.goto('/?schermo=giocatori')
  await expect(player.getByText('Superare il varco', { exact: true })).toBeVisible()
  await expect(player.getByText('Difficoltà nascosta', { exact: true })).toBeVisible()
  await expect(player.getByText('Esperienza GM privata inventata', { exact: false })).toHaveCount(0)
  await expect(player.getByText('Difficoltà 15', { exact: false })).toHaveCount(0)
})

test('reazione avversaria: Esperienza pagata, ATT escluso e nessuna attivazione', async ({ page }) => {
  const d = await open(page)
  await d.getByRole('combobox', { name: 'Procedura', exact: true }).selectOption('reaction')
  await d.getByLabel('Dadi della procedura tirati al tavolo', { exact: true }).check()
  await d.getByLabel('D20 della reazione', { exact: true }).fill('10')
  await d.getByLabel('Modificatore GM della reazione', { exact: true }).fill('-2')
  await d.getByLabel('Confermo pertinenza dell’Esperienza e momento del tiro', { exact: true }).check()
  await d.getByRole('button', { name: 'Spendi 1 Paura e tira la reazione', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('reazione 11 vs 15, fallita')
  const result = await state(page)
  expect(result.fear).toBe(3); expect(result.combat.gmActivations).toBe(0); expect(result.combat.adversaries[0].acted).toBe(false)
})
