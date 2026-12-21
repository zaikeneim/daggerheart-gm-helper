import { expect, test, type Page } from '@playwright/test'
import { liveConsole, readLiveGame, seedLiveTable } from './live-fixture.ts'

async function openFeature(page: Page, kind: 'Action' | 'Reaction' | 'Passive', fearCost = 2) {
  await seedLiveTable(page)
  await page.evaluate(({ kind, fearCost }) => {
    const combat = JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!)
    combat.adversaries[0].template.features = [{ name: 'Capacità sintetica', kind, text: 'Conseguenza inventata da risolvere al tavolo.', fearCost, stressCost: 1 }]
    localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify(combat))
  }, { kind, fearCost })
  await page.reload()
  await page.getByRole('button', { name: /^Nemico sintetico 1 PF/ }).click()
  const inspector = page.getByRole('region', { name: 'Dettagli attore' })
  await inspector.getByText('Usa una caratteristica · costi e Riflettori', { exact: true }).click()
  await inspector.getByRole('button', { name: 'Capacità sintetica', exact: true }).click()
  return liveConsole(page)
}

for (const kind of ['Action', 'Reaction'] as const) {
  test(`caratteristica ${kind}, pagamento unico e conseguenza manuale dichiarata`, async ({ page }) => {
    const console = await openFeature(page, kind)
    expect((await readLiveGame(page)).fear).toBe(4)
    await console.getByRole('button', { name: 'Risolvi al tavolo · conferma costi' }).click()
    await console.getByLabel('Confermo momento, portata e costi della caratteristica').check()
    await console.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
    const state = await readLiveGame(page)
    expect(state.fear).toBe(2)
    expect(state.combat.adversaries[0].stressMarked).toBe(1)
    expect(state.combat.adversaries[0].activations).toBe(kind === 'Action' ? 1 : 0)
    await expect(console.getByRole('button', { name: 'Paga tutti i costi e registra' })).toHaveCount(0)
    await page.reload()
    await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
    await expect(liveConsole(page)).toContainText('Costi registrati')
    expect((await readLiveGame(page)).fear).toBe(2)
  })
}

test('passiva informativa, nessun pagamento implicito', async ({ page }) => {
  const console = await openFeature(page, 'Passive')
  await expect(console).toContainText('Passiva informativa')
  await expect(console.getByRole('button', { name: 'Risolvi con un attacco' })).toHaveCount(0)
  expect((await readLiveGame(page)).fear).toBe(4)
  expect((await readLiveGame(page)).combat.adversaries[0].stressMarked).toBe(0)
})

test('Paura insufficiente non consuma Stress né attivazione', async ({ page }) => {
  const console = await openFeature(page, 'Action', 6)
  await console.getByRole('button', { name: 'Risolvi al tavolo · conferma costi' }).click()
  await console.getByLabel('Confermo momento, portata e costi della caratteristica').check()
  await console.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
  await expect(console.getByRole('alert')).toContainText('Servono 6 Paure')
  expect((await readLiveGame(page)).fear).toBe(4)
  expect((await readLiveGame(page)).combat.adversaries[0].stressMarked).toBe(0)
})

test('Esc sospende la capacità manuale senza pagamento o ricevuta; la ripresa conserva la bozza', async ({ page }) => {
  const console = await openFeature(page, 'Action')
  await console.getByRole('button', { name: 'Risolvi al tavolo · conferma costi' }).click()
  const confirmation = console.getByLabel('Confermo momento, portata e costi della caratteristica')
  await confirmation.check()
  await confirmation.focus()
  await page.keyboard.press('Escape')
  await expect(console).toBeHidden()
  const state = await readLiveGame(page)
  expect(state.fear).toBe(4)
  expect(state.combat.adversaries[0].stressMarked).toBe(0)
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('cuore-della-tavola:table-action')!).receipt)).toBeNull()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(confirmation).toBeChecked()
  await expect(console.getByRole('button', { name: 'Paga tutti i costi e registra' })).toBeVisible()
})

test('pagamento e conseguenze manuali distinti, conferma unica conservata al reload', async ({ page }) => {
  const console = await openFeature(page, 'Reaction')
  await console.getByRole('button', { name: 'Risolvi al tavolo · conferma costi' }).click()
  await console.getByLabel('Confermo momento, portata e costi della caratteristica').check()
  await console.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
  await expect(console).toContainText('Conseguenze da risolvere al tavolo')
  await page.reload()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  const confirm = liveConsole(page).getByRole('button', { name: 'Conferma conseguenze risolte al tavolo', exact: true })
  await confirm.click()
  await expect(confirm).toBeDisabled()
  expect((await readLiveGame(page)).log.filter((entry: { text: string }) => entry.text === 'Conseguenze risolte al tavolo.')).toHaveLength(1)
  await page.reload()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(liveConsole(page).getByRole('button', { name: 'Conferma conseguenze risolte al tavolo', exact: true })).toBeDisabled()
  expect((await readLiveGame(page)).fear).toBe(2)
})
