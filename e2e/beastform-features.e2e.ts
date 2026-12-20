import { expect, type Page, test } from '@playwright/test'

/** Druido, forma e avversari inventati; Dualità e danni al tavolo per esiti certi. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, feature: string) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((feature) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const traits = { agility: 0, strength: 1, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }
    const beastform = { name: 'Forma inventata', formIds: ['f'], kind: 'standard', tier: 2, traitBonuses: {}, evasion: 0, attack: { trait: 'strength', range: 'Melee', damage: 'd8', damageType: 'phy' }, damageBonus: 0, thresholds: 0, advantages: [], features: [{ name: feature, text: 'Testo inventato.' }], fragile: false, since: 7 }
    const druid = { ...base, id: 'd', name: 'Druido inventato', classId: 'druid', subclass: '', coreRules: 'manual', level: 4, traits, hope: 5, stressMax: 6, stressMarked: 0, proficiency: 1, armorMarked: 0, effects: [], resources: [], beastform,
      armor: { id: 'armor', name: 'Armatura inventata', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 3, feature: '', source: 'custom' } }
    localStorage.setItem(`${k}pcs`, JSON.stringify([druid]))
    const template = { id: 't', name: 'Bersaglio inventato', tier: 1, type: 'Standard', description: '', motives: '', difficulty: 10, major: 5, severe: 10, hp: 8, stress: 4, atk: 0, attackName: 'Colpo', range: 'Melee', damage: '1d6', damageType: 'phy', experiences: [], features: [], source: 'custom' }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, gmActivations: 0, spotlightOwnerId: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id}`, template, hpMarked: 0, stressMarked: 0, acted: false, activations: 0, activationOpen: false, defeated: false, tokens: 0, conditions: [], notes: '' })) }))
    localStorage.setItem(`${k}fear`, '2'); localStorage.setItem(`${k}log`, '[]')
  }, feature)
  await page.goto('/#/scontro'); await page.reload()
  await page.locator('details.beastform-active > summary').first().click()
  await page.getByRole('button', { name: 'Privilegi della Forma Bestiale…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Privilegi della Forma Bestiale', exact: true })
}
const saved = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!) }))

test('Guscio Corazzato: 1 Casella Armatura, stato salvato e nessuna doppia risoluzione', async ({ page }) => {
  const d = await seed(page, 'Guscio Corazzato')
  await expect(d.getByRole('combobox', { name: 'Privilegio della forma', exact: true })).toHaveValue('shell')
  const pay = d.getByRole('button', { name: 'Paga e risolvi il privilegio della forma', exact: true })
  await expect(pay).toBeDisabled()
  await d.getByLabel(/^Confermo momento, portata/).check()
  await pay.click()
  await expect(d.getByRole('status')).toHaveText('Privilegio risolto e salvato.')
  await expect(pay).toBeDisabled()
  await page.reload()
  const { pcs } = await saved(page)
  expect(pcs[0].armorMarked).toBe(1)
  expect(pcs[0].effects.map((e: { id: string }) => e.id)).toContain('beast:shell:7')
})

test('Travolgere: un tiro, danno e Vulnerabile soltanto ai bersagli colpiti', async ({ page }) => {
  const d = await seed(page, 'Travolgere')
  await d.getByRole('combobox', { name: 'Privilegio della forma', exact: true }).selectOption('trample')
  await d.getByLabel('Bersaglio a', { exact: true }).check()
  await d.getByLabel('Dualità della forma tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Speranza della forma', { exact: true }).fill('8')
  await d.getByLabel('Paura della forma', { exact: true }).fill('3')
  await d.getByLabel(/^Dadi danno della forma al tavolo/).fill('6')
  await d.getByLabel(/^Confermo momento, portata/).check()
  await d.getByRole('button', { name: 'Paga e risolvi il privilegio della forma', exact: true }).click()
  await expect(d.getByRole('status')).toHaveText('Privilegio risolto e salvato.')
  await page.reload()
  const { pcs, combat } = await saved(page)
  // d8+1 con Competenza 1: 6 + 1 = 7, fra soglia Maggiore (5) e Grave (10): 2 PF
  expect(combat.adversaries[0].hpMarked).toBe(2)
  expect(combat.adversaries[0].effects?.[0].conditions).toEqual(['vulnerable'])
  expect(combat.adversaries[1].hpMarked).toBe(0)
  expect(pcs[0].stressMarked).toBe(1)
})
