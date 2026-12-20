import { expect, test } from '@playwright/test'

// Salvataggi effimeri inventati: esercitano dati già persistiti, non l’import normalizzato.
for (const current of ['2', 'dato non numerico inventato']) {
  test(`un costo composto rifiuta la riserva testuale ${current}`, async ({ page }, testInfo) => {
    await page.goto('/#/pg')
    await page.getByRole('button', { name: '+ Nuovo PG' }).click()
    await page.evaluate((raw) => {
      const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
      pcs[0].hope = 3; pcs[0].stressMarked = 1
      pcs[0].resources = [{ id: 'invented', name: 'Carica inventata', source: 'custom', max: 3, current: raw, refresh: 'manual' }]
      localStorage.setItem(key, JSON.stringify(pcs))
    }, current)
    await page.reload()
    const panel = page.getByRole('region', { name: /Effetti e risorse di/ })
    await expect(panel).toContainText(`Carica inventata: ${current}/3`)
    const before = await page.evaluate(() => Object.fromEntries(['pcs', 'log', 'combat', 'lastRoll'].map((field) => [field, localStorage.getItem(`daggerheart-gm-helper:${field}`)])))
    await panel.getByRole('button', { name: 'Spendi Carica inventata' }).click()
    await expect(panel.getByRole('alert')).toContainText('Risorsa non valida')
    await panel.getByRole('button', { name: 'Aggiungi effetto' }).click()
    const modal = page.getByRole('dialog', { name: 'Nuovo effetto' })
    await modal.getByLabel('Nome effetto', { exact: true }).fill('Velo inventato non pagato')
    await modal.getByRole('checkbox', { name: 'Vulnerabile' }).check()
    await modal.getByText('Costo di attivazione (una sola volta)').click()
    await modal.getByLabel('Speranza da spendere').fill('1')
    await modal.getByLabel('Stress da segnare').fill('1')
    await modal.getByLabel('Risorsa da spendere').selectOption('invented')
    await modal.getByRole('button', { name: 'Attiva effetto' }).click()
    await expect(modal.getByRole('alert')).toContainText('Risorsa non valida')
    await expect(modal).toBeVisible()
    if (current === '2') for (const width of [1280, 1600, 1920]) {
      await page.setViewportSize({ width, height: 1000 })
      await expect(modal.getByRole('alert')).toBeVisible()
      const bounds = await modal.boundingBox()
      expect(bounds!.x).toBeGreaterThanOrEqual(0)
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      await page.screenshot({ path: testInfo.outputPath(`cost-problem-${width}.png`) })
    }
    const after = await page.evaluate(() => Object.fromEntries(['pcs', 'log', 'combat', 'lastRoll'].map((field) => [field, localStorage.getItem(`daggerheart-gm-helper:${field}`)])))
    expect(after).toEqual(before)
    await modal.getByRole('button', { name: 'Annulla', exact: true }).click()
    await expect(panel.getByRole('button', { name: 'Termina Velo inventato non pagato' })).toHaveCount(0)
    await page.reload()
    await expect(panel).toContainText(`Carica inventata: ${current}/3`)
  })
}

test('pagare Stress non corrompe una risorsa non utilizzata', async ({ page }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hope = 3; pcs[0].stressMarked = 1
    pcs[0].resources = [{ id: 'unused', name: 'Riserva estranea inventata', source: 'custom', max: 3, current: 'dato non numerico inventato', refresh: 'manual' }]
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  const panel = page.getByRole('region', { name: /Effetti e risorse di/ })
  await panel.getByRole('button', { name: 'Aggiungi effetto' }).click()
  const modal = page.getByRole('dialog', { name: 'Nuovo effetto' })
  await modal.getByLabel('Nome effetto', { exact: true }).fill('Velo inventato valido')
  await modal.getByText('Costo di attivazione (una sola volta)').click()
  await modal.getByLabel('Stress da segnare').fill('1')
  await modal.getByRole('button', { name: 'Attiva effetto' }).click()
  await expect(modal).not.toBeVisible()
  await expect(panel.getByRole('button', { name: 'Termina Velo inventato valido' })).toBeVisible()
  await page.reload()
  await expect(panel).toContainText('Riserva estranea inventata: dato non numerico inventato/3')
  const owner = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(owner.hope).toBe(3); expect(owner.stressMarked).toBe(2)
  expect(owner.resources[0].current).toBe('dato non numerico inventato')
})
