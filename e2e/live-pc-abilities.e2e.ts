import { expect, test } from '@playwright/test'
import { seedLiveTable, liveConsole, readLiveGame } from './live-fixture.ts'

test('carta homebrew aperta nella console, identità conservata e testo importato inerte', async ({ page }) => {
  await seedLiveTable(page)
  await page.evaluate(() => {
    const pcs = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)
    pcs[0].domainCards = [{ id: 'synthetic-card', card: { id: 'synthetic-card-source', name: 'Carta sintetica', domain: 'Grace', level: 1, type: 'Ability', recallCost: 0, text: '<img src=x onerror=alert(1)> Testo inventato.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 }]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify(pcs))
  })
  await page.reload()
  await page.getByRole('button', { name: /^PG sintetico 1 PF/ }).click()
  await page.getByRole('region', { name: 'Dettagli attore' }).getByRole('button', { name: 'Carta sintetica', exact: true }).click()
  const console = liveConsole(page)
  await expect(console.getByRole('region', { name: 'Abilità di PG sintetico 1' })).toBeVisible()
  await expect(console.locator('.table-card-text')).toContainText('<img src=x onerror=alert(1)>')
  await expect(console.getByRole('img')).toHaveCount(0)
  await expect(console).toContainText('si risolvono al tavolo')
  expect((await readLiveGame(page)).pcs[0].domainCards[0].tokens).toBe(0)
})
