import { expect, test, type Page } from '@playwright/test'
async function example(page: Page) {
  await page.goto('/#/campagna/avventura')
  await page.getByRole('button', { name: 'Importa avventura…', exact: true }).first().click()
  const d = page.getByRole('dialog', { name: 'Importa un’avventura', exact: true })
  await d.getByText('Come preparare un file per l’import', { exact: true }).click()
  await d.getByRole('button', { name: 'Prova con l’avventura d’esempio', exact: true }).click()
  await d.getByRole('button', { name: 'Salva l’avventura', exact: true }).click()
  await d.getByRole('button', { name: 'Apri l’avventura', exact: true }).click()
  await page.getByRole('button', { name: 'Prontezza', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Prontezza dell’avventura', exact: true })).toBeVisible()
}
async function prepare(page: Page, mode: 'snapshot' | 'broken' | 'media') {
  return page.evaluate(async (mode) => {
    const campaignKey = 'daggerheart-gm-helper:campaign', campaign = JSON.parse(localStorage.getItem(campaignKey)!)
    const id = campaign.adventures[0].adventureId
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('daggerheart-gm-helper-files', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
    try {
      const blob = await new Promise<Blob>((resolve, reject) => { const r = db.transaction('blobs').objectStore('blobs').get(`adventure:${id}`); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
      const adventure = JSON.parse(await blob.text())
      const first = adventure.parts[0].scenes[0], second = adventure.parts[0].scenes[1]
      if (mode === 'snapshot') {
        first.environmentId = adventure.bestiary.environments[0].id
        first.encounter.environmentId = first.environmentId
        adventure.adversaryIds = []; adventure.environmentIds = []
        localStorage.setItem('daggerheart-gm-helper:adversaries', '[]'); localStorage.setItem('daggerheart-gm-helper:environments', '[]')
      } else if (mode === 'broken') {
        second.encounter = { environmentId: second.environmentId, entries: [{ adversaryId: adventure.bestiary.adversaries[0].id, count: 2 }, { adversaryId: 'scheda-assente-originale', count: 1 }] }
        second.gmText += '\n\nLuogo: Luogo inesistente di prova.\n\n[Link rotto](#non-esiste)'
      } else {
        campaign.mapKey = 'map:missing-originale'
        localStorage.setItem(campaignKey, JSON.stringify(campaign))
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(new Blob([JSON.stringify(adventure)], { type: 'application/json' }), `adventure:${id}`)
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
      })
      return { firstId: first.id, secondTitle: second.title }
    } finally { db.close() }
  }, mode)
}
test('copie locali utilizzabili in lettura, Sessione e avvio senza riscrivere il compendio', async ({ page }) => {
  await example(page); await prepare(page, 'snapshot'); await page.reload()
  await expect(page.getByRole('complementary', { name: /^Ambiente affiancato:/ })).toBeVisible()
  await page.getByRole('button', { name: 'Prontezza', exact: true }).click()
  await expect(page.getByText('Nessun problema nei controlli eseguiti.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Scene', exact: true }).click()
  await page.getByRole('button', { name: 'Avvia lo scontro preparato', exact: true }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!).adversaries.length)).toBeGreaterThan(0)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:adversaries')!))).toEqual([])
  await page.goto('/#/sessione')
  await expect(page.getByRole('complementary', { name: /^Ambiente affiancato:/ })).toBeVisible()
})
test('avvisi cliccabili e scene consultate senza cambiare quella corrente; incontro incompleto bloccato', async ({ page }, info) => {
  await example(page); const expected = await prepare(page, 'broken'); await page.reload()
  await page.getByRole('button', { name: 'Prontezza', exact: true }).click()
  const report = page.getByRole('region', { name: 'Prontezza dell’avventura', exact: true })
  await expect(report.getByText(/Luogo dichiarato non trovato:/)).toBeVisible()
  await expect(report.getByText(/Destinazione interna non trovata:/)).toBeVisible()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`prontezza-${width}.png`) })
    await report.screenshot({ path: info.outputPath(`rapporto-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await report.locator('article').filter({ hasText: 'scheda-assente-originale' }).getByRole('button', { name: 'Apri la scena', exact: true }).click()
  await expect(page.getByRole('heading', { name: expected.secondTitle, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Avvia lo scontro preparato', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).adventures[0].currentSceneId)).toBe(expected.firstId)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!))).toBeNull()
})
test('file locale mancante, ricontrollo esplicito e nessun avviso privato sullo schermo dei PG', async ({ page }) => {
  await example(page); await prepare(page, 'media'); await page.reload()
  await page.getByRole('button', { name: 'Prontezza', exact: true }).click()
  const report = page.getByRole('region', { name: 'Prontezza dell’avventura', exact: true })
  await expect(report.getByText('Da verificare · File locale assente: mappa della campagna.', { exact: true })).toBeVisible()
  await report.getByRole('button', { name: 'Ricontrolla i file', exact: true }).click()
  await expect(report.getByRole('button', { name: 'Ricontrolla i file', exact: true })).toBeEnabled()
  const players = await page.context().newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('File locale assente')
  await expect(players.locator('body')).not.toContainText('Prontezza dell’avventura')
  await report.getByRole('button', { name: 'Apri Mappa', exact: true }).click()
  await expect(page).toHaveURL(/#\/campagna\/mappa$/)
})
