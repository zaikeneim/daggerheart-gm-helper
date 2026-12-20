import { expect, type Page, test } from '@playwright/test'
import { fillField } from './fillField.ts'

/** Avventura d'esempio dell'app (testo inventato): porta schede, scontri preparati e pregenerati */
async function importExampleAdventure(page: Page) {
  await page.goto('/#/campagna/avventura')
  await page.getByRole('button', { name: 'Importa avventura…' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Importa un’avventura' })
  await dialog.getByText('Come preparare un file per l’import').click()
  await dialog.getByRole('button', { name: 'Prova con l’avventura d’esempio' }).click()
  await dialog.getByRole('button', { name: 'Salva l’avventura' }).click()
  await dialog.getByRole('button', { name: 'Apri l’avventura' }).click()
  await expect(page.getByRole('toolbar', { name: 'Azioni per Il Faro Spento' })).toBeVisible()
}

async function addCharacter(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await expect(page).toHaveURL(/#\/pg\/pc-/)
}

test('primo avvio: primi passi, nuovo PG, PF segnati e annullati con Ctrl+Z', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Primi passi' })).toBeVisible()
  await addCharacter(page)
  await page.goto('/#/sessione')
  const plus = page.getByRole('button', { name: 'PF più' }).first()
  await plus.click()
  await plus.click()
  await expect(page.locator('.track-label').first()).toContainText('PF 2/')
  // Ctrl+Z vale fuori dai campi di testo
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Control+z')
  await expect(page.locator('.track-label').first()).toContainText('PF 0/')
  await expect(page.locator('.notices')).toContainText('Annullato')
})

test('avventura d’esempio: import, correzione di una scena, ricarica', async ({ page }) => {
  await importExampleAdventure(page)
  await page.getByRole('button', { name: 'Modifica', exact: true }).click()
  const title = page.getByRole('textbox', { name: 'Titolo della scena' })
  await fillField(title, 'Scena 1: Il vecchio molo')
  await title.press('Enter')
  await page.getByRole('button', { name: 'Fine modifiche' }).click()
  await page.reload()
  await expect(page.locator('.adventure-scene-link').first()).toContainText('Il vecchio molo')
})

test('lettore avventura: la legenda resta accessibile e nel viewport desktop a 1280, 1600 e 1920 px', async ({ page }, testInfo) => {
  await importExampleAdventure(page)

  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    const legendButton = page.getByRole('button', { name: /Legenda/ })
    await expect(legendButton).toBeVisible()
    await legendButton.click()
    const dialog = page.getByRole('dialog', { name: 'Legenda dei simboli della scena' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Mappa')

    const bounds = await dialog.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: testInfo.outputPath(`scene-legend-${width}.png`) })
    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth > window.innerWidth,
      elements: Array.from(document.querySelectorAll<HTMLElement>('body *'))
        .map((element) => ({
          tag: element.tagName,
          className: typeof element.className === 'string' ? element.className : '',
          left: Math.round(element.getBoundingClientRect().left),
          right: Math.round(element.getBoundingClientRect().right),
          width: element.scrollWidth,
          clientWidth: element.clientWidth,
        }))
        .filter((element) => element.left < -1 || element.right > window.innerWidth + 1 || element.width > element.clientWidth + 1)
        .slice(0, 12),
    }))
    expect(overflow.page, JSON.stringify(overflow.elements)).toBe(false)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
})

test('rotte: sezione del PG nell’indirizzo, ricarica, Indietro e Avanti', async ({ page }) => {
  await addCharacter(page)
  await page.getByRole('button', { name: 'Equipaggiamento' }).click()
  await expect(page).toHaveURL(/#\/pg\/pc-[^/]+\/equipaggiamento$/)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Equipaggiamento' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('group', { name: 'Sezioni di Al tavolo' }).getByRole('link', { name: 'Sessione', exact: true }).click()
  await page.getByRole('group', { name: 'Sezioni di Al tavolo' }).getByRole('link', { name: 'Scontro' }).click()
  await expect(page).toHaveTitle(/^Scontro/)
  await page.goBack()
  await expect(page).toHaveURL(/#\/sessione$/)
  await page.goBack()
  await expect(page).toHaveURL(/equipaggiamento$/)
  await page.goForward()
  await expect(page).toHaveURL(/#\/sessione$/)
  await page.goForward()
  await expect(page).toHaveURL(/#\/scontro$/)
})

test('schermo giocatori: la Paura si aggiorna, i luoghi nascosti non compaiono', async ({ page, context }) => {
  await page.goto('/')
  // mappa della campagna dall'import unico: un'immagine generata al volo
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 200
    c.height = 120
    const g = c.getContext('2d')!
    g.fillStyle = '#6a8'
    g.fillRect(0, 0, 200, 120)
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page.getByLabel('File da importare').setInputFiles({ name: 'porto.png', mimeType: 'image/png', buffer: Buffer.from(png) })
  await page.getByRole('radio', { name: 'Mappa della campagna' }).check()
  await page.getByRole('button', { name: 'Continua' }).click()
  await page.goto('/#/campagna/mappa')
  await page.locator('.map-wrap img').click({ position: { x: 100, y: 60 } })
  await fillField(page.getByRole('dialog').getByRole('textbox', { name: 'Nome' }), 'Covo')
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()

  // la mappa sullo schermo giocatori, scelta dal pannello «Giocatori»
  await page.getByRole('button', { name: 'Giocatori' }).first().click()
  const panel = page.getByRole('dialog', { name: 'Schermo per i giocatori' })
  await panel.getByRole('combobox', { name: 'Immagine' }).selectOption('map')
  await panel.getByRole('button', { name: 'Chiudi' }).click()

  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('.ps-image img')).toBeVisible()
  await expect(players.locator('.ps-image .map-pin')).toHaveCount(0)

  await page.getByRole('button', { name: 'Guadagna Paura' }).click()
  await page.getByRole('button', { name: 'Guadagna Paura' }).click()
  await expect(players.locator('body')).toContainText(/Paura\s*2/)

  await page.getByRole('button', { name: 'Covo: visibile ai giocatori' }).click()
  await expect(players.locator('.ps-image .map-pin')).toHaveText(['Covo'])
})

test('ritratto del PG: resta privato finché il GM non lo mostra', async ({ page, context }) => {
  await addCharacter(page)
  await fillField(page.getByLabel('Nome'), 'Seren')
  const png = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 24
    canvas.height = 24
    const brush = canvas.getContext('2d')!
    brush.fillStyle = '#7b9'
    brush.fillRect(0, 0, 24, 24)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!), 'image/png'))
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page.getByLabel('Immagine per Seren').setInputFiles({ name: 'seren.png', mimeType: 'image/png', buffer: Buffer.from(png) })
  await expect(page.getByAltText('Ritratto di Seren')).toBeVisible()
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('.ps-portrait-name')).toHaveCount(0)
  await page.getByRole('button', { name: 'Mostra ai giocatori' }).click()
  await expect(players.getByAltText('Ritratto di Seren')).toBeVisible()
  await page.getByRole('button', { name: 'Nascondi ai giocatori' }).click()
  await expect(players.locator('.ps-portrait-name')).toHaveCount(0)
})

test('backup completo: esportazione e ripristino su un profilo pulito conservano PG e mappa', async ({ page, browser, baseURL }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await fillField(page.getByLabel('Nome'), 'Seren')
  await page.getByRole('button', { name: 'Guadagna Paura' }).click()
  await page.getByRole('button', { name: 'Guadagna Paura' }).click()

  // Una mappa sintetica verifica anche che il backup trasporti i blob di IndexedDB.
  const png = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 80
    canvas.height = 48
    const context = canvas.getContext('2d')!
    context.fillStyle = '#6a8'
    context.fillRect(0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!), 'image/png'))
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page.getByLabel('File da importare').setInputFiles({ name: 'mappa.png', mimeType: 'image/png', buffer: Buffer.from(png) })
  await page.getByRole('radio', { name: 'Mappa della campagna' }).check()
  await page.getByRole('button', { name: 'Continua' }).click()
  await page.goto('/#/campagna/mappa')
  await expect(page.locator('.map-wrap img')).toBeVisible()

  await page.goto('/#/dati')
  // Su Windows Edge blocca il file temporaneo del download finché il contesto è aperto.
  // Cattura il Blob prima che il browser lo scarichi, e verifica comunque l'evento di download.
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (blob) => {
      if (blob instanceof Blob && blob.type === 'application/json') {
        (window as Window & { backupText?: Promise<string> }).backupText = blob.text()
      }
      return create(blob)
    }
  })
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Esporta backup completo (con mappe e immagini)' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.cuore-backup\.json$/)
  const backupBuffer = Buffer.from(await page.evaluate(() => (window as Window & { backupText?: Promise<string> }).backupText!), 'utf8')
  const backupData = JSON.parse(backupBuffer.toString('utf8'))
  expect(backupData.files).toHaveLength(1)
  expect(backupData.files[0].key).toMatch(/^map:/)

  // Il secondo contesto simula un altro browser o un profilo appena installato.
  // stesso server del test (porta della configurazione), mai una porta scritta a mano
  const cleanContext = await browser.newContext({ baseURL, locale: 'it-IT' })
  try {
    const cleanPage = await cleanContext.newPage()
    await cleanPage.goto('/#/dati')
    await cleanPage.locator('input[type=file][accept="application/json,.json"]').setInputFiles({
      name: 'cuore-della-tavola.cuore-backup.json',
      mimeType: 'application/json',
      buffer: backupBuffer,
    })
    await cleanPage.getByRole('alertdialog').getByRole('button', { name: 'Sostituisci i dati' }).click()
    await expect(cleanPage.getByRole('status')).toContainText('Backup completo ripristinato (1 file)')
    await cleanPage.goto('/#/pg')
    await expect(cleanPage.getByLabel('Nome')).toHaveValue('Seren')
    await expect(cleanPage.locator('.fear-tracker')).toContainText('2')
    await cleanPage.goto('/#/campagna/mappa')
    await expect(cleanPage.locator('.map-wrap img')).toBeVisible()
  } finally {
    await cleanContext.close()
  }
})

test('scontro: avvio da uno scontro preparato, riepilogo stampabile, fine', async ({ page }) => {
  await importExampleAdventure(page)
  await page.goto('/#/prepara')
  await page.getByRole('button', { name: 'Apri' }).first().click()
  await page.getByRole('button', { name: 'Avvia scontro' }).click()
  await expect(page).toHaveURL(/#\/scontro$/)
  await page.getByRole('button', { name: 'Guadagna Paura' }).click()
  // la stampa del browser non si apre nei test: si guarda il riepilogo messo nella pagina
  await page.evaluate(() => {
    ;(window as unknown as { printed: string }).printed = ''
    window.print = () => {
      ;(window as unknown as { printed: string }).printed = document.querySelector('.combat-print')?.textContent ?? ''
    }
  })
  await page.getByRole('button', { name: /Riepilogo/ }).click()
  const printed = await page.evaluate(() => (window as unknown as { printed: string }).printed)
  expect(printed).toContain('Granchio delle secche')
  expect(printed).toContain('Paura +1')
  await page.getByRole('button', { name: 'Termina' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Termina' }).click()
  await expect(page.getByRole('button', { name: /Stampa il riepilogo di/ })).toBeVisible()
})
