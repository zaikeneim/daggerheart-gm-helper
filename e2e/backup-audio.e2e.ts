import { expect, test } from '@playwright/test'

/** Un WAV di pochi millisecondi, generato qui: nessun file audio nel repository */
function tinyWav(): Buffer {
  const samples = 400
  const b = Buffer.alloc(44 + samples * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + samples * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(8000, 24)
  b.writeUInt32LE(16000, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(samples * 2, 40)
  return b
}

test('backup completo con i file audio, solo se richiesto, ripristinato su un profilo pulito', async ({ page, browser, baseURL }) => {
  await page.goto('/#/atmosfera/biblioteca')
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'pioggia-inventata.wav', mimeType: 'audio/wav', buffer: tinyWav() })
  await expect(page.getByRole('textbox', { name: 'Nome della traccia' })).toHaveCount(1)

  await page.goto('/#/dati')
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (blob) => {
      if (blob instanceof Blob && blob.type === 'application/json') (window as Window & { backupText?: Promise<string> }).backupText = blob.text()
      return create(blob)
    }
  })
  const exportFull = page.getByRole('button', { name: 'Esporta backup completo (con mappe e immagini)' })

  // senza la casella l'audio resta fuori, come prima
  let download = page.waitForEvent('download')
  await exportFull.click()
  await download
  let backup = JSON.parse(await page.evaluate(() => (window as Window & { backupText?: Promise<string> }).backupText!))
  expect(backup.files.filter((f: { key: string }) => f.key.startsWith('audio:'))).toHaveLength(0)

  await page.getByRole('checkbox', { name: /includi anche i file audio \(1 brano/ }).check()
  download = page.waitForEvent('download')
  await exportFull.click()
  await download
  const text = await page.evaluate(() => (window as Window & { backupText?: Promise<string> }).backupText!)
  backup = JSON.parse(text)
  expect(backup.files.filter((f: { key: string }) => f.key.startsWith('audio:'))).toHaveLength(1)

  const clean = await browser.newContext({ baseURL, locale: 'it-IT' })
  try {
    const p = await clean.newPage()
    await p.goto('/#/dati')
    await p.locator('input[type=file][accept="application/json,.json"]').setInputFiles({ name: 'con-audio.cuore-backup.json', mimeType: 'application/json', buffer: Buffer.from(text, 'utf8') })
    await p.getByRole('alertdialog').getByRole('button', { name: 'Sostituisci i dati' }).click()
    await expect(p.getByRole('status')).toContainText('Backup completo ripristinato (1 file)')
    await p.goto('/#/atmosfera/biblioteca')
    await expect(p.getByRole('textbox', { name: 'Nome della traccia' })).toHaveCount(1)
    await expect(p.getByText('File non presente in questo browser.')).toHaveCount(0)
  } finally {
    await clean.close()
  }
})
