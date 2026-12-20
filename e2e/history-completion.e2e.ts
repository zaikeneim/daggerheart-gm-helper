import { expect, test, type Page } from '@playwright/test'
import { fillField } from './fillField.ts'

async function addEntry(page: Page, title: string, recap: string, tag: string) {
  await page.getByRole('button', { name: '+ Nuova voce nello storico', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Archivia nello storico', exact: true })
  await fillField(dialog.getByLabel('Titolo', { exact: true }), title)
  await fillField(dialog.getByPlaceholder(/Eventi salienti/), recap)
  await fillField(dialog.getByLabel('Appunti privati del GM', { exact: true }), 'SEGRETO-SOLO-GM')
  await fillField(dialog.getByLabel('Tag privati (separati da virgole)', { exact: true }), tag)
  await dialog.getByRole('checkbox', { name: 'Mostra ora ai giocatori sullo schermo secondario' }).check()
  await dialog.getByRole('button', { name: 'Archivia nello storico', exact: true }).click()
  await expect(dialog).toHaveCount(0)
}

test('ricerca privata, tag, Markdown e più recap persistono senza proiettare i segreti', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/#/campagna/storico')
  await addEntry(page, 'Il porto', '**Una barca**\n\n<script>window.hacked=1</script>', 'Mare, Alleati')
  await addEntry(page, 'La torre', '# Una luce\n\n- Primo\n- Secondo', 'Monti')
  await fillField(page.getByLabel('Cerca nello storico'), 'SEGRETO-SOLO-GM')
  await expect(page.locator('article')).toHaveCount(2)
  const tags = page.getByRole('group', { name: 'Filtra per tag' })
  await tags.getByRole('button', { name: 'Monti', exact: true }).click()
  await expect(page.locator('article')).toHaveCount(1)
  await expect(page.locator('article')).toContainText('La torre')
  await tags.getByRole('button', { name: 'Alleati', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Nessuna voce')
  await tags.getByRole('button', { name: 'Monti', exact: true }).click()
  await tags.getByRole('button', { name: 'Mare', exact: true }).click()
  await expect(page.locator('article')).toHaveCount(1)
  await expect(page.locator('article')).toContainText('Il porto')
  await fillField(page.getByLabel('Cerca nello storico'), 'assente')
  await expect(page.getByRole('status')).toContainText('Nessuna voce')
  await page.reload()
  await expect(page.locator('article')).toHaveCount(2)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('.ps-recap')).toHaveCount(2)
  await expect(players.locator('.ps-recap strong')).toHaveText('Una barca')
  await expect(players.locator('.ps-recap ul li')).toHaveCount(2)
  await expect(players.locator('.ps-recap script')).toHaveCount(0)
  expect(await players.content()).not.toMatch(/SEGRETO-SOLO-GM|Monti|Alleati/)
  expect(await players.evaluate(() => (window as Window & { hacked?: unknown }).hacked)).toBeUndefined()
  const first = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Il porto', exact: true }) })
  await first.getByRole('button', { name: 'Togli dallo schermo' }).click()
  await expect(players.locator('.ps-recap')).toHaveCount(1)
  await expect(players.locator('.ps-recap')).toContainText('La torre')
  expect(errors).toEqual([])
})

test('allegato privato incluso nel backup completo e ripristinato su un profilo pulito', async ({ page, browser, baseURL }) => {
  await page.goto('/#/campagna/storico')
  await addEntry(page, 'Mappa privata', 'Recap pubblico', 'Segreto-tag')
  const article = page.locator('article')
  await article.getByText('Allegati privati (0)', { exact: true }).click()
  const bytes = Buffer.from('Dati sintetici privati della mappa, senza testo di manuali.')
  await article.getByLabel('Aggiungi allegato (massimo 20 MB)').setInputFiles({ name: 'mappa-privata.txt', mimeType: 'text/plain', buffer: bytes })
  // un file non immagine non è un link aperto nell'app: si scarica soltanto come dati grezzi
  await expect(article.getByText('mappa-privata.txt', { exact: true })).toBeVisible()
  await expect(article.getByRole('link', { name: 'mappa-privata.txt' })).toHaveCount(0)
  const players = await page.context().newPage()
  await players.goto('/?schermo=giocatori')
  expect(await players.content()).not.toMatch(/mappa-privata.txt|Segreto-tag|SEGRETO-SOLO-GM/)
  await page.goto('/#/dati')
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (blob) => {
      if (blob instanceof Blob && blob.type === 'application/json') (window as Window & { backupText?: Promise<string> }).backupText = blob.text()
      return create(blob)
    }
  })
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Esporta backup completo (con mappe e immagini)', exact: true }).click()
  const backup = await downloading
  expect(backup.suggestedFilename()).toMatch(/\.cuore-backup\.json$/)
  const text = await page.evaluate(() => (window as Window & { backupText?: Promise<string> }).backupText!)
  const data = JSON.parse(text)
  expect(data.files.some((file: { key: string; data: string }) => file.key.startsWith('history:') && file.data === bytes.toString('base64'))).toBe(true)
  const clean = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  try {
    const restored = await clean.newPage()
    await restored.goto('/#/dati')
    await restored.locator('input[type=file][accept="application/json,.json"]').setInputFiles({ name: 'history.cuore-backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await restored.getByRole('alertdialog').getByRole('button', { name: 'Sostituisci i dati' }).click()
    await restored.goto('/#/campagna/storico')
    await restored.getByText('Allegati privati (1)', { exact: true }).click()
    await expect(restored.getByText('mappa-privata.txt', { exact: true })).toBeVisible()
    // il file esce come dati grezzi (mai text/html o svg eseguibili nell'app), con il contenuto ripristinato
    await restored.evaluate(() => {
      const create = URL.createObjectURL.bind(URL)
      URL.createObjectURL = (blob) => {
        if (blob instanceof Blob) (window as Window & { rawFile?: Promise<[string, string]> }).rawFile = blob.text().then((text) => [blob.type, text])
        return create(blob)
      }
    })
    const downloaded = restored.waitForEvent('download')
    await restored.getByRole('button', { name: 'Scarica', exact: true }).click()
    expect((await downloaded).suggestedFilename()).toBe('mappa-privata.txt')
    expect(await restored.evaluate(() => (window as Window & { rawFile?: Promise<[string, string]> }).rawFile!)).toEqual(['application/octet-stream', bytes.toString()])
  } finally { await clean.close() }
})

test('una mappa dello Storico con il formato precedente resta privata fino alla condivisione', async ({ page, context }) => {
  await page.goto('/#/campagna/storico')
  await addEntry(page, 'Mappa del molo', 'Recap pubblico', 'Porto')
  await page.getByText('Allegati privati (0)', { exact: true }).click()
  const image = await page.evaluate(() => document.createElement('canvas').toDataURL('image/png').split(',')[1])
  await page.getByLabel('Aggiungi allegato (massimo 20 MB)').setInputFiles({ name: 'mappa-molo.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await expect(page.getByRole('link', { name: 'mappa-molo.png', exact: true })).toBeVisible()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign'
    const campaign = JSON.parse(localStorage.getItem(key)!)
    const [image] = campaign.history[0].attachments
    campaign.history[0].attachments = [{ id: image.id, name: image.name, key: image.blobKey, addedAt: Date.now() }]
    localStorage.setItem(key, JSON.stringify(campaign))
  })
  await page.reload()
  await page.getByText('Allegati privati (1)', { exact: true }).click()
  await page.getByText('Anteprima privata', { exact: true }).click()
  const preview = page.getByRole('img', { name: 'mappa-molo.png' })
  await expect(preview).toBeVisible()
  await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('img[src^="blob:"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Mostra immagine ai giocatori', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mostra immagine', exact: true }).click()
  await expect(players.locator('img[src^="blob:"]')).toBeVisible()
})
