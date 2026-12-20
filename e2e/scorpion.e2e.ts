import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, mode: 'automatic' | 'manual' | 'foundation' = 'automatic') {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((mode) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'Assassino inventato', classId: 'assassin', subclass: 'Gilda dei Carnefici', level: 5, subclassStage: mode === 'foundation' ? 'foundation' : 'specialization', coreRules: mode === 'manual' ? 'manual' : 'automatic', evasionBonus: 0, notes: 'GM_ONLY Scorpione' }
    const wizard = { ...base, id: 'w', name: 'Mago inventato', classId: 'wizard', subclass: 'Scuola della Guerra', hope: 3 }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc, wizard]))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: '8', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    const actor = { id: 'a', label: 'Avversario inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '', marks: [{ kind: 'markedForDeath', pcId: 'other-assassin', tier: 1 }] }
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [actor] }))
    localStorage.setItem(`${key}fear`, '4')
  }, mode)
  await page.goto('/#/scontro')
  await page.reload()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Avversario inventato', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Avversario inventato attacca', exact: true })
  await modal.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  return modal
}

const saved = (page: Page) => page.evaluate(() => {
  const read = (field: string) => JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${field}`)!)
  return { pcs: read('pcs'), fear: read('fear'), combat: read('combat') }
})
async function attack(modal: Locator, value: number) {
  await modal.getByLabel('Dado attacco', { exact: true }).fill(String(value))
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
}

test('Scorpione: marchio anche di un altro assassino, scelta catturata al tiro e difesa privata desktop', async ({ page, context }, info) => {
  const modal = await seed(page)
  await modal.getByText('Posa dello Scorpione · Evasione condizionale', { exact: true }).click()
  const choice = modal.getByLabel(/Assassino inventato: Posa dello Scorpione \+2/)
  await expect(choice).toBeChecked()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await choice.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    const box = await choice.locator('..').boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath(`scorpione-${width}.png`) })
  }
  await attack(modal, 18)
  await expect(modal.getByText('Assassino inventato: colpito · Evasione 14', { exact: true })).toBeVisible()
  await choice.uncheck()
  await modal.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await reaction.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption('w:wizard-attack')
  await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await reaction.getByLabel('Dadi attacco del rilancio · vuoto per tirare nell’app', { exact: true }).fill('13')
  await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(modal.getByText('Assassino inventato: mancato · Evasione 14', { exact: true })).toBeVisible()
  const afterReaction = await saved(page)
  expect(afterReaction.pcs[0].evasionBonus).toBe(0)
  expect(afterReaction.pcs[1].hope).toBe(0)
  expect(afterReaction.combat.adversaries[0].activations).toBe(1)
  expect(afterReaction.fear).toBe(4)
  await attack(modal, 13)
  await expect(modal.getByText('Assassino inventato: colpito · Evasione 12', { exact: true })).toBeVisible()
  const beforeReload = await saved(page)
  const player = await context.newPage()
  await player.goto('/?schermo=giocatori')
  await expect(player.locator('body')).not.toContainText('GM_ONLY')
  await expect(player.locator('body')).not.toContainText('Posa dello Scorpione')
  await page.reload()
  expect(await saved(page)).toEqual(beforeReload)
})

test('Scorpione: scheda manuale senza aggiunte implicite, consenso e rinuncia per ogni attacco', async ({ page }) => {
  const modal = await seed(page, 'manual')
  await modal.getByText('Posa dello Scorpione · Evasione condizionale', { exact: true }).click()
  const choice = modal.getByLabel(/Assassino inventato: Posa dello Scorpione \+2/)
  await expect(choice).not.toBeChecked()
  await attack(modal, 13)
  await expect(modal.getByText('Assassino inventato: colpito · Evasione 12', { exact: true })).toBeVisible()
  await choice.check()
  await attack(modal, 13)
  await expect(modal.getByText('Assassino inventato: mancato · Evasione 14', { exact: true })).toBeVisible()
  await choice.uncheck()
  await attack(modal, 13)
  await expect(modal.getByText('Assassino inventato: colpito · Evasione 12', { exact: true })).toBeVisible()
  expect((await saved(page)).pcs[0]).toMatchObject({ evasionBonus: 0, stressMarked: 0 })
})

test('Scorpione: il privilegio Base non concede il bonus della Specializzazione', async ({ page }) => {
  const modal = await seed(page, 'foundation')
  await expect(modal.getByText('Posa dello Scorpione · Evasione condizionale', { exact: true })).toHaveCount(0)
  await attack(modal, 13)
  await expect(modal.getByText('Assassino inventato: colpito · Evasione 12', { exact: true })).toBeVisible()
})
