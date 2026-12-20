import { expect, test } from '@playwright/test'

/** Atmosfera collegata a un luogo della mappa: si sceglie in Atmosfera, si avvia dal segnaposto */
test('luogo della mappa con la sua atmosfera, avviata con un clic', async ({ page }) => {
  await page.goto('/')
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 200
    c.height = 120
    const g = c.getContext('2d')!
    g.fillStyle = '#6a8'
    g.fillRect(0, 0, 200, 120)
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page.getByLabel('File da importare').setInputFiles({ name: 'porto.png', mimeType: 'image/png', buffer: Buffer.from(png) })
  await page.getByRole('radio', { name: 'Mappa della campagna' }).check()
  await page.getByRole('button', { name: 'Continua' }).click()
  await page.goto('/#/campagna/mappa')
  await page.locator('.map-wrap img').click({ position: { x: 100, y: 60 } })
  await page.getByRole('dialog').getByRole('textbox', { name: 'Nome' }).fill('Covo dei contrabbandieri')
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()

  // un'atmosfera inventata, senza brani: basta che parta
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign'
    const campaign = JSON.parse(localStorage.getItem(key)!)
    campaign.atmosphere = { moods: [{ id: 'mood-covo', name: 'Covo umido', musicIds: [], musicVolume: 0.8, ambients: [], links: [] }], links: {}, auto: {} }
    localStorage.setItem(key, JSON.stringify(campaign))
  })
  await page.reload()

  await page.goto('/#/atmosfera/automatismi')
  await page.getByRole('combobox', { name: 'Atmosfera del luogo «Covo dei contrabbandieri»' }).selectOption({ label: 'Covo umido' })

  await page.goto('/#/campagna/mappa')
  await expect(page.getByRole('button', { name: 'Atmosfera', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Atmosfera «Covo umido»/ }).click()
  await expect(page.getByRole('button', { name: 'Atmosfera in corso' })).toBeVisible()
})
