import { expect, test, type Page } from '@playwright/test'
import { fillField } from './fillField.ts'

const scanName = 'scansione-del-ponte.pdf'
const secret = 'malacite'

async function imageOnlyPdf(page: Page) {
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1100
    canvas.height = 520
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#191919'
    context.font = '44px Arial'
    context.fillText('Il faro custodisce una pietra di malacite.', 65, 165)
    context.fillText('The courier left a lantern at the old bridge.', 65, 270)
    return canvas.toDataURL('image/jpeg', 0.96).split(',')[1]
  })
  const jpeg = Buffer.from(image, 'base64')
  const operators = 'q 550 0 0 260 0 0 cm /Scan Do Q\n'
  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 550 260] /Resources << /XObject << /Scan 4 0 R >> >> /Contents 5 0 R >>'),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1100 /Height 520 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from('\nendstream')]),
    Buffer.from(`<< /Length ${Buffer.byteLength(operators)} >>\nstream\n${operators}endstream`),
  ]
  const parts = [Buffer.from('%PDF-1.4\n')]
  let length = parts[0].length
  const offsets = objects.map((object, index) => {
    const start = length
    const block = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from('\nendobj\n')])
    parts.push(block)
    length += block.length
    return `${String(start).padStart(10, '0')} 00000 n \n`
  })
  parts.push(Buffer.from(`xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`))
  return Buffer.concat(parts)
}

async function archiveScan(page: Page) {
  await page.goto('/#/campagna/storico')
  await page.getByRole('button', { name: '+ Nuova voce nello storico' }).click()
  const entry = page.getByRole('dialog', { name: 'Archivia nello storico' })
  await fillField(entry.getByLabel('Titolo', { exact: true }), 'Il ponte dei corrieri')
  await fillField(entry.getByPlaceholder(/Eventi salienti/), 'Una lanterna è rimasta sul ponte.')
  await entry.getByRole('checkbox', { name: 'Mostra ora ai giocatori sullo schermo secondario' }).check()
  await entry.getByRole('button', { name: 'Archivia nello storico' }).click()
  await page.getByText('Allegati privati (0)', { exact: true }).click()
  const pdf = await imageOnlyPdf(page)
  expect(pdf.includes(Buffer.from(secret))).toBe(false)
  await page.getByLabel('Aggiungi allegato (massimo 20 MB)').setInputFiles({ name: scanName, mimeType: 'application/pdf', buffer: pdf })
  await expect(page.getByRole('button', { name: `Rimuovi allegato ${scanName}` })).toBeVisible()
}

async function openDocuments(page: Page) {
  await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Cerca nel tavolo', exact: true }).click()
  const palette = page.getByRole('dialog', { name: 'Cerca nel tavolo' })
  await palette.getByLabel('Categoria dei risultati').selectOption({ label: 'Documenti' })
  await fillField(palette.getByRole('searchbox'), secret)
  return palette
}

test.describe('OCR installato', () => {
  test.use({ serviceWorkers: 'allow' })

  test('riconosce una scansione al primo uso offline e mantiene l’estratto nello spazio GM', async ({ context, page }, info) => {
    test.setTimeout(60_000)
    await archiveScan(page)
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.reload()
    const palette = await openDocuments(page)
    const search = palette.getByRole('button', { name: 'Cerca nel testo degli allegati' })
    await search.click()
    await expect(palette.getByText('Documenti letti: 0 · non leggibili: 1')).toBeVisible()
    await expect(palette.getByText('0 risultati')).toBeVisible()

    await palette.getByRole('checkbox', { name: 'Includi scansioni PDF (OCR locale)' }).check()
    await search.click()
    await expect(palette.getByText('Documenti letti: 1')).toBeVisible({ timeout: 30_000 })
    await palette.getByRole('button', { name: `${scanName} Documenti` }).click()
    await expect(palette.getByText(/pietra di malacite/i)).toBeVisible()
    await expect(palette.getByText(/courier left a lantern/i)).toBeVisible()
    await expect(page).toHaveURL(/#\/sessione$/)
    await page.screenshot({ path: info.outputPath('ricerca-ocr.png'), animations: 'disabled' })
    await expect.poll(() => page.evaluate((word) => Object.values(localStorage).some((value) => value.includes(word)), secret)).toBe(false)

    const players = await context.newPage()
    await players.goto('/?schermo=giocatori')
    await expect(players.locator('.ps-recap')).toContainText('Una lanterna è rimasta sul ponte.')
    await expect(players.locator('body')).not.toContainText(secret)
  })
})

test('interrompe un OCR in corso e può ripetere la ricerca', async ({ page }) => {
  test.setTimeout(60_000)
  await archiveScan(page)
  await page.setViewportSize({ width: 390, height: 900 })
  let releaseModel!: () => void
  const blockedModel = new Promise<void>((resolve) => { releaseModel = resolve })
  await page.route('**/ocr/tessdata-fast-4.1.0/eng.traineddata.gz', async (route) => {
    await blockedModel
    await route.continue().catch(() => undefined)
  })
  try {
    const palette = await openDocuments(page)
    await palette.getByRole('checkbox', { name: 'Includi scansioni PDF (OCR locale)' }).check()
    const search = palette.getByRole('button', { name: 'Cerca nel testo degli allegati' })
    await search.press('Enter')
    await expect(palette.getByText(`OCR di ${scanName}, pagina 1 di 1…`)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await palette.getByRole('button', { name: 'Interrompi ricerca' }).press('Enter')
    await expect(search).toBeFocused()
    await expect(palette.getByText('0 risultati')).toBeVisible()
    releaseModel()
    await search.press('Enter')
    await expect(palette.getByRole('button', { name: `${scanName} Documenti` })).toBeVisible({ timeout: 30_000 })
  } finally {
    releaseModel()
  }
})
