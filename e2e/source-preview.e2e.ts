import { expect, test } from '@playwright/test'

/** PDF minimo, composto esclusivamente da una scheda inventata. Nessun file del manuale. */
function inventedPdf(): Buffer {
  const lines = ['TIER 1 ADVERSARIES (LEVEL 1)', 'PAPER GUARD', 'Tier 1 Standard', 'An invented paper automaton.', 'Motives & Tactics: Guard a fictional door', 'Difficulty: 12 | Thresholds: 5/10 | HP: 4 | Stress: 2', 'ATK: +1 | Paper Sword: Melee | d6 phy', 'FEATURES', 'Rustle - Passive: The paper makes a quiet sound.']
  const stream = `BT /F1 12 Tf 40 780 Td ${lines.map((l, i) => `${i ? '0 -18 Td ' : ''}(${l.replace(/[()\\]/g, '\\$&')}) Tj`).join('\n')} ET`
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`]
  let pdf = '%PDF-1.4\n'; const offsets = [0]
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf)
}
test('reimport IT/EN: confronto e conferma prima della sostituzione, metadati dopo il reload', async ({ page }, info) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate(() => {
    const a = { id: 'imp-adv-old', name: 'Vecchio inventato IT', source: 'import', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 4, stress: 2, atk: 1, damage: 'd6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: '', experiences: [], features: [] }
    localStorage.setItem('daggerheart-gm-helper:adversaries', JSON.stringify([a]))
    const meta = JSON.parse(localStorage.getItem('daggerheart-gm-helper:versione')!)
    if (!meta.fields.includes('sourceEditions')) meta.fields.push('sourceEditions')
    localStorage.setItem('daggerheart-gm-helper:versione', JSON.stringify(meta))
    localStorage.setItem('daggerheart-gm-helper:sourceEditions', JSON.stringify({ core: { bookId: 'core', fileName: 'Inventato IT.pdf', lang: 'it', edition: '1.2', publicationDate: '', importedAt: 1, kind: 'book' } }))
  })
  await page.goto('/#/dati'); await page.reload()
  await page.getByLabel('PDF del manuale o di un supplemento', { exact: true }).setInputFiles({ name: 'Manuale Base Inventato.pdf', mimeType: 'application/pdf', buffer: inventedPdf() })
  // PDF inglese nell'app italiana: prima l'app chiede se proseguire
  const language = page.getByRole('alertdialog', { name: 'Il PDF è in inglese', exact: true })
  await expect(language).toContainText('L’app è in italiano')
  await language.getByRole('button', { name: 'Prosegui', exact: true }).click()
  const table = page.getByRole('table', { name: 'Confronto del compendio', exact: true })
  await expect(table).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aggiungi al compendio', exact: true })).toBeDisabled()
  await page.getByLabel('Edizione/versione dichiarata (facoltativa)', { exact: true }).fill('Prova EN')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`fonti-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.getByLabel('Ho verificato lingua, edizione e sostituzioni di questa fonte', { exact: true }).check()
  await page.getByRole('button', { name: 'Aggiungi al compendio', exact: true }).click()
  await expect(page.getByText(/Importazione completata/)).toBeVisible()
  await page.reload()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:sourceEditions')!).core)).toMatchObject({ lang: 'en', edition: 'Prova EN' })
})
