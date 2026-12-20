import { expect, test } from '@playwright/test'

test('bonus core: scelta esplicita, persistenza e dialogo desktop', async ({ page }, testInfo) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await expect(page.getByLabel('Stress massimo')).toHaveValue('7')
  await expect(page.getByText('Bonus core: automatici', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Verifica bonus core' }).click()
  await page.getByRole('button', { name: 'Passa al calcolo manuale' }).click()
  await page.getByLabel('Stress massimo').fill('8')
  await page.reload()
  await expect(page.getByText('Bonus core: manuali', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Stress massimo')).toHaveValue('8')
  await page.getByRole('button', { name: 'Verifica bonus core' }).click()
  await expect(page.getByRole('checkbox', { name: /I massimi attuali includono/ })).toBeChecked()
  await page.getByRole('button', { name: 'Attiva calcolo automatico' }).click()
  await expect(page.getByLabel('Stress massimo')).toHaveValue('8')

  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.getByRole('button', { name: 'Verifica bonus core' }).click()
    const modal = page.getByRole('dialog', { name: 'Verifica bonus core' })
    await expect(modal).toBeVisible()
    const bounds = await modal.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: testInfo.outputPath(`core-bonuses-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    await page.keyboard.press('Escape')
  }
})

test('armatura: togli e rimetti conserva le caselle anche dopo ricarica', async ({ page }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  // Solo il profilo effimero di questo test: nessun dato del browser del GM.
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const pcs = JSON.parse(localStorage.getItem(key)!) as { armorMarked: number }[]
    pcs[0].armorMarked = 2
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  await page.getByRole('button', { name: 'Equipaggiamento', exact: true }).click()
  await page.getByRole('button', { name: 'Togli', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Armature conservate' })).toContainText('2 caselle segnate')
  await page.reload()
  await page.getByRole('button', { name: 'Indossa Armatura iniziale', exact: true }).click()
  const marked = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].armorMarked)
  expect(marked).toBe(2)
})
