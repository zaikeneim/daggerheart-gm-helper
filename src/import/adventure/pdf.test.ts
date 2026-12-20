import { describe, expect, it } from 'vitest'
import { bodySize, pdfLinesToBlocks, repeatedLines, type PdfLine } from './pdf.ts'
import { structureAdventure, titleFromFileName } from './structure.ts'

// Pagine sintetiche che imitano l'impaginazione di un PDF d'avventura (testo inventato).

let y = 0
const page = (...lines: [number, string, number?][]): PdfLine[] => {
  y = 800
  return lines.map(([size, text, gap]) => {
    y -= gap ?? size * 1.2
    return { size, text, y }
  })
}

const FOOTER: [number, string, number] = [8, 'Lantern Press © 2026', 40]

const PAGES: PdfLine[][] = [
  page(
    [30, 'the old mill'],
    [14, 'ACT ONE', 30],
    [14, 'The Arrival'],
    [10, 'The party reaches the mill at dusk. Read the', 20],
    [10, 'following aloud:'],
    [10, 'The wheel turns though the river is dry. Flour', 24],
    [10, 'drifts like snow over the empty yard.'],
    [10, 'Ask each player what they fear. A PC can make an', 24],
    [10, 'Instinct Roll with a difficulty of 12 to spot the tracks.'],
    FOOTER,
  ),
  page(
    [30, 'the cellar door'],
    [14, 'ACT TWO', 30],
    [14, 'The Cellar'],
    [10, 'Something waits below. The adven-', 20],
    [10, 'turers hear scratching.'],
    [10, 'Mill Rat (Reference)', 30],
    [8, 'Tier 1 Minion'],
    [8, 'Bite - Melee - 2 phy'],
    [8, 'ATK: +0'],
    [8, 'Difficulty: 9'],
    [8, 'Thresholds: none'],
    [8, 'HP: 1'],
    [8, 'Stress: O'],
    [8, 'FEATURES'],
    [8, 'Minion (4) - Passive: defeated by any damage.'],
    FOOTER,
  ),
  page([30, 'the end'], [14, 'EPILOGUE', 30], [10, 'The wheel stops at last.', 20], FOOTER),
]

describe('PDF: righe → blocchi', () => {
  it('corpo del testo e righe ripetute ai margini', () => {
    expect(bodySize(PAGES)).toBe(10)
    const rep = repeatedLines(PAGES)
    expect(rep.has('lantern press © #')).toBe(true)
    expect(rep.has('the old mill')).toBe(false)
  })

  const blocks = pdfLinesToBlocks(PAGES, 'en')

  it('titoli per dimensione, niente piè di pagina', () => {
    expect(blocks.filter((b) => b.kind === 'heading').map((b) => (b.kind === 'heading' ? `${b.level}:${b.text}` : ''))).toEqual([
      '1:the old mill',
      '2:ACT ONE',
      '2:The Arrival',
      '1:the cellar door',
      '2:ACT TWO',
      '2:The Cellar',
      '1:the end',
      '2:EPILOGUE',
    ])
    expect(JSON.stringify(blocks)).not.toContain('Lantern Press')
  })

  it('paragrafi dagli spazi verticali, sillabazione ricomposta, nome attaccato alla scheda', () => {
    const paras = blocks.filter((b) => b.kind === 'para').map((b) => (b.kind === 'para' ? b.text : ''))
    expect(paras).toContain('The party reaches the mill at dusk. Read the\nfollowing aloud:')
    expect(paras).toContain('The wheel turns though the river is dry. Flour\ndrifts like snow over the empty yard.')
    expect(paras).toContain('Something waits below. The adventurers hear scratching.')
    const stat = paras.find((p) => p.startsWith('Mill Rat'))
    expect(stat?.split('\n').slice(0, 3)).toEqual(['Mill Rat (Reference)', 'Tier 1 Minion', 'Bite - Melee - 2 phy'])
  })

  it('bozza completa', () => {
    const { adventure, adversaries } = structureAdventure(blocks, { fileName: 'Old-Mill-2026.pdf', kind: 'pdf', makeId: (p) => `${p}-${Math.random()}` })
    expect(adventure.title).toBe('the old mill')
    expect(adventure.shareable).toBe(false)
    expect(adventure.parts.map((p) => [p.title, p.scenes.map((s) => s.title)])).toEqual([
      ['Act One', ['The Arrival']],
      ['Act Two — the cellar door', ['The Cellar']],
    ])
    const arrival = adventure.parts[0].scenes[0]
    expect(arrival.readAloud).toEqual(['The wheel turns though the river is dry. Flour\ndrifts like snow over the empty yard.'])
    expect(arrival.difficulties).toEqual([{ label: 'Instinct', value: 12 }])
    expect(adventure.epilogues.map((e) => e.text)).toEqual(['The wheel stops at last.'])
    expect(adventure.appendix).toEqual([])
    expect(adversaries[0].template).toMatchObject({ name: 'Mill Rat', type: 'Minion', difficulty: 9, hp: 1, stress: 1, minionThreshold: 4, damage: '2' })
    expect(adversaries[0].confidence).toBe('high')
    expect(adventure.parts[1].scenes[0].adversaryIds).toEqual([adversaries[0].template.id])
  })
})

describe('titolo dal nome del file', () => {
  it('toglie estensione, trattini e date', () => {
    expect(titleFromFileName('Quickstart-Adventure-5-20-2025.pdf')).toBe('Quickstart Adventure')
    expect(titleFromFileName('la_caccia_selvaggia.docx')).toBe('la caccia selvaggia')
  })
})
