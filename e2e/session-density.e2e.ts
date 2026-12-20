import { expect, test, type Page } from '@playwright/test'

/**
 * Con quattro PG la Sessione affianca due schede per riga, mai più di due: a 1280 × 800 i tracciati di due PG stanno
 * sopra il bordo e, scorrendo fino a «Il gruppo», i PF di tutti e quattro stanno nello stesso schermo.
 */
async function fourPcs(page: Page) {
  for (let i = 0; i < 4; i++) {
    await page.goto('/#/pg')
    await page.getByRole('button', { name: /Nuovo PG/ }).first().click()
    await page.waitForURL(/pc-/)
  }
  await page.goto('/#/sessione')
  await expect(page.locator('.pc-quick-card')).toHaveCount(4)
}

const layout = (page: Page) => page.evaluate(() => {
  const grid = document.querySelector<HTMLElement>('.session-pc-grid')!
  const hp = [...document.querySelectorAll<HTMLElement>('.pc-quick-card .resource-track-hp')].map((track) => track.getBoundingClientRect())
  const tracks = [...document.querySelectorAll<HTMLElement>('.session-pc-grid .pc-resource-tracks')].map((track) => track.getBoundingClientRect())
  const aligned = [...grid.querySelectorAll('.pc-resource-tracks')].every((track) => {
    const rightEdges = [...track.querySelectorAll('.track-controls')].map((controls) => controls.getBoundingClientRect().right)
    return Math.max(...rightEdges) - Math.min(...rightEdges) < 1
  })
  return {
    columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
    hpBottoms: hp.map((rect) => Math.round(rect.bottom)),
    trackHeights: tracks.map((rect) => Math.round(rect.height)),
    aligned,
    groupTop: Math.round(document.querySelector('#sessione-gruppo')!.getBoundingClientRect().top),
    horizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
  }
})

for (const width of [1280, 1366, 1920]) {
  test(`quattro PG nella Sessione a ${width} px: due colonne e PF di tutti in uno schermo`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await fourPcs(page)
    const at = await layout(page)
    expect(at.columns).toBe(2)
    expect(at.horizontalScroll).toBe(false)
    expect(at.aligned).toBe(true)
    expect(Math.max(...at.trackHeights)).toBeLessThan(180)
    // i primi due PG sopra il bordo senza scorrere
    expect(at.hpBottoms.slice(0, 2).every((bottom) => bottom <= 800)).toBe(true)
    // dall'intestazione del gruppo, i PF di tutti e quattro entro un'altezza di schermo
    expect(Math.max(...at.hpBottoms) - at.groupTop).toBeLessThanOrEqual(800)
  })
}

test('quattro PG a 390 px: una colonna, nessuno scorrimento orizzontale', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await fourPcs(page)
  const at = await layout(page)
  expect(at.columns).toBe(1)
  expect(at.horizontalScroll).toBe(false)
  expect(Math.max(...at.trackHeights)).toBeLessThan(180)
})
