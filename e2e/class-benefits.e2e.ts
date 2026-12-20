import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page, classId: string, subclass: string) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(({ classId, subclass }) => { const key = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(key)!)[0]; localStorage.setItem(key, JSON.stringify([{ ...p, id: 'p', name: 'Eroe inventato', classId, subclass, subclassStage: 'mastery', hope: 3, spellcastTrait: 'agility' }])) }, { classId, subclass })
  await page.goto('/#/sessione'); await page.reload()
}
async function diceRoll(page: Page, hope: number, fear: number, diff = 5) {
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('p')
  await dice.getByLabel('Difficoltà', { exact: true }).fill(String(diff))
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(String(hope))
  await dice.getByLabel('Dado Paura', { exact: true }).fill(String(fear))
  return dice
}
test('Eloquente aggiunge un oggetto reale e usa la risorsa condivisa', async ({ page }, info) => {
  await seed(page, 'bard', 'Oratore')
  await page.getByRole('button', { name: 'Contatti e benefici preparati…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Benefici preparati · Eroe inventato', exact: true })
  await d.getByLabel('Oggetto comune concordato', { exact: true }).fill('Corda inventata')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`benefici-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByLabel('Confermo contesto e beneficio non già applicato', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara beneficio e paga', exact: true }).click()
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(p.items.at(-1).name).toBe('Corda inventata'); expect(p.resources.find((r: { id: string }) => r.id === 'core:eloquent').current).toBe(0)
})
test('contatto +3 cambia l’esito prima delle risorse e si consuma sul prossimo tiro', async ({ page }) => {
  await seed(page, 'rogue', 'Ladro')
  await page.getByRole('button', { name: 'Contatti e benefici preparati…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Benefici preparati · Eroe inventato', exact: true })
  await d.getByLabel('Beneficio da preparare', { exact: true }).selectOption('contact-hope')
  await d.getByLabel('Confermo contesto e beneficio non già applicato', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara beneficio e paga', exact: true }).click()
  const dice = await diceRoll(page, 5, 7)
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  const s = await page.evaluate(() => ({ p: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], roll: JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
  expect(s.roll).toMatchObject({ hope: 8, fear: 7, kind: 'hope' }); expect(s.p.hope).toBe(4); expect(s.fear).toBe(0); expect(s.p.effects).toEqual([])
})
test('Manipolare rettifica un fallimento con Paura senza duplicare le risorse', async ({ page }) => {
  await seed(page, 'sorcerer', 'Potere Primordiale')
  const dice = await diceRoll(page, 4, 5, 13)
  await dice.getByRole('checkbox', { name: /Tiro da incantatore/ }).check()
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  await dice.getByText('Capacità dopo il tiro azione', { exact: true }).click()
  await dice.getByLabel('Confermo presupposti: azione sociale del Bardo o magia del Primordiale', { exact: true }).check()
  await dice.getByRole('button', { name: 'Manipolare · 1 Stress, +2 al totale', exact: true }).click()
  const s = await page.evaluate(() => ({ p: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!), roll: JSON.parse(localStorage.getItem('daggerheart-gm-helper:lastRoll')!) }))
  expect(s.p.stressMarked).toBe(1); expect(s.fear).toBe(1); expect(s.roll.total).toBe(13)
  await expect(dice.getByRole('button', { name: 'Manipolare · 1 Stress, portata +1', exact: true })).toBeDisabled()
})
