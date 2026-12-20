import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, patch: Record<string, unknown> = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((patch) => {
    const key = 'daggerheart-gm-helper:pcs'
    const base = JSON.parse(localStorage.getItem(key)!)[0]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '' }
    const pc = { ...base, id: 'w', name: 'Eroe inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'mastery', spellcastTrait: 'knowledge', hope: 0, experiences: [{ name: 'Sapere inventato', bonus: 2 }], primaryWeapon: weapon, ...patch }
    localStorage.setItem(key, JSON.stringify([pc, { ...base, id: 'prayer', name: 'Consacrato inventato', classId: 'seraph', subclass: 'Emissario Divino', classState: { prayerDice: [{ id: 'p', value: 4 }] } }]))
  }, patch)
  await page.goto('/#/sessione')
  await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const dice = page.getByRole('complementary', { name: 'Tiro di dadi' })
  await dice.getByLabel('Dadi tirati al tavolo').check()
  return dice
}
async function values(dice: ReturnType<Page['getByRole']>, hope: string, fear: string, difficulty = '15') {
  await dice.getByLabel('Difficoltà', { exact: true }).fill(difficulty)
  await dice.getByLabel('Dado Speranza', { exact: true }).fill(hope)
  await dice.getByLabel('Dado Paura', { exact: true }).fill(fear)
}
const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])

test('Iniziato e Padronanza: scelte distinte, risorse reali, d6 non riutilizzato al tiro successivo', async ({ page }, testInfo) => {
  const dice = await seed(page)
  await dice.getByLabel('Sapere inventato +2', { exact: true }).check()
  await dice.getByLabel(/Iniziato: 1 Stress/).check()
  await values(dice, '8', '10')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await dice.getByLabel(/Iniziato: 1 Stress/).scrollIntoViewIfNeeded(); await page.screenshot({ path: testInfo.outputPath(`esperienze-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect(await state(page)).toMatchObject({ hope: 0, stressMarked: 1 })
  await dice.getByLabel(/Iniziato: 1 Stress/).uncheck()
  await dice.getByLabel('Padronanza Affinata per Sapere inventato', { exact: true }).fill('5')
  await values(dice, '8', '10')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect(await state(page)).toMatchObject({ hope: 0, stressMarked: 1 })
  await expect(dice.getByLabel('Padronanza Affinata per Sapere inventato', { exact: true })).toHaveValue('')
  await values(dice, '8', '10')
  await expect(dice.getByRole('button', { name: /^Registra il tiro/ })).toBeDisabled()
})

test('Iniziato all’ultimo Stress: Furia prima dell’azione, nessun d10 residuo o PF da costo non pagabile', async ({ page }) => {
  const dice = await seed(page, { stressMax: 3, stressMarked: 2, hf: { transformation: 'werewolf', wolfForm: true } })
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await dice.getByLabel('Sapere inventato +2', { exact: true }).check()
  await dice.getByLabel(/Iniziato: 1 Stress/).check()
  await values(dice, '8', '10')
  await expect(dice.getByLabel('Somma dei dadi extra', { exact: true })).toHaveCount(0)
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect(await state(page)).toMatchObject({ stressMarked: 3, hpMarked: 0, hf: { wolfForm: false } })
  await expect(dice.getByRole('button', { name: 'Tira danni 1d8', exact: true })).toBeVisible()
  await values(dice, '8', '10')
  await expect(dice.getByRole('button', { name: 'Registra il tiro', exact: true })).toBeDisabled()
})

for (const initialHope of [2, 6]) test(`Coraggio: d20 e premio rettificato da Preghiera, Speranza iniziale ${initialHope}`, async ({ page }) => {
  const dice = await seed(page, { classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'specialization', hpMax: 6, hpMarked: 4, hope: initialHope, spellcastTrait: '' })
  await dice.getByLabel(/Raccogliere la Sfida: Dado Speranza d20/).check()
  await expect(dice.getByLabel('Dado Speranza', { exact: true })).toHaveAttribute('max', '20')
  await values(dice, '19', '2')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  expect((await state(page)).hope).toBe(Math.min(6, initialHope + 1))
  await dice.getByLabel(/Raccogliere la Sfida: Dado Speranza d20/).uncheck()
  await values(dice, '1', '2', '6')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await dice.getByRole('button', { name: 'Coraggio: conferma fallimento finale (+1 Speranza)', exact: true }).click()
  expect((await state(page)).hope).toBe(Math.min(6, initialHope + 2))
  await dice.getByText('Dadi Preghiera disponibili', { exact: true }).click()
  await dice.getByRole('combobox', { name: 'Consacrato che offre Preghiera', exact: true }).selectOption('prayer')
  await dice.getByLabel('Dado 1: 4', { exact: true }).check()
  await dice.getByRole('button', { name: 'Aggiungi Preghiera al tiro già effettuato (+4)', exact: true }).click()
  expect((await state(page)).hope).toBe(Math.min(6, initialHope + 1))
  const logs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!).filter((l: { data?: { roll?: unknown } }) => l.data?.roll).length)
  expect(logs).toBe(2)
})

test('Elementalista conserva il bonus nel danno dell’incantesimo dopo aver pagato prima del tiro', async ({ page }) => {
  const dice = await seed(page, { classId: 'sorcerer', subclass: 'Potere Elementale', hope: 4, spellcastTrait: 'instinct' })
  await dice.getByLabel('Tiro da incantatore (+0)', { exact: true }).check()
  await dice.getByLabel('Danni dell’incantesimo', { exact: true }).fill('2d8')
  await dice.getByLabel('Elementalista', { exact: true }).selectOption('damage')
  await values(dice, '10', '2', '5')
  await dice.getByRole('button', { name: /^Registra il tiro/ }).click()
  expect((await state(page)).hope).toBe(4)
  await expect(dice.getByRole('button', { name: 'Tira danni 2d8+3', exact: true })).toBeVisible()
  await expect(dice.getByLabel('Elementalista', { exact: true })).toHaveValue('none')
})

test('Scuola della Guerra: d10 magici solo sul colpo con Paura, una sola aggiunta anche ritirando il danno', async ({ page }) => {
  const dice = await seed(page, { subclass: 'Scuola della Guerra', subclassStage: 'specialization', hope: 3 })
  await dice.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await values(dice, '8', '10', '5')
  await dice.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await dice.getByRole('button', { name: 'Tira danni 1d8', exact: true }).click()
  await expect(dice.getByRole('button', { name: 'Tira danni 1d8+2d10', exact: true })).toBeVisible()
  await dice.getByRole('button', { name: 'Tira danni 1d8+2d10', exact: true }).click()
  await expect(dice.getByText(/Componente magica dei d10 della Guerra:/)).toBeVisible()
  await expect(dice.getByRole('button', { name: 'Tira danni 1d8+2d10', exact: true })).toBeVisible()
})
