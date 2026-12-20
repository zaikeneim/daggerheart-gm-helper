import { describe, expect, it } from 'vitest'
import { parseCharacterDocument } from './characterDocument.ts'
import { detectFile } from './detectFile.ts'

const options = { fileName: 'figure.md', makeId: (prefix: string) => `${prefix}-test` }
const text = `# Figure inventate

# Ada
## Identità e personalità
Una cartografa in cerca del fratello.

## Ada come antagonista
Rango 1 Standard
Difficoltà: 12 | Soglie: 7/14 | PF: 4 | Stress: 3
ATT: +1 | Bastone: Mischia | 1d6+2 fis

# Bruno
## Identità e personalità
Un archivista che teme il mare.

# Fonti
Nota non strutturabile da conservare.
`

describe('documenti di PNG e avversari', () => {
  it('usa il lettore degli avversari e conserva identità narrative e fonte completa', () => {
    const result = parseCharacterDocument(text, options)
    expect(result.adversaries).toHaveLength(1)
    expect(result.adversaries[0]).toMatchObject({ difficulty: 12, hp: 4, stress: 3 })
    expect(result.npcs.map((n) => [n.name, n.description])).toEqual([['Ada', 'Una cartografa in cerca del fratello.'], ['Bruno', 'Un archivista che teme il mare.']])
    expect(result.notes).toContain(text)
    expect(result.frame).toBeNull()
    expect(result.adventures).toEqual([])
    expect(result.pcSheets).toEqual([])
  })

  it('l’import unico sceglie la destinazione dedicata senza creare un’avventura', async () => {
    expect(await detectFile(new File([text], 'figure.md'))).toEqual({ kind: 'characters', sure: true })
    expect(await detectFile(new File(['# PNG\n\n## Ada — Cartografa\nConosce la costa.'], 'png.md'))).toEqual({ kind: 'characters', sure: true })
  })

  it('rileggere il file mantiene le identità del compendio anche con un nuovo generatore', () => {
    const first = parseCharacterDocument(text, { ...options, makeId: (p) => `${p}-prima` })
    const second = parseCharacterDocument(text, { ...options, makeId: (p) => `${p}-dopo` })
    expect(second.adversaries.map((a) => a.id)).toEqual(first.adversaries.map((a) => a.id))
  })

  it('rifiuta documenti con scene e file senza figure riconoscibili', () => {
    expect(() => parseCharacterDocument('# Avventura\n\n## Parte I\n\n### Scena 1 — Il porto\nArrivano.', options)).toThrow(/avventura/i)
    expect(() => parseCharacterDocument('# Note\n\nSolo prosa.', options)).toThrow(/PNG|avversari/)
  })
})
