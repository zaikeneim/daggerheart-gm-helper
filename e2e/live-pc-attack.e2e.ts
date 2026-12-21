import { expect, test } from '@playwright/test'
import { liveConsole, readLiveGame, recordPcAttack, seedLiveTable, startPcAttack } from './live-fixture.ts'

test('arma e attore precompilati, danno trasferito, preview e applicazione unica', async ({ page }) => {
  await seedLiveTable(page)
  const console = await recordPcAttack(page)
  await expect(console.getByText('Successo con Speranza', { exact: true })).toBeVisible()
  await console.getByLabel('Danno totale già tirato al tavolo').fill('10')
  await console.getByRole('button', { name: 'Registra danni 10', exact: true }).click()
  const consequences = console.getByRole('region', { name: 'Conseguenze del danno' })
  await expect(consequences).toContainText('segna 3 PF')
  expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBe(0)
  await consequences.getByRole('button', { name: 'Applica a Nemico sintetico 1', exact: true }).dblclick()
  expect((await readLiveGame(page)).combat.adversaries[0].hpMarked).toBe(3)
  expect((await readLiveGame(page)).combat.resolvedEventIds.filter((id: string) => id.startsWith('damage:'))).toHaveLength(1)
  await expect(consequences.getByRole('button', { name: 'Applicato a Nemico sintetico 1', exact: true })).toBeDisabled()
  expect(page.url()).toContain('/#/scontro')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

for (const [hope, fear, expected] of [['1', '3', 'Fallimento con Paura'], ['3', '10', 'Successo con Paura'], ['6', '6', 'Successo critico']] as const) {
  test(`esito ${expected}, risorse una volta`, async ({ page }) => {
    await seedLiveTable(page)
    const before = await readLiveGame(page)
    const console = await recordPcAttack(page, hope, fear)
    await expect(console.getByText(expected, { exact: true })).toBeVisible()
    const after = await readLiveGame(page)
    expect(after.fear).toBe(before.fear + Number(Number(fear) > Number(hope)))
    await page.getByRole('navigation', { name: 'Modalità del tavolo' }).getByRole('button', { name: 'Scena', exact: true }).click()
    await expect(liveConsole(page).getByText(expected, { exact: true })).toBeVisible()
    expect((await readLiveGame(page)).fear).toBe(after.fear)
  })
}

test('danno immune non segna PF; tiro libero conserva esito non determinato', async ({ page }) => {
  await seedLiveTable(page)
  const console = await startPcAttack(page)
  await console.getByLabel('Bersaglio dell’attacco').selectOption('')
  await console.getByLabel('Dadi tirati al tavolo').check()
  await console.getByLabel('Dado Speranza', { exact: true }).fill('10')
  await console.getByLabel('Dado Paura', { exact: true }).fill('3')
  await console.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  await expect(console.getByText('con Speranza', { exact: true })).toBeVisible()
  await expect(console.getByRole('region', { name: 'Conseguenze del danno' })).toHaveCount(0)
})
