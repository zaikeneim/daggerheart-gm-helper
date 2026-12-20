import { expect, test } from '@playwright/test'
test('Ultimo Cataclisma: prima casella senza Paura, poi totale precedente e persistenza', async ({ page }, info) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(key)!)
    c.trackers = [{ id: 'd', name: 'Traccia originale di prova', rule: 'doom-4', value: 0, perPc: false, pcValues: {}, min: 0, max: 12, note: '', sessionReset: 'none' }]
    localStorage.setItem(key, JSON.stringify(c)); localStorage.setItem('daggerheart-gm-helper:fear', '2')
  })
  await page.goto('/#/campagna/strumenti'); await page.reload()
  const plus = page.getByRole('button', { name: 'Traccia originale di prova: +1', exact: true })
  for (const expected of [2, 3, 5]) {
    await plus.click()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!))).toBe(expected)
  }
  await page.reload(); await plus.click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!))).toBe(8)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).trackers[0].value)).toBe(4)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`cataclisma-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
})
