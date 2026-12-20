import { expect, test, type Page } from '@playwright/test'

/** Armature inventate: solo il titolo della proprietà conta. Soglie 5/10 (+1 al livello 1), Punteggio 4. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, feature: string, patch: Record<string, unknown> = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ feature, patch }) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = { ...base, id: 'armor-p', name: 'Eroe di prova', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, armorMarked: 0, hope: 0, resources: [], armor: { id: 'armor-x', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 4, feature }, ...patch }
    localStorage.setItem(`${key}pcs`, JSON.stringify([pc]))
    const template = { id: 'armor-t', name: 'Minaccia inventata', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 10, major: 5, severe: 10, hp: 8, stress: 6, atk: 0, damage: '8', damageType: 'phy', range: 'Melee', attackName: 'Attacco inventato', description: '', motives: '', features: [], experiences: [] }
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'armor-c', name: 'Scontro di prova', startedAt: 1, environment: null, adversaries: [{ id: 'armor-e', label: 'Nemico di prova', template, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] }))
  }, { feature, patch })
  await page.reload()
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
async function damage(page: Page, amount: number, type: 'phy' | 'mag' = 'phy') {
  await page.goto('/#/sessione')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Eroe di prova', exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Danni a Eroe di prova', exact: true })
  await dialog.getByRole('spinbutton', { name: 'Danno', exact: true }).fill(String(amount))
  await dialog.getByRole('combobox', { name: 'Tipo di danno', exact: true }).selectOption(type)
  return dialog
}

test('Impenetrabile: 1 Stress invece dell’ultimo PF, una volta per riposo, conservato alla ricarica', async ({ page }) => {
  await seed(page, 'Impenetrabile: testo inventato.', { hpMarked: 4 })
  const dialog = await damage(page, 20)
  await dialog.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  await dialog.getByRole('checkbox', { name: /Impenetrabile \(Armatura inventata\)/ }).check()
  await dialog.getByRole('checkbox', { name: 'Confermo portate e presupposti narrativi delle protezioni', exact: true }).check()
  await expect(dialog.getByText('1 PF', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/Impenetrabile: 1 Stress invece dell’ultimo PF/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => { const pc = await stored(page); return [pc.hpMarked, pc.stressMarked, pc.armorMarked] }).toEqual([5, 1, 1])
  await page.reload()
  const pc = await stored(page)
  expect([pc.hpMarked, pc.stressMarked]).toEqual([5, 1])
  expect(pc.resources.find((r: { id: string }) => r.id === 'core:armor:impenetrable')).toMatchObject({ current: 0, refresh: 'rest' })
  // già usata: l’opzione non compare più fino al riposo
  const again = await damage(page, 20)
  await again.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  await expect(again.getByRole('checkbox', { name: /Impenetrabile/ })).toHaveCount(0)
})

test('Dolorose: la Casella Armatura costa uno Stress; con lo Stress pieno l’app spiega perché non si applica', async ({ page }) => {
  await seed(page, 'Dolorose: testo inventato.')
  let dialog = await damage(page, 20)
  await expect(dialog.getByText(/Dolorose: \+1 Stress/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => { const pc = await stored(page); return [pc.hpMarked, pc.armorMarked, pc.stressMarked] }).toEqual([2, 1, 1])
  await seed(page, 'Dolorose: testo inventato.', { stressMarked: 6 })
  dialog = await damage(page, 20)
  await expect(dialog.getByRole('status').filter({ hasText: 'Dolorose' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(dialog.getByRole('alert').filter({ hasText: 'Dolorose' })).toBeVisible()
  expect((await stored(page)).hpMarked).toBe(0)
  await dialog.getByRole('checkbox', { name: /Segna una Casella Armatura/ }).uncheck()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => { const pc = await stored(page); return [pc.hpMarked, pc.armorMarked, pc.stressMarked] }).toEqual([3, 0, 6])
})

test('Protetta riduce il danno magico prima delle soglie; Rinforzato mostra le soglie aumentate', async ({ page }) => {
  await seed(page, 'Protetta: testo inventato.')
  let dialog = await damage(page, 13, 'mag')
  await expect(dialog.getByText('Danno effettivo: 9', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/Protetta: −4 danni magici/)).toBeVisible()
  await expect(dialog.getByText('1 PF', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => (await stored(page)).hpMarked).toBe(1)
  await seed(page, 'Rinforzato: testo inventato.', { armorMarked: 4 })
  dialog = await damage(page, 7)
  await expect(dialog.getByText('Soglie 8 / 13', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/Rinforzato: soglie \+2/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => (await stored(page)).hpMarked).toBe(1)
})

test('Fermatempo: reazione al tiro dell’avversario, Casella Armatura e d4 all’Evasione del solo attacco', async ({ page }) => {
  await seed(page, 'Fermatempo: testo inventato.')
  await page.goto('/#/scontro')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Nemico di prova', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Nemico di prova attacca', exact: true })
  await modal.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  await modal.getByLabel('Dado attacco', { exact: true }).fill('12')
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  const line = modal.getByText(/^Eroe di prova: colpito · Evasione \d+$/)
  await expect(line).toBeVisible()
  const evasion = Number((await line.textContent())!.match(/(\d+)$/)![1])
  const needed = 13 - evasion
  expect(needed).toBeGreaterThanOrEqual(1)
  expect(needed).toBeLessThanOrEqual(4)
  await modal.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await d.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption('armor-p:timeslowing')
  await expect(d.getByText(/1 Casella Armatura/)).toBeVisible()
  await d.getByLabel('D4 Fermatempo · vuoto per tirare nell’app', { exact: true }).fill(String(needed))
  await d.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await d.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(modal.getByText(`Eroe di prova: mancato · Evasione ${evasion + needed}`, { exact: true })).toBeVisible()
  const pc = await stored(page)
  expect([pc.armorMarked, pc.stressMarked, pc.evasionBonus]).toEqual([1, 0, 0])
})
