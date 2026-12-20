import { expect, test } from '@playwright/test'
import { deflateSync } from 'node:zlib'

/** PNG 60×80 a tinta unita, generato qui: nessuna immagine nel repository */
function portraitPng(): Buffer {
  const width = 60, height = 80
  const crc = (buf: Buffer) => {
    let c = ~0
    for (const byte of buf) { c ^= byte; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 }
    return (~c >>> 0)
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4)
    const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 0)
    return Buffer.concat([head, data, tail])
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2
  const rows = Buffer.concat(Array.from({ length: height }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, y < height / 2 ? 0x55 : 0xaa)])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

test('stampa della scheda: origine, comunità, sottoclasse e ritratto in un riquadro accanto all’intestazione', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByLabel('Immagine per Nuovo personaggio', { exact: true }).setInputFiles({ name: 'ritratto-inventato.png', mimeType: 'image/png', buffer: portraitPng() })
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].portraitKey)).toMatch(/^portrait:/)
  await page.evaluate(() => {
    ;(window as Window & { printedHtml?: string }).printedHtml = ''
    window.print = () => {
      const sheet = document.querySelector('.pc-print')
      ;(window as Window & { printedHtml?: string }).printedHtml = sheet?.outerHTML ?? ''
    }
  })
  await page.locator('.pc-editor').getByRole('button', { name: 'Esporta…', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Stampa o PDF', exact: true }).check()
  await dialog.getByRole('button', { name: 'Stampa', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { printedHtml?: string }).printedHtml)).toContain('pc-portrait-frame')
  const html = await page.evaluate(() => (window as Window & { printedHtml?: string }).printedHtml!)
  for (const text of ['Origine, comunità e sottoclasse', 'Origine:', 'Comunità:', 'Sottoclasse:', 'Ritratto di Nuovo personaggio']) expect(html).toContain(text)

  // impaginazione: si ricrea la scheda stampata e la si fotografa con i fogli di stile di stampa
  await page.keyboard.press('Escape')
  await page.evaluate((markup) => {
    const holder = document.createElement('div')
    holder.innerHTML = markup
    const sheet = holder.firstElementChild as HTMLElement
    sheet.querySelectorAll('img').forEach((img) => { img.src = document.querySelector<HTMLImageElement>('.portrait-field img')?.src ?? img.src })
    document.body.append(sheet)
  }, html)
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize({ width: 794, height: 1123 })
  const frame = page.locator('.pc-print .pc-portrait-frame')
  await expect(frame).toBeVisible()
  const box = (await frame.boundingBox())!, main = (await page.locator('.pc-print .pc-top-main').boundingBox())!
  // il riquadro sta a destra dell'intestazione, senza sovrapporsi, con proporzione verticale
  expect(box.x).toBeGreaterThanOrEqual(main.x + main.width)
  expect(box.height).toBeGreaterThan(box.width)
  await page.screenshot({ path: info.outputPath('scheda-stampata.png'), fullPage: true })
  expect(errors).toEqual([])
})
