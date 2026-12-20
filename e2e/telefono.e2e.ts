import { expect, test } from '@playwright/test'

test('telefono: barra su una riga, menu «⋯», dadi a portata di pollice, nessuna pagina più larga dello schermo', async ({ page }) => {
  await page.goto('/')
  const bar = await page.locator('.topbar').boundingBox()
  expect(bar!.height).toBeLessThan(70)

  await page.getByRole('button', { name: 'Altri strumenti' }).click()
  await expect(page.getByRole('menuitem')).toHaveCount(7)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)

  const dice = await page.getByRole('button', { name: 'Tira dadi' }).boundingBox()
  const viewport = page.viewportSize()!
  expect(dice!.y).toBeGreaterThan(viewport.height - 120)

  for (const route of ['#/sessione', '#/campagna/avventura', '#/pg', '#/scontro', '#/narrativa', '#/narrativa/spunti', '#/atmosfera', '#/atmosfera/biblioteca', '#/compendio', '#/regole', '#/dati']) {
    await page.goto(`/${route}`)
    await expect(page.locator('main')).not.toContainText('Caricamento…')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    expect(overflow, route).toBe(false)
  }
})
