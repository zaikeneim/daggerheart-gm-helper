import { expect, test, type Page } from '@playwright/test'

async function setup(page: Page, hope = 3) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((hope) => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...base, id: 'b', name: 'Bardo inventato', classId: 'bard', subclass: 'Oratore', hope }]))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 14, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: ['vulnerable'], notes: '' }] }))
  }, hope)
  await page.goto('/#/scontro'); await page.reload()
  const pc = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Bardo inventato', exact: true }) })
  await pc.getByRole('button', { name: 'Privilegi e capacità…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Privilegi · Bardo inventato', exact: true })
  await d.getByRole('combobox', { name: 'Privilegio da usare', exact: true }).selectOption('bard-hope')
  await d.getByRole('combobox', { name: 'Avversario bersaglio', exact: true }).selectOption('a')
  await d.getByLabel('Confermo momento, portata e presupposti narrativi del privilegio', { exact: true }).check()
  return d
}
test('Sceneggiata: costo reale, Difficoltà dell’istanza e fine della sola distrazione', async ({ page }, info) => {
  const d = await setup(page)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`sceneggiata-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Applica privilegio e costi', exact: true }).click()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Avversario inventato', exact: true }) })
  await expect(card.getByText('12', { exact: true })).toBeVisible()
  await expect(card.getByText('12', { exact: true }).locator('..')).toHaveAttribute('title', /Base 14/)
  await expect(card.getByText('12', { exact: true }).locator('..')).not.toHaveAttribute('title', /Malocchio/)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].hope)).toBe(0)
  await card.getByRole('button', { name: 'Termina Sceneggiata · Bardo inventato', exact: true }).click()
  await expect(card.getByText('14', { exact: true })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Vulnerabile', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
test('Sceneggiata non tocca bersaglio o risorse con Speranza insufficiente', async ({ page }) => {
  const d = await setup(page, 2)
  await d.getByRole('button', { name: 'Applica privilegio e costi', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Speranza insufficiente')
  const state = await page.evaluate(() => ({ pc: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0], combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!) }))
  expect(state.pc.hope).toBe(2); expect(state.combat.adversaries[0].effects).toBeUndefined()
})
