import { expect, test, type Page } from '@playwright/test'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(async () => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'Lume', classId: 'bard', subclass: '', hooks: 'AGGANCIO_GM', notes: 'NOTA_GM', background: [] }
    localStorage.setItem(`${k}pcs`, JSON.stringify([p, { ...base, id: 'q', name: 'Nube' }]))
    const request = indexedDB.open('daggerheart-gm-helper-files', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('blobs')
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    const tx = db.transaction('blobs', 'readwrite')
    tx.objectStore('blobs').put(new Blob([JSON.stringify({ title: 'Guida inventata', lang: 'it', pages: [
      { page: 1, label: '1', section: 'Classi › Bardo', text: 'DOMANDE SUL BACKGROUND\n• Quale porto cerchi?\nLEGAMI\n• Quale promessa ci siamo fatti?' },
      { page: 2, label: '2', section: 'Classi › Druido', text: 'DOMANDE SUL BACKGROUND\n• Quale bosco proteggi?\nLEGAMI\n• Perché viaggiamo insieme?' },
    ] })], { type: 'application/json' }), 'book:index')
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error) }); db.close()
  })
  await page.goto('/#/pg/p/storia'); await page.reload()
}

test('Legami: guida importata, destinatario e voce, modifica e conservazione dopo rinomina/eliminazione', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await seed(page)
  await expect(page.getByRole('textbox', { name: 'Domanda 1 · Legami · Bardo', exact: true })).toHaveValue('Quale promessa ci siamo fatti?')
  const recipient = page.getByRole('combobox', { name: 'Destinatario 1 · Legami · Bardo', exact: true })
  await expect(recipient.getByRole('option', { name: 'Lume', exact: true })).toHaveCount(0)
  await recipient.selectOption('q')
  await page.getByRole('textbox', { name: 'Risposta 1 · Legami · Bardo', exact: true }).fill('Ritrovare il faro insieme.')
  await page.getByRole('combobox', { name: 'Voce 1 · Legami · Bardo', exact: true }).selectOption('character')
  await expect(page.getByText('Lume dice a Nube:', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Risposta 1 · Legami · Bardo', exact: true })).toHaveValue('Ritrovare il faro insieme.')
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs.find((p: { id: string }) => p.id === 'q').name = 'Nube rinominata'; localStorage.setItem(key, JSON.stringify(pcs))
  }); await page.reload()
  await expect(page.getByText('Lume dice a Nube rinominata:', { exact: true })).toBeVisible()
  await page.evaluate(() => { const key = 'daggerheart-gm-helper:pcs'; localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key)!).filter((p: { id: string }) => p.id !== 'q'))) }); await page.reload()
  await expect(page.getByText('Lume dice a Nube (PG non più presente):', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Rimuovi domanda 1 · Legami · Bardo', exact: true }).click(); await page.reload()
  await expect(page.getByRole('textbox', { name: 'Domanda 1 · Legami · Bardo', exact: true })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Domanda 1 · Bardo', exact: true })).toHaveValue('Quale porto cerchi?')
  expect(errors).toEqual([])
})

test('PDF dei Legami: multiclasse, destinatario non selezionato, voce e risposta nel PDF reale', async ({ page }, info) => {
  await seed(page)
  await page.getByRole('combobox', { name: 'Destinatario 1 · Legami · Bardo', exact: true }).selectOption('q')
  await page.getByRole('textbox', { name: 'Risposta 1 · Legami · Bardo', exact: true }).fill('RISPOSTA_LEGAME_DA_STAMPARE')
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].multiclass = { classId: 'druid', subclass: '', spellcastTrait: 'instinct' }
    pcs[0].background.push({ id: 'manual-legacy', kind: 'bond', classId: 'druid', question: 'Quale ponte ricordi?', answer: 'PONTE_DEL_LEGAME', targetId: 'gone', targetName: 'Compagno lontano', voice: 'character' })
    pcs[1].name = 'Nube rinominata'; localStorage.setItem(key, JSON.stringify(pcs))
  }); await page.reload()
  await page.evaluate(() => { window.print = () => { (window as Window & { bondsPrintHtml?: string }).bondsPrintHtml = document.querySelector('.pc-print')!.outerHTML } })
  await page.getByRole('button', { name: 'Esporta background in PDF…', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stampa', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { bondsPrintHtml?: string }).bondsPrintHtml)).toContain('RISPOSTA_LEGAME_DA_STAMPARE')
  await page.evaluate(() => { const holder = document.createElement('div'); holder.innerHTML = (window as Window & { bondsPrintHtml?: string }).bondsPrintHtml!; document.body.append(holder.firstElementChild!) })
  await page.emulateMedia({ media: 'print' })
  const pdf = await page.pdf({ path: info.outputPath('legami.pdf'), format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } })
  const loading = getDocument({ data: new Uint8Array(pdf), useSystemFonts: true })
  const pdfDocument = await loading.promise
  try {
    const pages: string[] = []
    for (let i = 1; i <= pdfDocument.numPages; i++) { const content = await (await pdfDocument.getPage(i)).getTextContent(); pages.push(content.items.map((item) => 'str' in item ? item.str : '').join(' ')) }
    const text = pages.join(' ').replace(/\s+/g, ' ')
    for (const value of ['Legami', 'giocatore di Nube rinominata', 'RISPOSTA_LEGAME_DA_STAMPARE', 'Lume dice a Compagno lontano', 'PONTE_DEL_LEGAME']) expect(text).toContain(value)
    expect(text).not.toContain('NOTA_GM'); expect(text).not.toContain('AGGANCIO_GM')
  } finally { await loading.destroy() }
})
