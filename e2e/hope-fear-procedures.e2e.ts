import { expect, test, type Page } from '@playwright/test'

async function setup(page: Page, patch: Record<string, unknown>) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((patch) => {
    const key = 'daggerheart-gm-helper:pcs', pc = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([{ ...pc, id: 'p', name: 'Eroe inventato', hope: 3, ...patch }]))
  }, patch)
  await page.goto('/#/pg/p'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
const confirm = (page: Page) => page.getByRole('alertdialog').getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()

test('concentrazione e posa: conferma, annullamento, costo unico e persistenza', async ({ page }, info) => {
  await setup(page, { classId: 'brawler', subclass: 'Artista Marziale', level: 2, traits: { agility: 2, strength: 1, finesse: 0, instinct: 2, presence: 0, knowledge: -1 }, hf: { focus: 0, stances: ['favored', 'reliable'] } })
  await page.getByText('Dadi HF fisici e correzioni', { exact: true }).click()
  await page.getByLabel('Dadi HF al tavolo', { exact: true }).fill('3 5')
  await page.getByRole('button', { name: 'Ritrova concentrazione', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Annulla', exact: true }).click()
  expect((await read(page)).hf.focus).toBe(0)
  await page.getByRole('button', { name: 'Ritrova concentrazione', exact: true }).click()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`hf-conferma-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await confirm(page)
  expect((await read(page)).hf.focus).toBe(5)
  await expect(page.getByRole('button', { name: 'Ritrova concentrazione', exact: true })).toBeDisabled()
  await page.getByRole('combobox', { name: 'Posizione attiva', exact: true }).selectOption('reliable')
  expect((await read(page)).hf.focus).toBe(5)
  await confirm(page)
  expect((await read(page)).hf).toMatchObject({ focus: 4, activeStance: 'reliable' })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ritrova concentrazione', exact: true })).toBeDisabled()
  expect((await read(page)).hf).toMatchObject({ focus: 4, activeStance: 'reliable' })
})

test('fase iniziale fisica e avanzamento non ripetibili; nessun ingresso libero in Lupo', async ({ page }) => {
  await setup(page, { classId: 'witch', subclass: 'Strega Lunare', subclassStage: 'mastery', level: 8, hf: { transformation: 'werewolf' } })
  await page.getByRole('combobox', { name: 'Fase lunare', exact: true }).selectOption('6')
  await confirm(page)
  expect((await read(page)).hf.lunarPhase).toBe(6)
  await expect(page.getByRole('combobox', { name: 'Fase lunare', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Avanza fase · 1 Speranza', exact: true }).click()
  await confirm(page)
  expect(await read(page)).toMatchObject({ hope: 2, hf: { lunarPhase: 1 } })
  await expect(page.getByRole('button', { name: 'Avanza fase · 1 Speranza', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^🐺 Forma di Lupo/ })).toHaveCount(0)
  expect((await read(page)).hf.wolfForm).not.toBe(true)
})

test('senza Difficoltà il danno attende la conferma del colpo, senza consumare risorse', async ({ page }) => {
  await setup(page, { classId: 'brawler', subclass: 'Juggernaut', primaryWeapon: null, secondaryWeapon: null })
  await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Personaggio', { exact: true }).selectOption('p')
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('brawler')
  await dice.getByLabel('Difficoltà', { exact: true }).fill('')
  await dice.getByLabel('Dadi tirati al tavolo').check()
  await dice.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await dice.getByLabel('Dado Paura', { exact: true }).fill('2')
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  const before = await read(page)
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeDisabled()
  await dice.getByLabel('Confermo che l’attacco senza Difficoltà ha colpito', { exact: true }).check()
  await expect(dice.getByRole('button', { name: /^Tira danni/ })).toBeEnabled()
  expect(await read(page)).toEqual(before)
})
