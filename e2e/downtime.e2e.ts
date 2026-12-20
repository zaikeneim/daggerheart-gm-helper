import { expect, type Page, test } from '@playwright/test'

async function seedRest(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const base = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([
      { ...base, id: 'b', name: 'Bardo inventato', classId: 'bard', subclass: 'Oratore', level: 5, subclassStage: 'specialization', hpMarked: 3 },
      { ...base, id: 'a', name: 'Alleato inventato', hpMarked: base.hpMax, unconscious: true, armorMarked: 3 },
    ]))
  })
  await page.goto('/#/sessione')
  await page.reload()
}

test('riposo: destinatari, rango del curatore e mossa aggiuntiva da Eloquente', async ({ page }, testInfo) => {
  await seedRest(page)
  await page.getByRole('button', { name: 'Eloquente: mossa di riposo a un alleato…' }).click()
  await page.getByRole('button', { name: 'Concedi la mossa aggiuntiva', exact: true }).click()
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await modal.getByLabel('Prima mossa di Bardo inventato', { exact: true }).selectOption('armor')
  await modal.getByLabel('Destinatario mossa 1 di Bardo inventato', { exact: true }).selectOption('a')
  await modal.getByLabel('Dado mossa 1 di Bardo inventato', { exact: true }).fill('1')
  await modal.getByLabel('Seconda mossa di Bardo inventato', { exact: true }).selectOption('wounds')
  await modal.getByLabel('Destinatario mossa 2 di Bardo inventato', { exact: true }).selectOption('a')
  await modal.getByLabel('Dado mossa 2 di Bardo inventato', { exact: true }).fill('1')
  await modal.getByLabel('Prima mossa di Alleato inventato', { exact: true }).selectOption('none')
  await modal.getByLabel('Seconda mossa di Alleato inventato', { exact: true }).selectOption('none')
  await modal.getByLabel('Mossa 3 di Alleato inventato', { exact: true }).selectOption('prepare')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.screenshot({ path: testInfo.outputPath(`riposo-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await modal.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const pcs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
  expect(pcs[0].hpMarked).toBe(3)
  expect(pcs[0].resources.find((r: { id: string }) => r.id === 'core:eloquent').current).toBe(0)
  expect(pcs[1]).toMatchObject({ hpMarked: 2, unconscious: false, armorMarked: 0, hope: 3 })
  expect(pcs[1].effects).toHaveLength(0)
  await modal.getByLabel('Chiudi', { exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  await expect(page.getByLabel('Mossa 3 di Alleato inventato', { exact: true })).toHaveCount(0)
})

test('riposo lungo senza cura risveglia; la deroga GM richiede una fonte prima di applicare', async ({ page }) => {
  await seedRest(page)
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await modal.getByRole('button', { name: /^Riposo lungo/ }).click()
  for (const name of ['Bardo inventato', 'Alleato inventato']) for (const move of ['Prima', 'Seconda']) await modal.getByLabel(`${move} mossa di ${name}`, { exact: true }).selectOption('none')
  const actor = modal.getByRole('region', { name: 'Mosse di Bardo inventato', exact: true })
  await actor.getByText('Deroga GM: mosse aggiuntive', { exact: true }).click()
  await actor.getByLabel('Mosse aggiuntive GM per Bardo inventato', { exact: true }).fill('1')
  await modal.getByLabel('Mossa 3 di Bardo inventato', { exact: true }).selectOption('prepare')
  await modal.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(modal.getByRole('alert')).toContainText('richiedono')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[1].unconscious)).toBe(true)
  await actor.getByLabel('Fonte mosse aggiuntive per Bardo inventato', { exact: true }).fill('Regola inventata della campagna')
  await modal.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[1])
  expect(pc).toMatchObject({ unconscious: false, hpMarked: pc.hpMax })
})
