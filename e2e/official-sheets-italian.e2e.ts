import { expect, test } from '@playwright/test'

/** Modulo sintetico: sole etichette, coordinate e valori inventati; nessun testo dei manuali. */
function italianSheetPdf(className: string, domains: string): Buffer {
  const entries: [number, number, number, string][] = [
    [216, 42, 5, 'nome'], [396, 42, 5, 'pronomi'], [207, 61, 5, 'retaggio'], [368, 61, 5, 'classe e Sottoclasse'], [540, 80, 7, 'livello'],
    [208, 100, 6, 'agilità'], [271, 100, 6, 'forza'], [333, 100, 6, 'astuzia'], [395, 100, 6, 'istinto'], [459, 100, 6, 'presenza'], [520, 100, 6, 'conoscenza'],
    [41, 145, 7, 'evasione'], [105, 145, 7, 'armatura'], [98, 185, 9, 'DANNO E SALUTE'], [385, 185, 9, 'ARMI EQUIPAGGIATE'],
    [136, 212, 7, 'MAGGIORE'], [217, 212, 7, 'GRAVE'], [133, 289, 9, 'SPERANZA'], [115, 376, 9, 'ESPERIENZE'], [106, 553, 9, 'PRIVILEGI DI CLASSE'],
    [36, 56, 18, className], [35, 70, 10, domains], [238, 48, 9, 'Ada di Prova'], [435, 49, 9, 'lei'], [240, 67, 9, 'Elfo Forestale'], [548, 66, 21, '1'],
    [225, 124, 19, '+1'], [287, 124, 19, '0'], [349, 124, 19, '-1'], [412, 124, 19, '0'], [471, 124, 19, '+2'], [536, 124, 19, '+1'],
    [51, 132, 21, '10'], [113, 132, 21, '3'], [102, 220, 15, '7'], [182, 220, 15, '14'],
  ]
  const escape = (s: string) => s.replace(/[()\\]/g, '\\$&')
  const stream = entries.map(([x, y, size, text]) => `BT /F1 ${size} Tf ${x} ${792 - y} Td (${escape(text)}) Tj ET`).join('\n')
  const bytes = (s: string) => Buffer.byteLength(s, 'latin1')
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', `<< /Length ${bytes(stream)} >>\nstream\n${stream}\nendstream`]
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((object, i) => { offsets.push(bytes(pdf)); pdf += `${i + 1} 0 obj\n${object}\nendobj\n` })
  const xref = bytes(pdf)
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

for (const [className, domains, classId] of [['BARDO', 'GRAZIA E CODICE', 'bard'], ['ASSASSINO', 'Lame e Mezzanotte', 'assassin']]) {
  test(`scheda ufficiale italiana ${className}: riconoscimento, anteprima e importazione`, async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/#/pg')
    await page.getByRole('button', { name: 'Importa un file', exact: true }).click()
    await page.locator('input[type=file]').first().setInputFiles({ name: 'gruppo.pdf', mimeType: 'application/pdf', buffer: italianSheetPdf(className, domains) })
    const dialog = page.getByRole('dialog', { name: 'Importa schede', exact: true })
    await expect(dialog.getByText('Ada di Prova', { exact: true })).toBeVisible()
    await expect(dialog.getByText(/le caselle annerite e le carte come immagini non vengono lette/)).toBeVisible()
    await page.screenshot({ path: info.outputPath('anteprima-scheda.png') })
    await dialog.getByRole('button', { name: 'Importa 1 scheda', exact: true }).click()
    await expect(dialog).toBeHidden()
    await page.reload()
    const pcs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
    expect(pcs).toHaveLength(1)
    expect(pcs[0]).toMatchObject({ name: 'Ada di Prova', classId, pronouns: 'lei', level: 1, traits: { agility: 1, strength: 0, finesse: -1, instinct: 0, presence: 2, knowledge: 1 } })
    expect(errors).toEqual([])
  })
}
