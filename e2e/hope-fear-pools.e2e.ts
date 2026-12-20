import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page, primary: 'witch' | 'assassin') {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((primary) => {
    const key = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([{ ...p, id: 'p', name: 'Ada inventata', level: 5, classId: primary, subclass: primary === 'witch' ? 'Strega Liminale' : 'Gilda degli Avvelenatori', multiclass: { classId: primary === 'witch' ? 'assassin' : 'witch', subclass: primary === 'witch' ? 'Gilda degli Avvelenatori' : 'Strega Liminale', spellcastTrait: 'knowledge' }, hf: { subclassTokens: 4 } }]))
  }, primary)
  await page.goto('/#/sessione'); await page.reload()
}
const pc = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
test('riserve della multiclasse distinte, preparazione paga una sola volta e non ricarica il talismano', async ({ page }, info) => {
  await seed(page, 'witch')
  const talisman = page.locator('.tag').filter({ has: page.getByRole('button', { name: 'Talismano più', exact: true }) })
  const toxins = page.locator('.tag').filter({ has: page.getByRole('button', { name: 'Tossine più', exact: true }) })
  await expect(talisman).toContainText('0'); await expect(toxins).toContainText('4')
  await page.getByRole('button', { name: 'Talismano più', exact: true }).click()
  await page.getByRole('button', { name: 'Talismano più', exact: true }).click()
  await page.getByRole('button', { name: 'Talismano più', exact: true }).click()
  await page.getByText('Dadi HF fisici e correzioni', { exact: true }).click()
  await page.getByRole('textbox', { name: 'Dadi HF al tavolo', exact: true }).fill('3')
  await page.getByRole('button', { name: 'Prepara tossine', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  expect(await pc(page)).toMatchObject({ stressMarked: 1, hf: { toxins: 8, talismanTokens: 3, subclassTokens: 8 } })
  await page.getByRole('button', { name: 'Talismano meno', exact: true }).click()
  expect(await pc(page)).toMatchObject({ hf: { toxins: 8, talismanTokens: 2, subclassTokens: 8 } })
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`riserve-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.reload()
  await expect(talisman).toContainText('2'); await expect(toxins).toContainText('8')
  const players = await page.context().newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('Tossine'); await expect(players.locator('body')).not.toContainText('Talismano')
})
test('l’assassino primario conserva le vecchie tossine, la correzione del talismano non le altera', async ({ page }) => {
  await seed(page, 'assassin')
  await page.getByRole('button', { name: 'Talismano più', exact: true }).click()
  expect(await pc(page)).toMatchObject({ hf: { subclassTokens: 4, talismanTokens: 1 } })
  await page.getByRole('button', { name: 'Tossine meno', exact: true }).click()
  expect(await pc(page)).toMatchObject({ hf: { subclassTokens: 3, toxins: 3, talismanTokens: 1 } })
  await page.reload()
  expect(await pc(page)).toMatchObject({ hf: { subclassTokens: 3, toxins: 3, talismanTokens: 1 } })
})
