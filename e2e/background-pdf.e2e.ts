import { expect, test } from '@playwright/test'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

test('PDF del background: domande e risposte complete su più pagine, per i PG selezionati', async ({ page }, info) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const base = JSON.parse(localStorage.getItem(key)!)[0]
    const story = Array.from({ length: 65 }, (_, i) => `Ricordo ${i + 1}: attraversammo il ponte della collina insieme alla custode delle mappe.`).join('\n')
    localStorage.setItem(key, JSON.stringify([
      { ...base, id: 'pdf-lume', name: 'Lume di Vetro', level: 5, notes: 'NOTA_PRIVATA_PDF', hooks: 'AGGANCIO_PRIVATO_PDF', multiclass: { classId: 'bard', subclass: 'Trovatore', spellcastTrait: 'presence' }, background: [
        { id: 'manual-lume', classId: 'warrior', question: 'Quale promessa custodisci?', answer: `INIZIO_RACCONTO_DI_LUME\n${story}\nFINE_RACCONTO_DI_LUME` },
        { id: 'manual-canto', classId: 'bard', question: 'Quale canto ricordi?', answer: 'Il canto della collina.' },
        { id: 'manual-casa', classId: 'warrior', kind: 'background', question: 'Quale casa cerchi?', answer: 'La casa vicina al faro.' },
      ] },
      { ...base, id: 'pdf-nube', name: 'Nube della Collina', background: [{ id: 'manual-nube', classId: 'warrior', kind: 'background', question: 'Quale strada vuoi percorrere?', answer: 'La strada dei giardini.' }] },
    ]))
  })
  await page.goto('/#/pg/pdf-lume/storia')
  await page.reload()
  await page.evaluate(() => {
    window.print = () => {
      ;(window as Window & { backgroundPrintHtml?: string }).backgroundPrintHtml = document.querySelector('.pc-print')?.outerHTML ?? ''
    }
  })
  await page.getByRole('button', { name: 'Esporta background in PDF…', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('radio', { name: 'Stampa o PDF', exact: true })).toBeChecked()
  await expect(dialog.getByRole('checkbox', { name: 'Solo domande e risposte di background', exact: true })).toBeChecked()
  await dialog.getByRole('checkbox', { name: 'Nube della Collina', exact: true }).check()
  await dialog.getByRole('button', { name: 'Stampa', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { backgroundPrintHtml?: string }).backgroundPrintHtml)).toContain('FINE_RACCONTO_DI_LUME')
  await page.evaluate(() => {
    const holder = document.createElement('div')
    holder.innerHTML = (window as Window & { backgroundPrintHtml?: string }).backgroundPrintHtml!
    document.body.append(holder.firstElementChild!)
  })
  await page.emulateMedia({ media: 'print' })
  const pdf = await page.pdf({ path: info.outputPath('background.pdf'), format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } })
  {
  const loadingTask = getDocument({ data: new Uint8Array(pdf), useSystemFonts: true })
  const document = await loadingTask.promise
  try {
    const texts: string[] = []
    for (let i = 1; i <= document.numPages; i++) {
      const content = await (await document.getPage(i)).getTextContent()
      texts.push(content.items.map((item) => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' '))
    }
    const text = texts.join('\n')
    expect(document.numPages).toBeGreaterThanOrEqual(3)
    expect(texts[0]).toContain('Quale promessa custodisci?')
    expect(texts[0]).toContain('INIZIO_RACCONTO_DI_LUME')
    for (const value of ['Lume di Vetro', 'Nube della Collina', 'Quale promessa custodisci?', 'INIZIO_RACCONTO_DI_LUME', 'FINE_RACCONTO_DI_LUME', 'Ricordo 65:', 'Quale canto ricordi?', 'Il canto della collina.', 'Quale casa cerchi?', 'La casa vicina al faro.', 'Quale strada vuoi percorrere?', 'La strada dei giardini.']) expect(text).toContain(value)
    for (const value of ['NOTA_PRIVATA_PDF', 'AGGANCIO_PRIVATO_PDF', 'Evasione', 'Punti Ferita']) expect(text).not.toContain(value)
    expect(texts.at(-1)).toContain('Nube della Collina')
  } finally {
    await loadingTask.destroy()
  }
  }
})
