import { expect, test } from '@playwright/test'

/** PDF inventato con una riga per campo; nessuna dipendenza da documenti privati o strumenti esterni. */
function labelledPdf(pages: string[][]): Buffer {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
  const length = (s: string) => Buffer.byteLength(s, 'latin1')
  for (const [i, lines] of pages.entries()) {
    const stream = lines.map((line, row) => `BT /F1 12 Tf 40 ${750 - row * 22} Td (${line.replace(/[()\\]/g, '\\$&')}) Tj ET`).join('\n')
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`, `<< /Length ${length(stream)} >>\nstream\n${stream}\nendstream`)
  }
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((object, i) => { offsets.push(length(pdf)); pdf += `${i + 1} 0 obj\n${object}\nendobj\n` })
  const xref = length(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

test('PDF personale: riconoscimento dai campi, due schede, persistenza', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: 'Importa un file', exact: true }).click()
  const fields = ['Agilità: +2', 'Forza: -1', 'Astuzia: +1', 'Istinto: 0', 'Presenza: +1', 'Conoscenza: 0', 'Livello: 3', 'Competenza: 2', 'PF: 7', 'Stress: 6', 'Evasione: 12', 'Soglie: 9 / 18']
  const buffer = labelledPdf([['Nome: Aria di Prova', 'Classe: Bardo', 'Sottoclasse: Scuola delle Storie', ...fields], ['Nome: Bruno di Prova', 'Classe: Guerriero', ...fields]])
  await page.locator('input[type=file]').first().setInputFiles({ name: 'gruppo.pdf', mimeType: 'application/pdf', buffer })
  const dialog = page.getByRole('dialog', { name: 'Importa schede', exact: true })
  await expect(dialog.getByText('Aria di Prova', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Bruno di Prova', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('schede-personali.png') })
  await dialog.getByRole('button', { name: 'Importa 2 schede', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  const pcs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
  expect(pcs).toHaveLength(2)
  expect(pcs[0]).toMatchObject({ name: 'Aria di Prova', classId: 'bard', level: 3, proficiency: 2, hpMax: 7, stressMax: 6, traits: { agility: 2, strength: -1, finesse: 1 } })
  expect(pcs[1]).toMatchObject({ name: 'Bruno di Prova', classId: 'warrior' })
  expect(errors).toEqual([])
})

test('raccolta di PNG e avversari: anteprima, campagna attuale, reimportazione senza doppioni', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const text = '# Figure inventate\n\n# Ada\n## Identità e personalità\nUna cartografa in cerca del fratello.\n\n## Ada come antagonista\nRango 1 Standard\nDifficoltà: 12 | Soglie: 7/14 | PF: 4 | Stress: 3\nATT: +1 | Bastone: Mischia | 1d6+2 fis\n\n# Fonti\nNota non strutturabile da conservare.'
  await page.goto('/#/campagna')
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Importa un file', exact: true }).click()
    await page.locator('input[type=file]').first().setInputFiles({ name: 'figure.md', mimeType: 'text/markdown', buffer: Buffer.from(text) })
    const dialog = page.getByRole('dialog', { name: 'Importa PNG e avversari', exact: true })
    await expect(dialog.getByText(/Aggiungi alla campagna attuale/)).toBeVisible()
    await dialog.getByText('Rivedi statistiche e fonte', { exact: true }).click()
    await expect(dialog.getByText(/Rango 1 · Difficoltà 12 · Soglie 7\/14 · PF 4 · Stress 3/)).toBeVisible()
    if (i === 0) await page.screenshot({ path: info.outputPath('png-avversari.png') })
    await dialog.getByRole('button', { name: 'Aggiungi alla campagna', exact: true }).click()
    await expect(dialog).toBeHidden()
  }
  await page.reload()
  const state = await page.evaluate(() => ({ campaign: JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!), adversaries: JSON.parse(localStorage.getItem('daggerheart-gm-helper:adversaries')!) }))
  expect(state.campaign.npcs.map((n: { name: string }) => n.name)).toEqual(['Ada'])
  expect(state.campaign.npcs[0].description).toContain('Una cartografa in cerca del fratello.')
  expect(state.campaign.adventures ?? []).toEqual([])
  expect(state.campaign.notes.split(text)).toHaveLength(2)
  expect(state.adversaries.filter((a: { name: string }) => a.name.includes('Ada'))).toHaveLength(1)
  expect(errors).toEqual([])
})
