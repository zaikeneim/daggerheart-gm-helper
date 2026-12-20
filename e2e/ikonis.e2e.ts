import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, enabled = false, magical = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, magical }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'PG inventato', level: 5, proficiency: 3, classId: 'wizard', coreRules: 'manual', spellcastTrait: 'knowledge', traits: { ...base.traits, strength: 0 }, armor: null, primaryWeapon: { id: 'w', name: 'Ikonis inventato', source: 'custom', tier: 2, category: 'primary', trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: magical ? 'mag' : 'phy', burden: 2, feature: '', boundDamage: enabled }, secondaryWeapon: null, notes: 'GM_ONLY Ikonis' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([pc]))
  }, { enabled, magical })
  await page.goto('/#/pg/p/equipaggiamento'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
const toggle = (page: Page) => page.getByRole('checkbox', { name: 'Ikonis · Vincolato automatico: confermo che la base esclude il bonus di livello', exact: true })

test('Vincolato: adesione esplicita, disattivazione, Undo, persistenza e layout', async ({ page, context }, info) => {
  await seed(page)
  await expect(page.getByText('Attacco +0 · danni 3d8+2', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Modifica', exact: true }).click(); await toggle(page).check()
  expect((await read(page)).primaryWeapon).toMatchObject({ damage: 'd8+2', boundDamage: true })
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await toggle(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`ikonis-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await page.getByRole('button', { name: 'Fatto', exact: true }).click()
  await expect(page.getByText('Vincolato: +5 già incluso nei danni dell’Ikonis.', { exact: true })).toBeVisible()
  await page.reload(); await expect(page.getByText('Attacco +0 · danni 3d8+7', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Modifica', exact: true }).click(); await toggle(page).uncheck()
  expect((await read(page)).primaryWeapon.boundDamage).toBe(false)
  await page.getByRole('button', { name: 'Fatto', exact: true }).click(); await page.keyboard.press('Control+z')
  expect((await read(page)).primaryWeapon.boundDamage).toBe(true)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

for (const magical of [false, true]) test(`danno ${magical ? 'tecnologico' : 'fisico'} critico: bonus fisso, rilanci senza accumulo`, async ({ page }) => {
  await seed(page, true, magical); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await d.getByLabel('Difficoltà', { exact: true }).fill('5')
  await d.getByLabel('Dado Speranza', { exact: true }).fill('6'); await d.getByLabel('Dado Paura', { exact: true }).fill('6')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await page.evaluate(() => { Math.random = () => 0 })
  for (let i = 0; i < 2; i++) {
    await d.getByRole('button', { name: /^Tira danni/ }).click()
    await expect(d.getByRole('status').filter({ has: page.locator('.total', { hasText: /^34$/ }) })).toBeVisible()
    expect((await read(page)).primaryWeapon.damage).toBe('d8+2')
  }
})

test('Vincolato non si attiva su un’arma a una mano', async ({ page }) => {
  await seed(page); await page.getByRole('button', { name: 'Modifica', exact: true }).click()
  await page.getByRole('combobox', { name: 'Mani', exact: true }).selectOption('1')
  await expect(toggle(page)).toBeDisabled(); expect((await read(page)).primaryWeapon.boundDamage).toBe(false)
})
