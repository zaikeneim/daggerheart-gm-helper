import { expect, test } from '@playwright/test'
import { liveConsole, readLiveGame, recordPcAttack, seedLiveTable } from './live-fixture.ts'

test('sospensione, cambio modalità e viste conservano risultato e attore', async ({ page }) => {
  await seedLiveTable(page)
  const console = await recordPcAttack(page)
  const before = await readLiveGame(page)
  await console.getByRole('button', { name: 'Fato', exact: true }).click()
  await console.getByRole('button', { name: 'Dualità (PG)', exact: true }).click()
  await expect(console.getByText('Successo con Speranza', { exact: true })).toBeVisible()
  await console.getByRole('button', { name: 'Sospendi azione', exact: true }).first().click()
  await expect(console).toBeHidden()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(console.getByText('Successo con Speranza', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scena', exact: true }).click()
  await expect(liveConsole(page).getByText('Successo con Speranza', { exact: true })).toBeVisible()
  expect((await readLiveGame(page)).fear).toBe(before.fear)
  expect((await readLiveGame(page)).pcs[0].hope).toBe(before.pcs[0].hope)
})

test('reload riprende danno e ricevuta senza ripagare costi o applicare due volte', async ({ page }) => {
  await seedLiveTable(page)
  const console = await recordPcAttack(page)
  await console.getByLabel('Danno totale già tirato al tavolo', { exact: true }).fill('10')
  await console.getByRole('button', { name: 'Registra danni 10', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('cuore-della-tavola:table-action')!).receipt.damage)).toBe(10)
  const before = await readLiveGame(page)
  await page.reload()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  const recovered = page.getByRole('region', { name: 'Risultato recuperato' })
  await expect(recovered).toContainText('Successo con Speranza')
  await recovered.getByRole('button', { name: 'Applica a Nemico sintetico 1', exact: true }).click()
  expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBe(3)
  expect((await readLiveGame(page)).pcs[0].hope).toBe(before.pcs[0].hope)
  await page.reload()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Applicato a Nemico sintetico 1', exact: true })).toBeDisabled()
})

test('memoria e persistenza divergenti bloccano prima di RNG e costi', async ({ page, context }) => {
  await seedLiveTable(page)
  const console = await recordPcAttack(page)
  await console.getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('region', { name: 'Attori al tavolo' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: /^PG sintetico 1 / }) }).getByRole('button', { name: 'Attacca', exact: true }).click()
  const other = await context.newPage()
  await other.goto('/#/scontro')
  await other.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '7'))
  await page.evaluate(() => { Math.random = () => { throw new Error('RNG non consentito prima della guardia') } })
  await liveConsole(page).getByLabel('Dadi tirati al tavolo').uncheck()
  await liveConsole(page).getByRole('button', { name: 'Tira i Dadi della Dualità', exact: true }).click()
  await expect(liveConsole(page).getByRole('alert')).toContainText('altra finestra')
  expect((await readLiveGame(page)).fear).toBe(7)
  await other.close()
})

for (const family of [
  { tab: 'd20 (GM)', roll: 'Tira d20' },
  { tab: 'Danni', roll: 'Tira danni' },
  { tab: 'Fato', roll: 'Dado Speranza' },
]) {
  test(`tiro libero ${family.tab}: conflitto cross-tab rifiutato prima di RNG e diario`, async ({ page, context }) => {
    await seedLiveTable(page)
    await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Tiro libero', exact: true }).click()
    const console = liveConsole(page)
    await console.getByRole('button', { name: family.tab, exact: true }).click()
    const before = await readLiveGame(page)
    const other = await context.newPage()
    await other.goto('/#/scontro')
    await other.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '7'))
    await page.evaluate(() => { Math.random = () => { throw new Error('RNG non consentito prima della guardia') } })
    await console.getByRole('button', { name: family.roll, exact: true }).click()
    await expect(console.getByRole('alert')).toContainText('altra finestra')
    const after = await readLiveGame(page)
    expect(after.fear).toBe(7)
    expect(after.log).toEqual(before.log)
    expect(after.pcs).toEqual(before.pcs)
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('cuore-della-tavola:table-action')!).receipt)).toBeNull()
    await other.close()
  })
}
