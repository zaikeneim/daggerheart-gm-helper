import { expect, test, type Page } from '@playwright/test'

/** Colosso, segmenti e PG inventati; solo i titoli delle caratteristiche vengono dal manuale. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    localStorage.setItem(`${k}pcs`, JSON.stringify(['p', 'q'].map((id, i) => ({ ...base, id, name: i ? 'Seconda inventata' : 'Primo inventato', coreRules: 'manual', hpMarked: 0, stressMarked: 0, effects: [] }))))
    const seg = (id: string, label: string, features: { name: string; kind: string }[], hpMarked = 0) => ({ id, label, template: { id, name: label, source: 'custom', tier: 2, type: 'Solo', difficulty: 13, major: 10, severe: 20, hp: 3, stress: 6, atk: 1, damage: 'd8', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Colpo', experiences: [], features: features.map((f) => ({ ...f, text: 'Testo inventato.', fearCost: 0, stressCost: 0 })) }, hpMarked, stressMarked: 0, acted: false, activations: 0, activationOpen: false, defeated: false, tokens: 0, conditions: [], notes: '' })
    const adversaries = [seg('t', 'Torace inventato', [{ name: 'Scrollarsi di Dosso', kind: 'Action' }, { name: 'Arrampicata (+3)', kind: 'Passive' }]), seg('l1', 'Gamba sinistra inventata', [], 2), seg('l2', 'Gamba destra inventata', [], 2)]
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, gmActivations: 0, spotlightOwnerId: null, adversaries, colossi: [{ id: 'g', name: 'Colosso inventato', segmentIds: ['t', 'l1', 'l2'], major: 10, severe: 20, stress: 6, stressMarked: 0, brokenIds: [], fatalIds: [], cohesion: {}, positions: { p: 't', q: 't' }, legIds: ['l1', 'l2'] }] }))
    localStorage.setItem(`${k}fear`, '3'); localStorage.setItem(`${k}log`, '[]')
  })
  await page.goto('/#/scontro'); await page.reload()
  await page.getByText('Colossi · segmenti dello scontro', { exact: true }).click()
  await page.getByText('Posizioni e adiacenze di Colosso inventato', { exact: true }).click()
}
const read = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))

test('Collasso innescato dalle gambe con 1 PF e Arrampicata sul segmento', async ({ page }) => {
  await seed(page)
  await expect(page.getByText('Arrampicata su Torace inventato: Difficoltà 16 per scalarlo (+3)', { exact: true })).toBeVisible()
  await page.getByText('Configura adiacenze e segmenti non scalabili', { exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Collasso innescato' })).toBeVisible()
})

test('Scrollarsi di Dosso: due occupanti, chi fallisce cade con 1 PF, l’altro segna 1 Stress', async ({ page }) => {
  await seed(page)
  await page.getByLabel('Fallisce la reazione: Primo inventato', { exact: true }).check()
  await page.getByLabel('Confermo creature coinvolte e Tiri Reazione risolti al tavolo', { exact: true }).check()
  await page.getByRole('button', { name: 'Scrollarsi di Dosso · 1 Paura', exact: true }).click()
  await expect.poll(async () => (await read(page)).fear).toBe(2)
  const s = await read(page)
  expect(s.pcs.map((p: { hpMarked: number; stressMarked: number }) => [p.hpMarked, p.stressMarked])).toEqual([[1, 0], [0, 1]])
  expect(s.combat.colossi[0].positions).toEqual({ q: 't' })
})
