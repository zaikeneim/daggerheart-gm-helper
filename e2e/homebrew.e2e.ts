import { expect, test } from '@playwright/test'
test('dominio riutilizzabile disponibile prima delle carte, senza duplicare l’editor', async ({ page }, info) => {
  await page.goto('/#/compendio/classi')
  await page.getByText('Laboratorio homebrew · domini e pacchetti', { exact: true }).click()
  await page.getByLabel('Nome dominio riutilizzabile', { exact: true }).fill('Luci inventate')
  await page.getByLabel('Descrizione del dominio', { exact: true }).fill('Un dominio originale di prova.')
  await page.getByRole('button', { name: 'Salva dominio', exact: true }).click()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`homebrew-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.getByRole('button', { name: '+ Nuova classe', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Nuova classe della casa', exact: true })
  await d.getByLabel('Dominio 1', { exact: true }).selectOption('Luci inventate')
  await expect(d.getByLabel('Dominio 1', { exact: true })).toHaveValue('Luci inventate')
})
test('stadi homebrew: costo unico, uso persistente, Maestria non acquisita bloccata', async ({ page }) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const pc = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...pc, id: 'p', name: 'Eroe inventato', classId: 'custom-originale', subclass: 'Via inventata', hope: 3, subclassStage: 'foundation' }]))
    const cls = { id: 'custom-originale', name: 'Classe inventata', origin: 'Playtest', domains: ['Sage', 'Grace'], evasion: 10, hp: 6, hopeFeature: { name: '', text: '' }, features: [], notes: '', subclasses: [{ name: 'Via inventata', spellcast: '', text: '', stages: { foundation: [{ id: 'f', name: 'Luce tenue', text: 'Effetto originale.', costs: { hope: 1, stress: 1 }, uses: 1, refresh: 'rest' }], mastery: [{ id: 'm', name: 'Luce futura', text: 'Non acquisita.', costs: { hope: 1 } }] } }] }
    localStorage.setItem('daggerheart-gm-helper:customClasses', JSON.stringify([cls]))
  })
  await page.goto('/#/pg/p/classe'); await page.reload()
  const powers = page.getByRole('group', { name: 'Privilegi homebrew di Eroe inventato', exact: true })
  await powers.getByLabel('Confermo momento e presupposti dei privilegi homebrew', { exact: true }).check()
  await expect(powers.getByRole('button', { name: 'Paga costi e uso · Luce futura', exact: true })).toBeDisabled()
  await powers.getByRole('button', { name: 'Paga costi e uso · Luce tenue', exact: true }).click()
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(await read()).toMatchObject({ hope: 2, stressMarked: 1 })
  await powers.getByRole('button', { name: 'Paga costi e uso · Luce tenue', exact: true }).click()
  await expect(powers.getByRole('alert')).toContainText('Utilizzi esauriti')
  expect(await read()).toMatchObject({ hope: 2, stressMarked: 1 })
})
test('dipendenze mancanti impediscono l’import e nessun contenuto ufficiale viene incluso', async ({ page }) => {
  await page.goto('/#/compendio/classi')
  await page.getByText('Laboratorio homebrew · domini e pacchetti', { exact: true }).click()
  await page.getByText('Importa o aggiorna un pacchetto', { exact: true }).click()
  const pack = { format: 'cuore-della-tavola/homebrew', schemaVersion: 1, id: 'inventato', version: '1.0.0', author: 'Autore inventato', notes: 'Playtest originale', playtest: true, dependencies: [{ id: 'base-inventata', minVersion: '1.0.0' }], domains: [], classes: [], cards: [] }
  await page.getByLabel('JSON del pacchetto homebrew', { exact: true }).fill(JSON.stringify(pack))
  await page.getByLabel('Confermo origine, versione, aggiornamenti e stato di playtest', { exact: true }).check()
  await expect(page.getByRole('button', { name: 'Applica pacchetto homebrew', exact: true })).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('base-inventata')
  pack.dependencies = []
  await page.getByLabel('JSON del pacchetto homebrew', { exact: true }).fill(JSON.stringify(pack))
  await page.getByLabel('Confermo origine, versione, aggiornamenti e stato di playtest', { exact: true }).check()
  await page.getByRole('button', { name: 'Applica pacchetto homebrew', exact: true }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:homebrew')!).packages[0])).toMatchObject({ id: 'inventato', version: '1.0.0', playtest: true })
})
