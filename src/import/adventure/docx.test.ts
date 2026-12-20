import { describe, expect, it } from 'vitest'
import { docxToBlocks, parseStyles, wordXmlToBlocks } from './docx.ts'
import { nameMentioned } from './structure.ts'
import { readZipText } from './zip.ts'

// Documento Word sintetico: stili e struttura come quelli reali, testo inventato.

const STYLES = `<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="w">
  <w:style w:type="paragraph" w:styleId="Titolo1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Titolo2"><w:name w:val="heading 2"/><w:basedOn w:val="Titolo1"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="BlockText"><w:name w:val="Block Text"/></w:style>
  <w:style w:type="paragraph" w:styleId="MioLeggere"><w:name w:val="Da leggere ai giocatori"/></w:style>
  <w:style w:type="paragraph" w:styleId="BodyText"><w:name w:val="Body Text"/></w:style>
  <w:style w:type="character" w:styleId="Forte"><w:name w:val="Strong"/><w:rPr><w:b/></w:rPr></w:style>
</w:styles>`

const p = (style: string, ...runs: string[]) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${runs.join('')}</w:p>`
const r = (text: string, bold = false) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`

const DOCUMENT = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="w"><w:body>
${p('Titolo1', r('IL PONTE DI VETRO'))}
${p('Titolo2', r('Scena 1. L’arrivo'))}
${p('BlockText', r('Il vento fischia &amp; il vetro canta.'))}
${p('MioLeggere', r('Seconda lettura.'))}
${p('BodyText', r('Locanda della Brina.', true), r(' Un fuoco sempre acceso.'))}
${p('BodyText', '<w:r><w:rPr><w:rStyle w:val="Forte"/></w:rPr><w:t>Mira — oste.</w:t></w:r>', r(' Sa tutto.'))}
${p('BodyText', r('Tutto in grassetto.', true))}
${p('BodyText', r('Riga uno'), '<w:r><w:br/></w:r>', r('riga due'))}
${p('BodyText', '<w:r><w:rPr><w:b w:val="0"/></w:rPr><w:t>Non grassetto.</w:t></w:r>', r(' Resto.'))}
<w:p><w:pPr><w:pStyle w:val="BodyText"/></w:pPr></w:p>
<w:tbl><w:tr><w:tc>${p('BodyText', r('Elemento'))}</w:tc><w:tc>${p('BodyText', r('Stato'))}</w:tc></w:tr>
<w:tr><w:tc>${p('BodyText', r('Sigillo'))}</w:tc><w:tc>${p('BodyText', r('Incrinato'))}</w:tc></w:tr></w:tbl>
<w:p><w:pPr><w:outlineLvl w:val="2"/></w:pPr>${r('Titolo diretto')}</w:p>
<w:sectPr/>
</w:body></w:document>`

describe('Word: XML → blocchi', () => {
  const blocks = wordXmlToBlocks(DOCUMENT, STYLES)

  it('titoli da stile localizzato, catena "basato su" e livello di struttura', () => {
    expect(blocks.filter((b) => b.kind === 'heading')).toEqual([
      { kind: 'heading', level: 1, text: 'IL PONTE DI VETRO' },
      { kind: 'heading', level: 2, text: 'Scena 1. L’arrivo' },
      { kind: 'heading', level: 3, text: 'Titolo diretto' },
    ])
  })

  it('testo da leggere, entità, attacchi in grassetto, a capo', () => {
    const paras = blocks.filter((b) => b.kind === 'para')
    expect(paras).toEqual([
      { kind: 'para', text: 'Il vento fischia & il vetro canta.', style: 'readAloud' },
      { kind: 'para', text: 'Seconda lettura.', style: 'readAloud' },
      { kind: 'para', text: 'Locanda della Brina. Un fuoco sempre acceso.', style: 'body', leadIn: 'Locanda della Brina.' },
      { kind: 'para', text: 'Mira — oste. Sa tutto.', style: 'body', leadIn: 'Mira — oste.' },
      { kind: 'para', text: 'Tutto in grassetto.', style: 'body' },
      { kind: 'para', text: 'Riga uno\nriga due', style: 'body' },
      { kind: 'para', text: 'Non grassetto. Resto.', style: 'body' },
    ])
  })

  it('tabelle', () => {
    expect(blocks.find((b) => b.kind === 'table')).toEqual({
      kind: 'table',
      rows: [
        ['Elemento', 'Stato'],
        ['Sigillo', 'Incrinato'],
      ],
    })
  })

  it('stili', () => {
    const styles = parseStyles(STYLES)
    expect(styles.get('Titolo2')).toMatchObject({ name: 'heading 2', basedOn: 'Titolo1', outline: 1 })
    expect(styles.get('Forte')?.bold).toBe(true)
  })
})

/** ZIP minimo per i test: voce "stored" o "deflate" (CRC non verificato dal lettore) */
async function makeZip(files: Record<string, string>, deflate: boolean): Promise<Uint8Array> {
  const enc = new TextEncoder()
  const chunks: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const raw = enc.encode(content)
    const data = deflate
      ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
      : raw
    const nameBytes = enc.encode(name)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(8, deflate ? 8 : 0, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, raw.length, true)
    local.setUint16(26, nameBytes.length, true)
    chunks.push(new Uint8Array(local.buffer), nameBytes, data)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(10, deflate ? 8 : 0, true)
    c.setUint32(20, data.length, true)
    c.setUint32(24, raw.length, true)
    c.setUint16(28, nameBytes.length, true)
    c.setUint32(42, offset, true)
    central.push(new Uint8Array(c.buffer), nameBytes)
    offset += 30 + nameBytes.length + data.length
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, Object.keys(files).length, true)
  end.setUint16(10, Object.keys(files).length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  const all = [...chunks, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0))
  let p2 = 0
  for (const c of all) {
    out.set(c, p2)
    p2 += c.length
  }
  return out
}

describe('Word: archivio .docx', () => {
  it.each([false, true])('legge documento e stili (deflate: %s)', async (deflate) => {
    const zip = await makeZip({ 'word/document.xml': DOCUMENT, 'word/styles.xml': STYLES }, deflate)
    expect(await readZipText(zip, 'word/styles.xml')).toBe(STYLES)
    const blocks = await docxToBlocks(zip)
    expect(blocks[0]).toEqual({ kind: 'heading', level: 1, text: 'IL PONTE DI VETRO' })
  })

  it('rifiuta file che non sono documenti Word', async () => {
    await expect(docxToBlocks(new TextEncoder().encode('non uno zip'))).rejects.toThrow(/archivio valido/)
    const zip = await makeZip({ 'altro.txt': 'x' }, false)
    await expect(docxToBlocks(zip)).rejects.toThrow(/documento Word/)
  })

  it('rifiuta gli archivi costruiti per saturare la memoria', async () => {
    const big = await makeZip({ 'word/document.xml': 'x'.repeat(300_000) }, true)
    await expect(readZipText(big, 'word/document.xml', 100_000)).rejects.toThrow(/decompresso supera/)
    expect(await readZipText(big, 'word/document.xml')).toHaveLength(300_000)
    const crowded = await makeZip(Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`f${i}.txt`, 'x'])), false)
    await expect(readZipText(crowded, 'f1.txt')).rejects.toThrow(/troppi file/)
  })
})

describe('nomi citati nel testo', () => {
  it('tollera plurali e varianti', () => {
    expect(nameMentioned('due ombre della caccia sbarrano la strada', 'Ombra della Caccia')).toBe(true)
    expect(nameMentioned('arriva aconito', 'Satiro del Crepuscolo / Aconito')).toBe(true)
    expect(nameMentioned('ombrello della caccia', 'Ombra della Caccia')).toBe(false)
  })
})
