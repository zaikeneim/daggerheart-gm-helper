import { expect, test } from '@playwright/test'

test('background: compila, ricarica, cambia classe e ritrova le risposte', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('bard')
  await page.getByRole('button', { name: 'Storia e note', exact: true }).click()
  await page.getByRole('button', { name: 'Aggiungi una domanda · Bardo', exact: true }).click()
  await page.getByRole('textbox', { name: 'Domanda 1 · Bardo', exact: true }).fill('Quale promessa custodisci?')
  await page.getByRole('textbox', { name: 'Risposta 1 · Bardo', exact: true }).fill('Ritrovare il faro di vetro.')
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].background?.[0]?.answer)).toBe('Ritrovare il faro di vetro.')
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Risposta 1 · Bardo', exact: true })).toHaveValue('Ritrovare il faro di vetro.')
  await page.getByRole('button', { name: 'Scheda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('druid')
  await page.getByRole('button', { name: 'Storia e note', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Risposta 1 · Bardo', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Scheda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('bard')
  await page.getByRole('button', { name: 'Storia e note', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Risposta 1 · Bardo', exact: true })).toHaveValue('Ritrovare il faro di vetro.')
  expect(errors).toEqual([])
})

test('background dal manuale: risponde ed esporta senza testo importato nella copia condivisibile', async ({ page }, info) => {
  await page.goto('/#/pg')
  await page.evaluate(async () => {
    const request = indexedDB.open('daggerheart-gm-helper-files', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('blobs')
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    const tx = db.transaction('blobs', 'readwrite')
    const book = { lang: 'it', title: 'Manuale inventato', pages: [{ page: 1, label: '1', section: 'Classi › Bardo', text: 'DOMANDE SUL BACKGROUND\n• Quale faro inventato cerchi?\nLEGAMI' }] }
    tx.objectStore('blobs').put(new Blob([JSON.stringify(book)], { type: 'application/json' }), 'book:index')
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error) })
    db.close()
  })
  await page.reload()
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('bard')
  await page.getByRole('button', { name: 'Storia e note', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Domanda 1 · Bardo', exact: true })).toHaveValue('Quale faro inventato cerchi?')
  await page.getByRole('textbox', { name: 'Risposta 1 · Bardo', exact: true }).fill('Il faro di Vetro.')
  await page.screenshot({ path: info.outputPath('background.png'), fullPage: true })
  await page.locator('.pc-editor').getByRole('button', { name: 'Esporta…', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: /Da condividere/ }).check()
  await dialog.getByRole('checkbox', { name: /Includi agganci e note/ }).check()
  // Legge il Blob scaricato: su Windows il browser può mantenere un lock sul file temporaneo di Playwright.
  await page.evaluate(() => {
    const createObjectURL = URL.createObjectURL
    URL.createObjectURL = (object) => {
      if (object instanceof Blob && object.type.includes('json')) (window as Window & { sheetExport?: Promise<string> }).sheetExport = object.text()
      return createObjectURL.call(URL, object)
    }
  })
  const pending = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Scarica', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toMatch(/\.condivisibile\.dhpc\.json$/)
  const content = JSON.parse(await page.evaluate(async () => (window as Window & { sheetExport?: Promise<string> }).sheetExport!))
  expect(content.pcs[0].background[0]).toMatchObject({ question: '', answer: 'Il faro di Vetro.', source: 'import' })
  expect(JSON.stringify(content)).not.toContain('Quale faro inventato cerchi?')
})

test('genera proposte, modifica entrambe le categorie e conserva le rimozioni del manuale', async ({ page }, info) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByRole('button', { name: 'Storia e note', exact: true }).click()
  await page.getByRole('button', { name: 'Genera domande · Guerriero', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].background?.length ?? 0)).toBe(0)
  await page.getByRole('button', { name: 'Aggiungi proposta 1 · Guerriero', exact: true }).click()
  await page.getByRole('textbox', { name: 'Domanda 1 · Guerriero', exact: true }).fill('Quale insegnamento ricordi?')
  await page.getByRole('textbox', { name: 'Risposta 1 · Guerriero', exact: true }).fill('Ascoltare prima di combattere.')
  await page.getByRole('button', { name: 'Genera domande · Background', exact: true }).click()
  await page.getByRole('button', { name: 'Aggiungi proposta 1 · Background', exact: true }).click()
  await page.getByRole('textbox', { name: 'Domanda 1 · Background', exact: true }).fill('Quale casa cerchi?')
  await page.getByRole('textbox', { name: 'Risposta 1 · Background', exact: true }).fill('Quella vicina al faro.')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.screenshot({ path: info.outputPath(`domande-${width}.png`), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Risposta 1 · Guerriero', exact: true })).toHaveValue('Ascoltare prima di combattere.')
  await expect(page.getByRole('textbox', { name: 'Risposta 1 · Background', exact: true })).toHaveValue('Quella vicina al faro.')
  await page.getByRole('button', { name: 'Rimuovi domanda 1 · Guerriero', exact: true }).click()
  await page.getByRole('button', { name: 'Rimuovi domanda 1 · Background', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Domanda 1 · Guerriero', exact: true })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Domanda 1 · Background', exact: true })).toHaveCount(0)
})
