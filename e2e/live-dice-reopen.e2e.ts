import { expect, test, type Page } from '@playwright/test'
import { liveConsole, seedLiveTable } from './live-fixture.ts'

/** Dopo «Chiudi azione» il pulsante «Tira dadi» deve riaprire la console, senza passare dal Tiro libero. */
async function closeAction(page: Page) {
  await liveConsole(page).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Chiudere l’azione?', exact: true })
  if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await expect(liveConsole(page)).toBeHidden()
}

test('«Tira dadi» riapre la console dopo aver chiuso l’azione', async ({ page }) => {
  await seedLiveTable(page)
  const dice = page.getByRole('button', { name: 'Tira dadi', exact: true })
  for (let round = 0; round < 3; round++) {
    await dice.click()
    await expect(liveConsole(page)).toBeVisible()
    await closeAction(page)
  }
})

test('chiudere l’azione dopo un attacco non lascia i dadi «aperti» in modo invisibile', async ({ page }) => {
  await seedLiveTable(page)
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await closeAction(page)
  await page.getByRole('region', { name: 'Attori al tavolo' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: /^PG sintetico 1 / }) }).getByRole('button', { name: 'Attacca', exact: true }).click()
  await expect(liveConsole(page)).toBeVisible()
  await closeAction(page)
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await expect(liveConsole(page)).toBeVisible()
})
