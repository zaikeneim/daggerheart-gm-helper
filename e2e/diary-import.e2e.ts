import { expect, test, type Page } from '@playwright/test'

/** Diario inventato: due sessioni in Markdown e appunti in testo semplice. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))
const history = (page: Page) => page.evaluate(() => {
  const saved = localStorage.getItem('daggerheart-gm-helper:campaign')
  return (saved === null ? [] : JSON.parse(saved).history) as { session: number; title: string; gmNotes: string; playerRecap: string; attachments?: { name: string }[] }[]
})

test('Storico: diario in Markdown diviso per sessione, modificato e importato con allegato', async ({ page }) => {
  await page.goto('/#/campagna/storico'); await page.reload()
  await expect(page.getByRole('button', { name: /Tessitura/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Importa diario…' }).first().click()
  const d = page.getByRole('dialog', { name: 'Importa il diario delle sessioni', exact: true })
  await d.getByLabel('Documento del diario', { exact: true }).setInputFiles({ name: 'diario.md', mimeType: 'text/markdown', buffer: Buffer.from('## Sessione 1 — Arrivo inventato\nI PG arrivano.\n\n## Sessione 2\nI PG ripartono.') })
  await expect(d.getByRole('textbox', { name: 'Titolo della voce 1', exact: true })).toHaveValue('Arrivo inventato')
  await d.getByRole('textbox', { name: 'Titolo della voce 2', exact: true }).fill('Partenza inventata')
  await d.getByRole('combobox', { name: 'Dove va il testo', exact: true }).selectOption('playerRecap')
  await d.getByRole('button', { name: 'Importa 2 voci', exact: true }).click()
  await expect.poll(async () => (await history(page)).length).toBe(2)
  await page.reload()
  const saved = [...await history(page)].sort((a, b) => a.session - b.session)
  expect(saved.map((h) => [h.session, h.title, h.playerRecap, h.gmNotes])).toEqual([[1, 'Arrivo inventato', 'I PG arrivano.', ''], [2, 'Partenza inventata', 'I PG ripartono.', '']])
  expect(saved[0].attachments?.[0].name).toBe('diario.md')
})

test('import unico: un file di testo con appunti offre il diario come prima scelta', async ({ page }) => {
  await page.goto('/#/campagna/storico'); await page.reload()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importa un file', exact: true }).click()
  await (await chooser).setFiles({ name: 'appunti.txt', mimeType: 'text/plain', buffer: Buffer.from('Appunti inventati della serata.') })
  const ask = page.getByRole('dialog', { name: 'Cosa contiene il file?', exact: true })
  await expect(ask.getByRole('radio', { name: 'Diario delle sessioni (Word, PDF o testo)' })).toBeChecked()
  await ask.getByRole('button', { name: 'Continua', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Importa il diario delle sessioni', exact: true })
  await expect(d.getByRole('textbox', { name: 'Testo della voce 1', exact: true })).toHaveValue('Appunti inventati della serata.')
  await d.getByRole('button', { name: 'Importa 1 voce', exact: true }).click()
  await expect.poll(async () => (await history(page)).map((h) => [h.title, h.gmNotes])).toEqual([['appunti', 'Appunti inventati della serata.']])
})

/** PDF minimo con testo vero (Helvetica), righe inventate. */
function textPdf(lines: string[]): Buffer {
  // le righe di prova non contengono parentesi né barre rovesciate da proteggere
  const stream = `BT /F1 14 Tf 72 760 Td 18 TL ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  let body = '%PDF-1.4\n'
  const offsets = objects.map((o, i) => { const at = body.length; body += `${i + 1} 0 obj\n${o}\nendobj\n`; return at })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

test('Storico: diario in PDF letto come testo e diviso per sessione', async ({ page }) => {
  await page.goto('/#/campagna/storico'); await page.reload()
  await page.getByRole('button', { name: 'Importa diario…' }).first().click()
  const d = page.getByRole('dialog', { name: 'Importa il diario delle sessioni', exact: true })
  await d.getByLabel('Documento del diario', { exact: true }).setInputFiles({ name: 'diario.pdf', mimeType: 'application/pdf', buffer: textPdf(['Sessione 5 - Torre inventata', 'I PG salgono.', 'Sessione 6', 'I PG scendono.']) })
  await expect(d.getByRole('textbox', { name: 'Titolo della voce 1', exact: true })).toHaveValue('Torre inventata', { timeout: 20_000 })
  await expect(d.getByRole('spinbutton', { name: 'Sessione della voce 2', exact: true })).toHaveValue('6')
  await d.getByRole('checkbox', { name: 'Conserva il file originale come allegato privato' }).uncheck()
  await d.getByRole('button', { name: 'Importa 2 voci', exact: true }).click()
  await expect.poll(async () => (await history(page)).map((h) => h.session).sort()).toEqual([5, 6])
})
