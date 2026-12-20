import { expect, test, type Page } from '@playwright/test'

/** Lupo mannaro e PG inventati; solo il titolo della caratteristica viene dal manuale. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

test('Maledizione del Lupo: danno Maggiore, 1 Paura e conto della licantropia in un’unica conferma', async ({ page }) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const armor = { id: 'arm', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 6, baseSevere: 12, feature: '' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...base, id: 'p', name: 'Eroe inventato', coreRules: 'manual', hpMax: 6, hpMarked: 0, armor, armorMarked: 0, effects: [] }]))
    const template = { id: 't', name: 'Lupo inventato', source: 'custom', tier: 2, type: 'Bruiser', difficulty: 14, major: 8, severe: 15, hp: 8, stress: 4, atk: 2, damage: 'd10', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Morso', experiences: [], features: [{ name: 'Maledizione del Lupo', kind: 'Action', text: 'Testo inventato.', fearCost: 1, stressCost: 0 }] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, gmActivations: 0, spotlightOwnerId: null, adversaries: [{ id: 'e', label: 'Lupo mannaro', template, hpMarked: 0, stressMarked: 0, acted: false, activations: 0, activationOpen: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }))
    localStorage.setItem(`${k}fear`, '3'); localStorage.setItem(`${k}countdowns`, '[]'); localStorage.setItem(`${k}log`, '[]')
  })
  await page.goto('/#/scontro'); await page.reload()
  await page.getByRole('button', { name: 'Maledizione…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Maledizione · Lupo mannaro', exact: true })
  await d.getByLabel('L’attacco colpisce, dopo reazioni e difese', { exact: true }).check()
  await d.getByLabel('Dadi della maledizione al tavolo', { exact: true }).fill('5 4')
  await d.getByLabel('Confermo bersaglio in Mischia, esito e consenso discussi al tavolo', { exact: true }).check()
  await d.getByRole('button', { name: 'Spendi 1 Paura e risolvi la maledizione', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('licantropia')
  await page.reload()
  const s = await page.evaluate(() => ({ pc: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), countdowns: JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!) }))
  expect(s.pc.hpMarked).toBe(2); expect(s.fear).toBe(2)
  expect(s.countdowns).toHaveLength(1); expect(s.countdowns[0]).toMatchObject({ current: 6, lycanthropyOwnerId: 'p' })
})
