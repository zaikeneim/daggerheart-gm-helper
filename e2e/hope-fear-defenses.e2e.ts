import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page, patch: Record<string, unknown>) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((patch) => {
    const key = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([{ ...p, id: 'p', name: 'Eroe inventato', hope: 3, coreRules: 'manual', armor: { id: 'arm', name: 'Originale', source: 'custom', tier: 1, baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, ...patch }]))
  }, patch)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
async function damage(page: Page, amount: number) {
  await page.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Danni a Eroe inventato', exact: true })
  await d.getByLabel('Danno', { exact: true }).fill(String(amount))
  const armor = d.getByLabel(/^Segna una Casella Armatura/)
  if (await armor.isEnabled()) await armor.uncheck()
  await d.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  return d
}
async function apply(d: ReturnType<Page['getByRole']>) {
  await d.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
}
test('Infinito: anteprima non paga Favore, annullamento e singolo utilizzo persistente', async ({ page }, info) => {
  await seed(page, { classId: 'warlock', subclass: "Patto dell'Infinito", subclassStage: 'specialization', hf: { favor: 2 } })
  let d = await damage(page, 17)
  await d.getByRole('combobox', { name: 'Protezione dell’Infinito', exact: true }).selectOption('half')
  await d.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  await expect(d.getByText('Danno effettivo: 9', { exact: true })).toBeVisible()
  expect((await read(page)).hf.favor).toBe(2)
  await d.getByRole('button', { name: 'Annulla', exact: true }).click()
  d = await damage(page, 17)
  await d.getByRole('combobox', { name: 'Protezione dell’Infinito', exact: true }).selectOption('half')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`difese-hf-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await apply(d)
  expect(await read(page)).toMatchObject({ hpMarked: 2, hf: { favor: 1 } })
  await page.reload()
  d = await damage(page, 1)
  expect((await read(page)).resources).toContainEqual(expect.objectContaining({ id: 'hf:infinite-half', current: 0, refresh: 'rest' }))
  await expect(d.getByRole('combobox', { name: 'Protezione dell’Infinito', exact: true }).locator('option[value="half"]')).toHaveJSProperty('disabled', true)
})
test('Ali Celestiali sostituisce Armatura esaurita, una sola Speranza e nessuna casella', async ({ page }) => {
  await seed(page, { ancestry: 'Aetheris', armorMarked: 3, classState: { flying: true } })
  const d = await damage(page, 7)
  await d.getByRole('combobox', { name: 'Alternativa alla prima Casella Armatura', exact: true }).selectOption('aether')
  await apply(d)
  expect(await read(page)).toMatchObject({ hpMarked: 1, armorMarked: 3, hope: 2 })
  expect((await read(page)).resources).toContainEqual(expect.objectContaining({ id: 'hf:aether-armor', current: 0, refresh: 'scene' }))
})
test('Luna Nuova cancella Minore e non inventa una cura del danno precedente', async ({ page }) => {
  await seed(page, { classId: 'witch', subclass: 'Strega Lunare', subclassStage: 'mastery', hf: { lunarPhase: 1 }, hpMarked: 2 })
  const d = await damage(page, 1)
  await d.getByLabel('Luna Nuova · 1 Speranza, annulla soltanto danno Minore prima dell’Armatura', { exact: true }).check()
  await apply(d)
  expect(await read(page)).toMatchObject({ hpMarked: 2, hope: 2 })
})
test('Guardia Alta spende Focus e Vigilante Stress, senza alterare l’Evasione permanente', async ({ page }) => {
  await seed(page, { classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'specialization', level: 5, hf: { focus: 1, stances: ['vigilant'], activeStance: 'vigilant' } })
  await page.evaluate(() => {
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: '8', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [{ id: 'e', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '3')
  })
  await page.goto('/#/scontro'); await page.reload()
  await page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Nemico inventato', exact: true }) }).getByRole('button', { name: 'Attacca', exact: true }).click()
  const attack = page.getByRole('dialog', { name: 'Nemico inventato attacca', exact: true })
  await attack.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  await attack.getByLabel('Dado attacco', { exact: true }).fill('13')
  for (const kind of ['martial-guard', 'vigilant']) {
    await attack.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
    await attack.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
    const d = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
    await d.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption(`p:${kind}`)
    if (kind === 'vigilant') await d.getByLabel('D6 Posa Vigilante · vuoto per tirare nell’app', { exact: true }).fill('6')
    await d.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
    await d.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  }
  expect(await read(page)).toMatchObject({ hf: { focus: 0 }, stressMarked: 1, evasionBonus: 0 })
})
