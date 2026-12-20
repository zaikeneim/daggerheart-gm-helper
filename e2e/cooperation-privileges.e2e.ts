import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, slayer = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((slayer) => {
    const pc = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const a = { ...pc, id: 'a', name: 'Primo inventato', hope: 4, classId: slayer ? 'warrior' : 'wizard', subclass: slayer ? 'Chiamata dello Sterminatore' : 'Scuola della Conoscenza', proficiency: 2, classState: slayer ? { slayerDice: 2 } : {}, effects: slayer ? [{ id: 'transcend', name: 'Competenza generale inventata', source: 'Test', expires: 'shortRest', conditions: [], modifiers: { proficiency: 1 } }] : [], traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 } }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([a, { ...pc, id: 'b', name: 'Aiutante inventato', hope: 3, classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'specialization' }]))
  }, slayer)
  await page.goto('/#/sessione'); await page.reload(); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi' })
}
const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))

test('Aiuto Incantato: scelta dopo il tiro, anteprima dell’esito corretto e ricarica lunga persistita', async ({ page }, info) => {
  const dice = await seed(page)
  await dice.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await d.getByLabel('Il beneficiario lancia un incantesimo (d8 del Primordiale)', { exact: true }).check()
  await d.getByLabel('Speranza 1', { exact: true }).fill('3'); await d.getByLabel('Paura 1', { exact: true }).fill('9')
  await d.getByLabel(/Aiuto d8 · valore al tavolo/).fill('6')
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi').check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await expect(d.getByText(/Speranza 3, Paura 9 · Riuscito con Paura/)).toBeVisible()
  await d.getByRole('combobox', { name: 'Aiuto Incantato · scambia i risultati dopo il tiro', exact: true }).selectOption('b')
  await expect(d.getByText(/Speranza 9, Paura 3 · Riuscito con Speranza/)).toBeVisible()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.getByRole('heading', { name: 'Cooperazione al tavolo', exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`aiuto-incantato-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma esito e paga i costi' }).click()
  expect((await state(page)).map((p: { hope: number }) => p.hope)).toEqual([5, 2])
  expect((await state(page))[1].resources).toContainEqual(expect.objectContaining({ id: 'core:enchanted-help', current: 0, refresh: 'longRest' }))
  const fear = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!)); expect(fear).toBe(0)
  await page.reload()
  expect((await state(page))[1].resources).toContainEqual(expect.objectContaining({ id: 'core:enchanted-help', current: 0 }))
})

test('Sterminatore conserva il terzo dado con bonus generale di Competenza senza modificare il valore base', async ({ page }) => {
  const dice = await seed(page, true)
  await dice.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await dice.getByText('Tattiche di classe · bersaglio e dadi', { exact: true }).click()
  await dice.getByLabel('Con Speranza, conserva un d6 invece della Speranza (limite 3)', { exact: true }).check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10'); await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect((await state(page))[0]).toMatchObject({ proficiency: 2, hope: 4, classState: { slayerDice: 3 } })
})
