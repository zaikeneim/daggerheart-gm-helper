import { describe, expect, it } from 'vitest'
import { looksLikeDiary, readDiaryFile, splitDiary } from './diaryImport.ts'

/** Testi di diario inventati. */
describe('diario delle sessioni da documento', () => {
  it('divide il documento ai titoli «Sessione N», in Markdown, grassetto o testo semplice', () => {
    const text = [
      'Appunti generali della campagna inventata.',
      '',
      '# Sessione 1 — Arrivo al porto',
      'I PG sbarcano.',
      '**Session 2: Rovine**',
      'Esplorano.',
      'Seduta n. 3',
      'Ritorno.',
      '## Sessione 4',
    ].join('\n')
    expect(splitDiary(text, 'campagna.docx')).toEqual([
      { title: 'campagna', text: 'Appunti generali della campagna inventata.' },
      { session: 1, title: 'Arrivo al porto', text: 'I PG sbarcano.' },
      { session: 2, title: 'Rovine', text: 'Esplorano.' },
      { session: 3, title: 'Sessione 3', text: 'Ritorno.' },
      { session: 4, title: 'Sessione 4', text: '' },
    ])
    expect(looksLikeDiary(text)).toBe(true)
  })
  it('senza titoli di sessione il documento è una sola voce', () => {
    expect(splitDiary('# La notte del faro\n\nTesto inventato.\nSeconda riga.', 'note.md')).toEqual([{ title: 'La notte del faro', text: 'Testo inventato.\nSeconda riga.' }])
    expect(splitDiary('Solo testo inventato.', 'appunti di gioco.txt')).toEqual([{ title: 'appunti di gioco', text: 'Solo testo inventato.' }])
    expect(looksLikeDiary('Sessione 1 soltanto')).toBe(false)
    // sessioni dentro capitoli di livello più alto: una guida di campagna, non un diario
    expect(looksLikeDiary('## Arco I\n### Sessione 1\nTesto.\n### Sessione 2\nTesto.\n## Arco II\nTesto.')).toBe(false)
    expect(looksLikeDiary('# Diario\n## Sessione 1\nTesto.\n### Bottino\nOro.\n## Sessione 2\nTesto.')).toBe(true)
    // «sessione» in mezzo a una frase non è un titolo
    expect(splitDiary('Nella sessione 2 abbiamo riso.', 'x.txt')).toHaveLength(1)
  })
  it('legge testo e Markdown; rifiuta .doc, formati non testuali e documenti vuoti', async () => {
    expect(await readDiaryFile(new File(['Testo inventato\r\nseconda riga'], 'diario.txt'))).toBe('Testo inventato\nseconda riga')
    await expect(readDiaryFile(new File(['x'], 'vecchio.doc'))).rejects.toThrow('.docx')
    await expect(readDiaryFile(new File(['{}'], 'sessione.json'))).rejects.toThrow('Word')
    await expect(readDiaryFile(new File(['   '], 'vuoto.md'))).rejects.toThrow('testo')
  })
})

/** Zip senza compressione con le sole parti di Word che servono al lettore. */
function storedZip(files: Record<string, string>): Uint8Array {
  const enc = new TextEncoder(), chunks: Uint8Array[] = [], central: Uint8Array[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = enc.encode(content), nameBytes = enc.encode(name)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true); local.setUint16(26, nameBytes.length, true)
    chunks.push(new Uint8Array(local.buffer), nameBytes, data)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nameBytes.length, true); c.setUint32(42, offset, true)
    central.push(new Uint8Array(c.buffer), nameBytes)
    offset += 30 + nameBytes.length + data.length
  }
  const size = central.reduce((n, c) => n + c.length, 0), end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, Object.keys(files).length, true); end.setUint16(10, Object.keys(files).length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true)
  const all = [...chunks, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of all) { out.set(c, at); at += c.length }
  return out
}

it('legge un documento Word e lo divide per sessione', async () => {
  const p = (style: string, text: string) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
  const styles = '<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="w"><w:style w:type="paragraph" w:styleId="Titolo1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Corpo"><w:name w:val="Body Text"/></w:style></w:styles>'
  const document = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="w"><w:body>${p('Titolo1', 'Sessione 1 — Arrivo inventato')}${p('Corpo', 'I PG arrivano.')}${p('Titolo1', 'Sessione 2')}${p('Corpo', 'I PG ripartono.')}</w:body></w:document>`
  const zip = storedZip({ 'word/document.xml': document, 'word/styles.xml': styles })
  const text = await readDiaryFile(new File([zip as BlobPart], 'diario.docx'))
  expect(splitDiary(text, 'diario.docx')).toEqual([
    { session: 1, title: 'Arrivo inventato', text: 'I PG arrivano.' },
    { session: 2, title: 'Sessione 2', text: 'I PG ripartono.' },
  ])
})
