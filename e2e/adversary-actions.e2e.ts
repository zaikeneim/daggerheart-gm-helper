import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, kind: 'relentless' | 'slow' | 'multi' | 'minions') {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((kind) => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const a = { ...base, id: 'p', name: 'Primo inventato', classId: 'bard', subclass: 'Trovatore', armor: null, armorMarked: 0, evasionBonus: 0, effects: [{ id: 'dodge', name: 'Difesa inventata', source: 'Test originale', expires: 'hit', conditions: [], modifiers: { evasion: 2 } }] }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([a, { ...a, id: 'q', name: 'Secondo inventato', effects: [] }]))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: kind === 'minions' ? 'Minion' : 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: kind === 'multi' ? '20' : '1', damageType: kind === 'multi' ? 'mag' : 'phy', range: 'Close', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features: kind === 'relentless' ? [{ name: 'Inesorabile (3)', kind: 'Passive', text: 'Capacità inventata.' }, { name: 'Azione inventata', kind: 'Action', text: 'Un effetto inventato.', fearCost: 2, stressCost: 1 }] : kind === 'slow' ? [{ name: 'Lento', kind: 'Passive', text: 'Capacità inventata.' }] : [] }
    const enemy = { id: 'a', label: 'Avversario inventato A', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 8, conditions: [], notes: '' }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, damageBoost: kind === 'minions' ? 2 : 0, adversaries: kind === 'minions' ? [enemy, { ...enemy, id: 'b', label: 'Avversario inventato B' }] : [enemy] }))
    localStorage.setItem('daggerheart-gm-helper:fear', '4')
  }, kind)
  await page.goto('/#/scontro'); await page.reload()
  await expect(page.getByRole('heading', { name: 'Scontro inventato', exact: true })).toBeVisible()
  return page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Avversario inventato A', exact: true }) })
}
const fight = (page: Page) => page.evaluate(() => ({ combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
const pcs = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
async function attack(page: Page, card: ReturnType<Page['locator']>, value = '18') {
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Avversario inventato A attacca', exact: true })
  await modal.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  await modal.getByLabel('Dado attacco', { exact: true }).fill(value)
  return modal
}

test('Inesorabile: Paura e Stress insieme, errore non consuma i Riflettori già pagati', async ({ page }) => {
  const card = await seed(page, 'relentless')
  await card.getByRole('button', { name: 'Riflettori', exact: true }).click()
  await card.getByText('Usa una caratteristica · costi e Riflettori', { exact: true }).click()
  await card.getByRole('button', { name: 'Azione inventata', exact: true }).click()
  let modal = page.getByRole('dialog', { name: 'Avversario inventato A · Azione inventata', exact: true })
  await modal.getByLabel('Confermo momento, portata e costi della caratteristica').check()
  await modal.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
  expect((await fight(page)).fear).toBe(2)
  expect((await fight(page)).combat.adversaries[0]).toMatchObject({ activations: 1, stressMarked: 1, activationOpen: false })
  await card.getByRole('button', { name: 'Riflettori', exact: true }).click()
  expect((await fight(page)).fear).toBe(1)
  await card.getByRole('button', { name: 'Azione inventata', exact: true }).click()
  modal = page.getByRole('dialog', { name: 'Avversario inventato A · Azione inventata', exact: true })
  await modal.getByLabel('Confermo momento, portata e costi della caratteristica').check()
  await modal.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
  await expect(modal.getByRole('alert')).toContainText('Servono 2 Paure')
  expect((await fight(page)).combat.adversaries[0]).toMatchObject({ activations: 2, stressMarked: 1, activationOpen: true })
  expect((await fight(page)).fear).toBe(1)
})

test('Lento conserva la preparazione al turno GM seguente, non usa i segnalini generici', async ({ page }) => {
  const card = await seed(page, 'slow')
  await card.getByRole('button', { name: 'Riflettori', exact: true }).click()
  await expect(card.getByText('Lento: preparato', { exact: true })).toBeVisible()
  expect((await fight(page)).combat.adversaries[0]).toMatchObject({ slowReady: true, tokens: 8, activations: 1 })
  await page.getByRole('button', { name: 'Nuovo turno GM', exact: true }).click()
  const modal = await attack(page, card)
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  expect((await fight(page)).combat.adversaries[0]).toMatchObject({ slowReady: false, tokens: 8, activations: 1 })
  expect((await fight(page)).fear).toBe(4)
})

test('attacco e danno condivisi, tipo magico e applicazione unica per bersaglio', async ({ page }, info) => {
  const card = await seed(page, 'multi'), modal = await attack(page, card)
  await modal.getByText('Bersagli multipli o Attacco in Massa', { exact: true }).click()
  await modal.getByLabel('Colpisci anche Secondo inventato', { exact: true }).check()
  await modal.getByLabel('Confermo bersagli, gregari e portata della caratteristica').check()
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(modal.getByText('Primo inventato: colpito · Evasione 12', { exact: true })).toBeVisible()
  await expect(modal.getByText('Secondo inventato: colpito · Evasione 10', { exact: true })).toBeVisible()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await modal.getByRole('heading', { name: 'Avversario inventato A attacca', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`attacco-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await modal.getByRole('button', { name: 'Tira danni 20', exact: true }).click()
  await modal.getByRole('button', { name: 'Applica a Primo inventato', exact: true }).click()
  let damage = page.getByRole('dialog', { name: 'Danni a Primo inventato', exact: true })
  await expect(damage.getByRole('combobox', { name: 'Tipo di danno', exact: true })).toHaveValue('mag')
  await damage.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect((await pcs(page))[0].effects).toHaveLength(1)
  await modal.getByRole('button', { name: 'Applica a Primo inventato', exact: true }).click()
  damage = page.getByRole('dialog', { name: 'Danni a Primo inventato', exact: true })
  await damage.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(modal.getByRole('button', { name: 'Applicato a Primo inventato', exact: true })).toBeDisabled()
  expect((await pcs(page))[0].effects).toHaveLength(0)
  await modal.getByRole('button', { name: 'Applica a Secondo inventato', exact: true }).click()
  await page.getByRole('dialog', { name: 'Danni a Secondo inventato', exact: true }).getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await pcs(page)).map((p: { hpMarked: number }) => p.hpMarked)).toEqual([3, 3])
  await expect(modal.getByRole('button', { name: 'Tira danni 20', exact: true })).toBeDisabled()
  expect((await fight(page)).combat.adversaries[0].activations).toBe(1)
})

test('Attacco in Massa somma i gregari e il bonus di preparazione, pagando una sola caratteristica', async ({ page }) => {
  const card = await seed(page, 'minions'), modal = await attack(page, card)
  await modal.getByText('Bersagli multipli o Attacco in Massa', { exact: true }).click()
  await modal.getByLabel('Attacco in Massa · 1 Paura aggiuntiva', { exact: true }).check()
  await modal.getByLabel('Avversario inventato B · 0/1 attivazioni', { exact: true }).check()
  await modal.getByLabel('Confermo bersagli, gregari e portata della caratteristica').check()
  await modal.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  expect((await fight(page)).fear).toBe(3)
  expect((await fight(page)).combat.adversaries.map((a: { activations: number }) => a.activations)).toEqual([1, 1])
  await expect(modal.getByRole('button', { name: 'Tira danni 6', exact: true })).toBeVisible()
  await modal.getByRole('button', { name: 'Tira danni 6', exact: true }).click()
  await expect(modal.locator('.dice-result .total').last()).toHaveText('6')
})
