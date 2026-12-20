import { expect, test } from '@playwright/test'

/** Una sola carta inventata, nello stesso riquadro dei due formati. Nessun contenuto del manuale. */
function cardPdf(deck: 'MB' | 'HF', title: string, valid = true): Buffer {
  const text = (s: string) => s.replace(/[()\\]/g, '\\$&')
  const stream = `BT /F1 6 Tf 30 800 Td (C O M U N I T A) Tj /F1 13 Tf 0 -20 Td (${text(title)}) Tj /F1 7 Tf 0 -20 Td (Storia inventata.) Tj 0 -20 Td (Dono: Effetto inventato.) Tj ET\nBT /F1 4 Tf 98 587 Td (${valid ? `DH ${deck} 001/${deck === 'HF' ? '063' : '270'}` : 'Documento inventato senza codici'}) Tj ET`
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`]
  let pdf = '%PDF-1.4\n'; const offsets = [0]
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf)
}

test('carte MB e HF convivono; reimport e PDF non valido non cancellano il mazzo precedente', async ({ page }, info) => {
  await page.goto('/#/dati')
  const input = page.getByLabel('PDF delle carte stampabili base o Hope & Fear', { exact: true })
  const upload = async (deck: 'MB' | 'HF', title: string, valid = true) => input.setInputFiles({ name: `${deck}-inventato.pdf`, mimeType: 'application/pdf', buffer: cardPdf(deck, title, valid) })
  const read = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('daggerheart-gm-helper-files', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
    try {
      const blob = await new Promise<Blob>((resolve, reject) => { const r = db.transaction('blobs').objectStore('blobs').get('cards:index'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
      return JSON.parse(await blob.text()) as { cards: { name: string; code: number; deck?: string; imageId: string }[] }
    } finally { db.close() }
  })
  await upload('MB', 'COMUNITA INVENTATA BASE')
  await expect(page.getByText(/Carte caricate da/)).toContainText('MB-inventato.pdf')
  const base = (await read()).cards[0]
  await upload('HF', 'COMUNITA INVENTATA NUOVA')
  await expect(page.getByText(/Carte caricate da/)).toContainText('HF-inventato.pdf')
  const both = (await read()).cards
  expect(both).toHaveLength(2)
  expect(both[0]).toEqual(base)
  expect(both[0].code).toBe(both[1].code)
  expect(both[0].imageId).not.toBe(both[1].imageId)
  await upload('HF', 'COMUNITA AGGIORNATA')
  await expect.poll(async () => (await read()).cards[1].name).toBe('Comunita Aggiornata')
  const beforeFailure = await read()
  await upload('HF', 'COMUNITA NON VALIDA', false)
  await expect(page.getByText(/Non sembra il PDF delle carte stampabili/)).toBeVisible()
  expect(await read()).toEqual(beforeFailure)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`mazzi-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.reload()
  await expect(page.getByText(/Carte caricate da/)).toContainText('HF-inventato.pdf')
  expect(await read()).toEqual(beforeFailure)
})

test('il catalogo consulta i mazzi importati, conserva il layout e apre le carte dalla Sessione', async ({ page, context }, info) => {
  await page.goto('/#/compendio/carte-stampabili')
  const heading = page.getByRole('heading', { name: 'Carte stampabili', exact: true })
  await expect(heading).toBeVisible()
  const input = page.getByLabel('PDF delle carte stampabili base o Hope & Fear', { exact: true })
  await input.setInputFiles({ name: 'base-inventato.pdf', mimeType: 'application/pdf', buffer: cardPdf('MB', 'FARO D ARGILLA') })
  const cards = page.getByRole('region', { name: 'Carte stampabili', exact: true })
  await expect(cards.getByRole('button', { name: /^Faro D Argilla/ })).toBeVisible()
  const decks = cards.getByText('Gestisci mazzi stampabili', { exact: true })
  await decks.click()
  await input.setInputFiles({ name: 'espansione-inventata.pdf', mimeType: 'application/pdf', buffer: cardPdf('HF', 'PONTE DEL MUSCHIO') })
  await expect(page.getByText(/Carte caricate da/)).toContainText('espansione-inventata.pdf')
  await decks.click()

  await cards.getByLabel('Filtra per famiglia').selectOption('ancestry')
  await expect(cards.getByText('Nessun risultato.', { exact: true })).toBeVisible()
  await cards.getByLabel('Filtra per famiglia').selectOption('community')
  await cards.getByLabel('Filtra per mazzo').selectOption('hope-fear')
  await expect(cards.getByRole('button', { name: /^Faro D Argilla/ })).toHaveCount(0)
  await cards.getByLabel('Cerca carte stampabili').fill('effetto inventato')
  const chosen = cards.getByRole('button', { name: /^Ponte del Muschio Comunità/i })
  await chosen.click()
  await expect(chosen).toHaveAttribute('aria-expanded', 'true')
  await expect(cards.getByRole('img', { name: 'Ponte Del Muschio' })).toBeVisible()
  expect(await page.locator('.topbar').evaluate((bar) => bar.getBoundingClientRect().height)).toBeLessThan(72)
  await page.screenshot({ path: info.outputPath('catalogo-carte.png'), fullPage: true })
  await cards.getByRole('button', { name: 'Elenco', exact: true }).click()
  await page.reload()
  await expect(cards.getByRole('button', { name: 'Elenco', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 390, height: 900 })
  await expect(chosen).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await page.goto('/#/sessione')
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog', { name: 'Cerca nel tavolo', exact: true })
  await search.getByRole('searchbox').fill('ponte del muschio')
  await search.getByRole('button', { name: /Ponte Del Muschio Carte stampabili/i }).click()
  await expect(search.getByText('Effetto inventato.', { exact: false })).toBeVisible()
  await expect(search.getByRole('img', { name: 'Ponte Del Muschio' })).toBeVisible()
  await expect(page).toHaveURL(/#\/sessione$/)
  await page.keyboard.press('Escape')
  await expect(search).toBeHidden()

  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await players.keyboard.press('Control+k')
  await expect(players.getByRole('dialog', { name: 'Cerca nel tavolo' })).toHaveCount(0)
  await expect(players.locator('body')).not.toContainText('Ponte Del Muschio')
})
