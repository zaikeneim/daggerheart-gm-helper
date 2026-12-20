import { describe, expect, it } from 'vitest'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { structureAdventure } from '../../import/adventure/structure.ts'
import { entryNameFrom, gmParagraphToEntry, moveEntry } from './adventureMoves.ts'

// avventura inventata: una scena con due note del GM, una voce in appendice che è in realtà un PNG
const MD = ['# La fiera dei lampioni', '## Parte 1 — La città', '### Scena 1: Il mercato', 'Bancarelle e lanterne.', 'Mirella la venditrice: sa chi ha rubato la lanterna. Mente se minacciata.', '## Appendice', '### Tobia il guardiano', 'Custodisce la torre.'].join('\n\n')
const base = () => structureAdventure(markdownToBlocks(MD), { fileName: 'fiera.md', kind: 'markdown', now: 0 }).adventure

describe('spostare blocchi dell’avventura', () => {
  it('una voce passa da un elenco all’altro con lo stesso id', () => {
    const a = base()
    const entry = a.appendix.find((e) => e.name.includes('Tobia')) ?? a.appendix[0]
    expect(entry).toBeTruthy()
    const moved = moveEntry(a, 'appendix', 'cast', entry.id)
    expect(moved.appendix.some((e) => e.id === entry.id)).toBe(false)
    expect(moved.cast.at(-1)).toEqual(entry)
    expect(moveEntry(a, 'appendix', 'appendix', entry.id)).toBe(a)
    expect(moveEntry(a, 'cast', 'appendix', 'inesistente')).toBe(a)
    // le fazioni possono mancare del tutto
    expect(moveEntry(a, 'appendix', 'factions', entry.id).factions).toEqual([entry])
  })

  it('un paragrafo delle note del GM diventa una voce e lascia la scena', () => {
    const a = base()
    const scene = a.parts[0].scenes[0]
    const gm = scene.gmText.split(/\n\s*\n/)
    const i = gm.findIndex((p) => p.startsWith('Mirella'))
    expect(i).toBeGreaterThanOrEqual(0)
    const moved = gmParagraphToEntry(a, scene.id, i, 'cast', 'png-nuovo')
    expect(moved.cast.at(-1)).toEqual({ id: 'png-nuovo', name: 'Mirella la venditrice', tag: '', text: gm[i] })
    expect(moved.parts[0].scenes[0].gmText).not.toContain('Mirella')
    expect(gmParagraphToEntry(a, scene.id, 99, 'cast', 'x')).toBe(a)
  })

  it('nome proposto: prima frase, accorciata se lunga', () => {
    expect(entryNameFrom('Il faro. Una torre bianca.')).toBe('Il faro')
    expect(entryNameFrom('Una '.repeat(30)).length).toBeLessThanOrEqual(58)
  })
})
