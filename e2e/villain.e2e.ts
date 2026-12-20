import { deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'

type Item = [x: number, y: number, size: number, text: string]

/** PDF di una pagina con testo Helvetica posizionato: una scheda di domande inventata, su due colonne */
function pdf(items: Item[]): Buffer {
  const esc = (s: string) => s.replace(/[()\\]/g, '\\$&')
  const stream = items.map(([x, y, size, text]) => `BT /F1 ${size} Tf ${x} ${y} Td (${esc(text)}) Tj ET`).join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 629 809] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ]
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'))
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(out, 'latin1')
}

const card = (x: number, top: number, lines: string[]): Item[] => lines.map((line, j) => [x, top - j * 15.6, 13, line])
const sheet = pdf([
  [40, 770, 16, 'SCHEDA INVENTATA DEL NEMICO'],
  [53.5, 722, 10, 'Pescate qualche domanda e rispondete a turno.'],
  ...card(40, 596, ['Quale ponte inventato ha fatto', 'crollare la Regina di Sale?']),
  ...card(40, 537, ['Chi ha venduto alla regina', 'la lanterna spenta?']),
  ...card(350, 596, ['Dove nasconde la chiave', 'della torre di vetro?']),
  ...card(350, 537, ['Quale canzone proibita', 'fa piangere la regina?']),
])

function portraitPng(): Buffer {
  const width = 40, height = 40
  const crc = (buf: Buffer) => {
    let c = ~0
    for (const byte of buf) {
      c ^= byte
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    }
    return ~c >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4)
    const tail = Buffer.alloc(4)
    tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 0)
    return Buffer.concat([head, data, tail])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const rows = Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x77)])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!))

test('creazione del nemico: domande da PDF e del GM, turni con passaggio e scarto, PNG nemico homebrew con ritratto', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/campagna/strumenti')
  const panel = page.getByRole('region', { name: 'Creazione del nemico' })
  await expect(panel).toBeVisible()

  await panel.getByLabel('PDF con le domande sul nemico').setInputFiles({ name: 'scheda-inventata.pdf', mimeType: 'application/pdf', buffer: sheet })
  await expect(panel.getByLabel('Usa le 4 domande di «scheda-inventata.pdf»')).toBeChecked()
  await panel.getByText('Vedi le domande lette').click()
  await expect(panel.getByText('Quale ponte inventato ha fatto crollare la Regina di Sale?')).toBeVisible()
  // due domande del GM su sei, pescate tutte: con uno scarto almeno una resta, qualunque sia l'ordine
  await panel.getByLabel('Domande del GM (homebrew), una per riga').fill('Perché la regina teme la pioggia?\nChi custodisce la sua ombra inventata?')
  await panel.getByLabel('Giocatori in ordine di turno, uno per riga').fill('Ada\nBruno')
  await panel.getByLabel('Domande da pescare').fill('6')
  await expect(panel.getByText('Mazzo: 6 domande; se ne pescano 6.')).toBeVisible()
  await panel.getByRole('button', { name: 'Pesca 6 domande e inizia' }).click()

  // Ada passa la prima domanda a Bruno; il turno va comunque a Bruno
  await expect(panel.getByRole('status').filter({ hasText: 'Domanda 1 di 6' })).toContainText('tocca a Ada')
  await panel.getByLabel('Risponde').selectOption('Bruno')
  await panel.getByLabel('Risposta', { exact: true }).fill('Prima risposta inventata.')
  await panel.getByRole('button', { name: 'Registra la risposta' }).click()
  await expect(panel.getByRole('status').filter({ hasText: 'Domanda 2 di 6' })).toContainText('tocca a Bruno')
  // scarto: Bruno resta di turno; «annulla» rimette la domanda
  const second = await panel.getByLabel('Domanda sul tavolo').innerText()
  await panel.getByRole('button', { name: 'Scarta la domanda' }).click()
  await expect(panel.getByRole('status').filter({ hasText: 'Domanda 3 di 6' })).toContainText('tocca a Bruno')
  await panel.getByRole('button', { name: 'Annulla l’ultima' }).click()
  await expect(panel.getByLabel('Domanda sul tavolo')).toHaveText(second)
  await panel.getByRole('button', { name: 'Scarta la domanda' }).click()

  // la partita sopravvive al ricaricamento della pagina
  await page.reload()
  await expect(panel.getByRole('status').filter({ hasText: 'Domanda 3 di 6' })).toContainText('tocca a Bruno')
  for (const [i, who] of [[3, 'Bruno'], [4, 'Ada'], [5, 'Bruno'], [6, 'Ada']] as const) {
    await expect(panel.getByRole('status').filter({ hasText: `Domanda ${i} di 6` })).toContainText(`tocca a ${who}`)
    await panel.getByLabel('Risposta', { exact: true }).fill(`Risposta inventata ${i}.`)
    await panel.getByRole('button', { name: 'Registra la risposta' }).click()
  }
  await expect(panel.getByRole('status').filter({ hasText: 'Domande finite: 5 risposte, 1 scartata' })).toBeVisible()
  await panel.getByLabel('Risposta 1 di Bruno').fill('Prima risposta corretta.')
  await panel.getByLabel('Nome del nemico').fill('Regina di Sale')
  await page.screenshot({ path: info.outputPath('riepilogo.png'), fullPage: true })
  await panel.getByRole('button', { name: 'Crea il PNG nemico' }).click()

  await expect(panel.getByRole('status').filter({ hasText: 'Regina di Sale' })).toContainText('nemico homebrew, con 5 risposte')
  await panel.getByLabel('Immagine per Regina di Sale').setInputFiles({ name: 'ritratto-inventato.png', mimeType: 'image/png', buffer: portraitPng() })
  await expect.poll(async () => (await saved(page)).npcs.find((n: { name: string }) => n.name === 'Regina di Sale')?.portraitKey).toMatch(/^portrait:/)
  const campaign = await saved(page)
  expect(campaign.villainBuilder).toEqual({ questions: ['Perché la regina teme la pioggia?', 'Chi custodisce la sua ombra inventata?'] })
  const villain = campaign.npcs.find((n: { name: string }) => n.name === 'Regina di Sale')
  expect(villain).toMatchObject({ role: 'villain', homebrew: true })
  expect(villain.villainAnswers[0]).toMatchObject({ player: 'Bruno', answer: 'Prima risposta corretta.' })

  await panel.getByRole('button', { name: 'Apri i PNG' }).click()
  await expect(page).toHaveURL(/#\/campagna\/png$/)
  const npc = page.locator('.card', { hasText: 'Regina di Sale' })
  await expect(npc.locator('.tag', { hasText: 'nemico' })).toBeVisible()
  await expect(npc.locator('.tag', { hasText: 'homebrew' })).toBeVisible()
  await npc.getByRole('button', { name: /Regina di Sale/ }).click()
  await npc.getByText('Risposte della sessione zero · 5').click()
  await expect(npc.getByText('Prima risposta corretta.')).toBeVisible()
  await page.screenshot({ path: info.outputPath('png-nemico.png'), fullPage: true })
  expect(errors).toEqual([])
})

test('guida della campagna e sessione zero portano alla creazione del nemico', async ({ page }) => {
  await page.goto('/#/campagna/sessione-zero')
  await page.getByRole('link', { name: 'creazione del nemico' }).first().click()
  await expect(page).toHaveURL(/#\/campagna\/strumenti$/)
  await expect(page.getByRole('heading', { name: 'Creazione del nemico' })).toBeVisible()
})
