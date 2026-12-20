import { expect, test, type Page } from '@playwright/test'

/** Strega Lunare, Warlock, alleato e avversario inventati. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, owner: Record<string, unknown>) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((owner) => {
    const k = 'daggerheart-gm-helper:', b = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const traits = { ...b.traits, instinct: 2, presence: 1 }
    localStorage.setItem(`${k}pcs`, JSON.stringify([{ ...b, id: 'o', level: 5, coreRules: 'manual', hope: 4, stressMarked: 0, effects: [], resources: [], traits, ...owner }, { ...b, id: 'a', name: 'Alleato inventato', classId: 'warrior', subclass: '', effects: [], resources: [] }]))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 6, stress: 4, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Colpo', experiences: [], features: [] }
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, gmActivations: 0, spotlightOwnerId: null, adversaries: [{ id: 'e', label: 'Avversario e', template, hpMarked: 0, stressMarked: 0, acted: false, activations: 0, activationOpen: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }))
  }, owner)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Privilegi di sottoclasse…', exact: true }).first().click()
  return page.getByRole('dialog', { name: /^Privilegi di sottoclasse · / })
}
const saved = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!) }))
async function confirm(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo portata, area, destinatari e presupposti narrativi', { exact: true }).check()
  await d.getByLabel('Confermo momento, costo e conseguenze non ancora applicate', { exact: true }).check()
  await d.getByRole('button', { name: 'Paga e risolvi il privilegio', exact: true }).click()
}

test('Chiaro di Luna: luce per la Strega e l’alleato scelto, una volta per sessione', async ({ page }) => {
  const d = await seed(page, { name: 'Strega inventata', classId: 'witch', subclass: 'Strega Lunare', subclassStage: 'specialization', spellcastTrait: 'instinct' })
  await d.getByRole('combobox', { name: 'Privilegio di sottoclasse', exact: true }).selectOption('moonbeam')
  await d.getByLabel('Alleato inventato', { exact: true }).check()
  await confirm(d)
  await expect(d.getByRole('status')).toContainText('Chiaro di Luna')
  // nuova richiesta nello stesso dialogo: rifiutata per l'uso di sessione, non per l'evento
  await d.getByLabel('Alleato inventato', { exact: true }).check()
  await confirm(d)
  await expect(d.getByRole('alert')).toContainText('esaurito')
  await page.reload()
  const { pcs } = await saved(page)
  for (const pc of pcs) expect(pc.effects.some((e: { id: string }) => e.id.startsWith('hf:classes:moonbeam:'))).toBe(true)
})

test('Invocazione Straziante: 1 Favore e svantaggio annunciato sull’attacco dell’avversario', async ({ page }) => {
  const d = await seed(page, { name: 'Warlock inventato', classId: 'warlock', subclass: "Patto dell'Infinito", subclassStage: 'specialization', spellcastTrait: 'presence', hf: { favor: 3 } })
  await d.getByRole('combobox', { name: 'Privilegio di sottoclasse', exact: true }).selectOption('harrowing')
  await d.getByLabel('Avversario e', { exact: true }).check()
  await confirm(d)
  await expect(d.getByRole('status')).toContainText('Invocazione Straziante')
  await page.reload()
  const { pcs, combat } = await saved(page)
  expect(pcs[0].hf.favor).toBe(2)
  expect(combat.adversaries[0].effects.some((e: { id: string }) => e.id.startsWith('hf:classes:harrowing:'))).toBe(true)
})

test('Erbe Officinali: +1 PF liberato dalle scorte della Strega Liminale', async ({ page }) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  const id = await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:pcs', b = JSON.parse(localStorage.getItem(k)!)[0]
    const tonic = { id: 'tonic', name: 'Tonico inventato', kind: 'consumable', quantity: 2, text: 'Libera 2 PF' }
    localStorage.setItem(k, JSON.stringify([{ ...b, name: 'Strega inventata', classId: 'witch', subclass: 'Strega Liminale', subclassStage: 'foundation', hpMarked: 4, items: [tonic] }]))
    return b.id as string
  })
  await page.goto(`/#/pg/${id}/inventario`); await page.reload()
  await expect(page.getByRole('combobox', { name: 'Erbe Officinali', exact: true })).toHaveValue(id)
  await page.getByRole('button', { name: 'Usa', exact: true }).click()
  await expect.poll(async () => (await saved(page)).pcs[0].hpMarked).toBe(1)
  await page.getByRole('combobox', { name: 'Erbe Officinali', exact: true }).selectOption('')
  await page.getByRole('button', { name: 'Usa', exact: true }).click()
  await expect.poll(async () => (await saved(page)).pcs[0].hpMarked).toBe(0)
})
