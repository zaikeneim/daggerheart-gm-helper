import { crc32, deflateRawSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'

async function openAcademy(page: Page, tab = 'studio') {
  await page.goto(`/#/academy/${tab}`)
  await expect(page.getByRole('heading', { name: 'Academy', exact: true })).toBeVisible()
}

function smallPdf(): Buffer {
  const contents = 'BT /F1 14 Tf 50 700 Td (Esempio PDF sintetico per Academy) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /PageLabels << /Nums [0 << /P (iv) >>] >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`,
  ]
  let doc = '%PDF-1.7\n'
  const offsets = objects.map((object, i) => {
    const offset = doc.length
    doc += `${i + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = doc.length
  doc += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  return Buffer.from(doc + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii')
}

function smallDocx(): Buffer {
  const name = Buffer.from('word/document.xml')
  const xml = Buffer.from('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Sezione Word</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Prima cella</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Seconda cella</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>')
  const payload = deflateRawSync(xml)
  const local = Buffer.alloc(30)
  const central = Buffer.alloc(46)
  const end = Buffer.alloc(22)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(crc32(xml), 14)
  local.writeUInt32LE(payload.length, 18)
  local.writeUInt32LE(xml.length, 22)
  local.writeUInt16LE(name.length, 26)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  local.copy(central, 6, 4, 28)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + name.length, 12)
  end.writeUInt32LE(local.length + name.length + payload.length, 16)
  return Buffer.concat([local, name, payload, central, name, end])
}

async function importManual(page: Page, title: string, version: string, name: string, buffer: Buffer, update = false) {
  const form = page.locator('form').filter({ has: page.getByLabel('File del manuale') })
  if (update) await form.getByLabel('Fonte da aggiornare').selectOption({ label: title })
  await form.getByLabel('Titolo della fonte').fill(title)
  await form.getByLabel('Versione', { exact: true }).fill(version)
  await form.getByLabel('File del manuale').setInputFiles({ name, mimeType: 'application/octet-stream', buffer })
  await form.getByRole('button', { name: 'Importa fonte' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Importazione completata' })).toBeVisible()
}

test('si entra dalla navigazione, si studia e si ritrovano progressi e lessico dopo il reload', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Sezioni dell’app' })
  const academy = nav.getByRole('group', { name: 'Contesto di lavoro' }).getByRole('link', { name: 'Academy', exact: true })
  await expect(page.getByRole('region', { name: 'Primi passi' })).toBeVisible()
  await academy.click()
  await expect(page).toHaveURL(/#\/academy$/)
  await expect(academy).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Percorsi di studio' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('region', { name: 'Primi passi' })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Percorsi di studio' })).toBeVisible()
  await page.getByRole('link', { name: 'La prima scena', exact: true }).first().click()
  await page.getByRole('button', { name: 'Inizia lezione' }).click()
  await page.getByRole('button', { name: 'Completa lezione' }).click()
  await page.getByRole('button', { name: 'Aggiungi ai preferiti' }).click()
  await expect(page.getByRole('button', { name: 'Rimuovi preferito' })).toBeVisible()
  await page.getByText('Fiction-first', { exact: true }).click()
  await expect(page.getByText('Partire da ciò che accade nel mondo immaginato.')).toBeVisible()
  await page.getByLabel('Cerca nell’Academy').fill('Reaction Roll')
  await page.getByRole('link', { name: 'Tiri di reazione', exact: true }).click()
  await expect(page.getByRole('link', { name: /Reaction Rolls/ })).toHaveAttribute('href', /#page=48$/)
  await page.getByRole('link', { name: 'Esercitazioni', exact: true }).click()
  const quiz = page.locator('details').filter({ has: page.getByText('Un successo con Paura', { exact: false }) })
  await quiz.locator('summary').click()
  await quiz.getByRole('radio', { name: 'Sì, con una complicazione' }).check()
  await quiz.getByRole('button', { name: 'Verifica risposta' }).click()
  await expect(quiz.getByRole('status')).toContainText('Risposta corretta')
  await page.getByRole('link', { name: 'Progressi', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Progressi' })).toBeVisible()
  for (const section of ['Completate', 'Preferiti', 'Ultime consultazioni']) {
    await expect(page.locator('section.academy-tile').filter({ has: page.getByRole('heading', { name: section, exact: true }) })
      .getByRole('link', { name: 'La prima scena', exact: true })).toBeVisible()
  }
  await expect(page.getByText('1 provate · 0 da ripassare')).toBeVisible()
})

test('solo le opzioni adottate entrano nella consultazione al tavolo', async ({ page }) => {
  await openAcademy(page, 'tavolo')
  await page.getByLabel('Cerca nell’Academy').fill('Fate Rolls')
  await expect(page.getByRole('status').filter({ hasText: 'pertinenti alla campagna' })).toHaveText('0 risultati pertinenti alla campagna')
  await page.getByRole('link', { name: 'Regole opzionali', exact: true }).click()
  await page.getByRole('link', { name: 'Tiri del fato' }).click()
  await page.getByRole('button', { name: 'Adotta nella campagna' }).click()
  await expect(page.getByText('Adottata nella campagna', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Indice dell’Academy' }).getByRole('link', { name: 'Al tavolo', exact: true }).click()
  await page.reload()
  await page.getByLabel('Cerca nell’Academy').fill('Fate Rolls')
  await page.getByText('Tiri del fato', { exact: true }).click()
  await expect(page.getByRole('link', { name: 'Apri scheda completa' })).toBeVisible()
})

test('presenta testo ed esercizi in una finestra senza note GM', async ({ page }, testInfo) => {
  await openAcademy(page, 'guida')
  await expect(page.getByRole('heading', { name: 'Note riservate al GM' })).toBeVisible()
  const open = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Apri introduzione standard' }).click()
  const presentation = await open
  await expect(presentation.getByRole('heading', { name: 'Come comincia una scena' })).toBeVisible()
  await expect(presentation.getByText('Note riservate al GM')).toHaveCount(0)
  await expect(presentation.getByRole('navigation')).toHaveCount(0)
  await presentation.getByRole('button', { name: 'Avanti' }).click()
  await expect(presentation.getByRole('heading', { name: 'Dall’intenzione al tiro' })).toBeFocused()
  await presentation.keyboard.press('ArrowRight')
  await expect(presentation.getByRole('heading', { name: 'Impariamo leggendo i dadi' })).toBeVisible()
  const downloaded = presentation.waitForEvent('download')
  await presentation.getByRole('button', { name: 'Scarica testo' }).click()
  expect((await downloaded).suggestedFilename()).toBe('daggerheart-standard.txt')
  await presentation.emulateMedia({ media: 'print' })
  await expect(presentation.getByRole('heading', { name: 'Cominciamo insieme' })).toBeVisible()
  await presentation.emulateMedia({ media: 'screen' })
  await presentation.screenshot({ path: testInfo.outputPath('academy-presentazione.png') })
})

test('importa, cita, valida, pubblica e segnala una fonte aggiornata', async ({ page }) => {
  await openAcademy(page, 'fonti')
  await importManual(page, 'Manuale sintetico del banco', '1.0', 'banco.md', Buffer.from('# Bottega\nLa vecchia scena è una prova inventata.'))
  await page.getByText('Manuale sintetico del banco · Manuale · Pubblicata').click()
  await page.getByRole('button', { name: 'Conferma verifica fonte' }).click()
  await expect(page.getByRole('button', { name: 'Revoca verifica fonte' })).toBeVisible()
  await page.getByRole('button', { name: 'Nuova bozza' }).click()
  await page.getByLabel('Titolo voce').fill('Bottega della prova')
  await page.getByLabel('Sintesi', { exact: true }).fill('Una situazione inventata usata per la verifica.')
  await page.getByLabel('Spiegazione originale').fill('Una spiegazione locale collegata al documento di prova.')
  await page.getByLabel('Fonte della voce').selectOption({ label: 'Manuale sintetico del banco · 1.0' })
  await page.getByLabel('Sezione citata').selectOption({ label: '1 · Bottega' })
  await page.getByRole('button', { name: 'Salva bozza' }).click()
  await page.getByText('Bottega della prova · v. 1 · bozza').click()
  await page.getByRole('button', { name: 'Invia in revisione' }).click()
  await page.getByRole('button', { name: 'Conferma validazione' }).click()
  await page.getByRole('button', { name: 'Pubblica in Academy' }).click()
  await expect(page.getByRole('link', { name: 'Apri scheda consultabile' })).toBeVisible()
  await importManual(page, 'Manuale sintetico del banco', '2.0', 'banco.md', Buffer.from('# Bottega\nUn testo diverso sostituisce la sezione.'), true)
  await expect(page.getByText('Bottega della prova · v. 1 · obsoleto')).toBeVisible()
  await page.getByRole('link', { name: 'Apri scheda consultabile' }).click()
  await expect(page.getByText('Revisione locale 1 · obsoleto', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: 'Manuale sintetico del banco · Bottega' }).click()
  await expect(page.getByText('La vecchia scena è una prova inventata.')).toBeVisible()
  await page.getByLabel('Confronta con un’altra versione').selectOption({ index: 1 })
  await expect(page.getByText('1 sezioni o pagine cambiate', { exact: false })).toBeVisible()
})

test('estrazione locale dei formati, con etichetta PDF distinta e HTML inerte', async ({ page }) => {
  await openAcademy(page, 'fonti')
  let remote = 0
  await page.route('https://academy-fixture.invalid/**', (route) => { remote++; return route.abort() })
  const fixtures = [
    { title: 'Sintetico HTML', name: 'test.html', text: 'Prima riga sicura', data: Buffer.from('<h2>Una sezione</h2><p>Prima riga sicura</p><img src="https://academy-fixture.invalid/leak"><script>document.body.textContent="Codice estraneo"</script>') },
    { title: 'Sintetico JSON', name: 'test.json', text: 'Testo JSON locale', data: Buffer.from('{"sections":[{"title":"Titolo JSON","text":"Testo JSON locale"}]}') },
    { title: 'Sintetico TXT', name: 'test.txt', text: 'Testo semplice locale', data: Buffer.from('Testo semplice locale') },
    { title: 'Sintetico PDF', name: 'test.pdf', text: 'Esempio PDF sintetico per Academy', data: smallPdf() },
    { title: 'Sintetico DOCX', name: 'test.docx', text: 'Prima cella | Seconda cella', data: smallDocx() },
  ]
  for (const fixture of fixtures) {
    await importManual(page, fixture.title, '1.0', fixture.name, fixture.data)
    await page.getByText(`${fixture.title} · Manuale · Pubblicata`, { exact: true }).click()
    await page.getByRole('link', { name: 'Apri v. 1.0' }).click()
    const summary = page.locator('.academy-tile details > summary').first()
    await expect(summary).toBeVisible()
    if (fixture.name.endsWith('.pdf')) await expect(summary).toContainText('PDF p. 1 · etichetta iv')
    await summary.click()
    await expect(page.getByText(fixture.text, { exact: true })).toBeVisible()
    await expect(page.getByText('Codice estraneo')).toHaveCount(0)
    await page.getByRole('link', { name: 'Manuali e fonti', exact: true }).click()
  }
  expect(remote).toBe(0)
})

test('salva e ripristina progressi e cronologia senza sostituire i manuali', async ({ page }) => {
  await openAcademy(page, 'voce~conversazione')
  await page.getByRole('button', { name: 'Completa lezione' }).click()
  await expect(page.getByRole('button', { name: 'Segna da ripassare' })).toBeVisible()
  await page.getByRole('link', { name: 'Progressi', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Esporta progressi' }).click()
  const download = await pending
  await page.getByRole('button', { name: 'Azzera progressi' }).click()
  await page.getByRole('button', { name: 'Azzera', exact: true }).click()
  await expect(page.getByRole('link', { name: 'La prima scena' })).toHaveCount(0)
  await page.getByLabel('Ripristina progressi da JSON').setInputFiles(await download.path())
  await page.getByRole('button', { name: 'Ripristina', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Progressi ripristinati' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'La prima scena' })).toHaveCount(2)
})

test('due finestre salvano preferiti distinti senza perdere modifiche', async ({ page, context }) => {
  const second = await context.newPage()
  await Promise.all([openAcademy(page, 'voce~conversazione'), openAcademy(second, 'voce~tiro-azione')])
  await Promise.all([page.getByRole('button', { name: 'Aggiungi ai preferiti' }).click(),
    second.getByRole('button', { name: 'Aggiungi ai preferiti' }).click()])
  await expect(page.getByRole('button', { name: 'Rimuovi preferito' })).toBeVisible()
  await expect(second.getByRole('button', { name: 'Rimuovi preferito' })).toBeVisible()
  await page.getByRole('link', { name: 'Progressi', exact: true }).click()
  const favorites = page.locator('section.academy-tile').filter({ has: page.getByRole('heading', { name: 'Preferiti', exact: true }) })
  await expect(favorites.getByRole('link')).toHaveCount(2)
})

test('house rule con storico e revisione visibile al tavolo', async ({ page }) => {
  await openAcademy(page, 'campagna')
  await page.getByLabel('Titolo house rule').fill('Corrente al molo')
  await page.getByLabel('Testo, motivazione e compromessi').fill('La corrente sposta ogni barca libera.')
  await page.getByLabel('Applicata in campagna').check()
  await page.getByRole('button', { name: 'Aggiungi house rule' }).click()
  await page.getByText('Corrente al molo · Adottata', { exact: true }).click()
  await page.getByRole('button', { name: 'Modifica house rule' }).click()
  await page.getByLabel('Testo, motivazione e compromessi').fill('La corrente sposta le barche solo quando sale la piena.')
  await page.getByRole('button', { name: 'Salva nuova revisione' }).click()
  await expect(page.getByRole('button', { name: 'Aggiungi house rule' })).toBeVisible()
  await expect(page.getByText('La corrente sposta ogni barca libera.', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Indice dell’Academy' }).getByRole('link', { name: 'Al tavolo', exact: true }).click()
  await page.reload()
  await page.getByText('Corrente al molo · House rule adottata').click()
  await expect(page.getByText('La corrente sposta le barche solo quando sale la piena.', { exact: true })).toBeVisible()
})

test('l’adozione Academy preserva un salvataggio iniziale incompleto', async ({ page }) => {
  await openAcademy(page, 'voce~fato')
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:activeCampaignId', '"camp-non-caricata"'))
  await page.getByRole('button', { name: 'Adotta nella campagna' }).click()
  await expect(page.getByRole('alert')).toContainText('Salvataggio della campagna incompleto')
  await expect(page.getByRole('button', { name: 'Adotta nella campagna' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('daggerheart-gm-helper:activeCampaignId'))).toBe('"camp-non-caricata"')
})

test.describe('Academy nella PWA', () => {
  test.use({ serviceWorkers: 'allow' })
  test('apre lezioni e presentazione per la prima volta offline', async ({ page, context }) => {
    await page.goto('/#/sessione')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await openAcademy(page, 'voce~tiro-azione')
    await expect(page.getByRole('heading', { name: 'Tiro azione e dadi Dualità', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Guida da leggere', exact: true }).click()
    const opening = page.waitForEvent('popup')
    await page.getByRole('link', { name: 'Apri introduzione rapida' }).click()
    await expect((await opening).getByRole('heading', { name: 'Una storia in comune' })).toBeVisible()
  })
})
