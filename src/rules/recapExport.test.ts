import { describe, expect, it } from 'vitest'
import {
  escapeMarkdownHeader,
  formatEntryTitle,
  journalMarkdown,
  recapToMarkdown,
  recapToText,
  type PublicHistoryEntry,
} from './recapExport.ts'

describe('recapExport: esportazione e formattazione recap', () => {
  it('formatta correttamente recap in testo semplice e Markdown', () => {
    const entry: PublicHistoryEntry = {
      session: 12,
      title: 'La torre sommersa',
      playerRecap: 'I personaggi sono arrivati alla torre e hanno recuperato la chiave d’osso.',
    }

    const text = recapToText(entry)
    expect(text).toBe(
      '📜 Sessione 12 — La torre sommersa\n\nI personaggi sono arrivati alla torre e hanno recuperato la chiave d’osso.',
    )

    const md = recapToMarkdown(entry)
    expect(md).toBe(
      '## Sessione 12 — La torre sommersa\n\nI personaggi sono arrivati alla torre e hanno recuperato la chiave d’osso.',
    )
  })

  it('evita duplicazioni se il titolo include già "Sessione N"', () => {
    const entry: PublicHistoryEntry = {
      session: 3,
      title: 'Sessione 3',
      playerRecap: 'Esplorazione della brughiera.',
    }
    expect(formatEntryTitle(3, 'Sessione 3')).toBe('Sessione 3')
    expect(recapToText(entry)).toBe('📜 Sessione 3\n\nEsplorazione della brughiera.')
  })

  it('effettua l’escape di intestazioni e caratteri speciali Markdown', () => {
    expect(escapeMarkdownHeader('### Titolo con # cancelletti')).toBe('Titolo con # cancelletti')
    expect(escapeMarkdownHeader('*Attenzione* [trappola]')).toBe('\\*Attenzione\\* \\[trappola\\]')

    const entry: PublicHistoryEntry = {
      session: 1,
      title: '# Pericolo *Mortale*',
      playerRecap: 'Fuga dal dungeon.',
    }
    const md = recapToMarkdown(entry)
    expect(md).toBe('## Sessione 1 — Pericolo \\*Mortale\\*\n\nFuga dal dungeon.')
  })

  it('journalMarkdown ordina, filtra per sessione e salta recap vuoti', () => {
    const entries: PublicHistoryEntry[] = [
      { session: 1, title: 'Sessione 1', playerRecap: 'Inizio avventura.' },
      { session: 2, title: 'Pausa', playerRecap: '   ' }, // Vuoto, deve essere saltato
      { session: 3, title: 'Il ponte', playerRecap: 'Scontro con i banditi.' },
      { session: 4, title: 'La città', playerRecap: 'Arrivo a Verdelago.' },
      { session: 5, title: 'Infiltrazione', playerRecap: 'Nel palazzo ducale.' },
    ]

    // Ordine crescente (default)
    const asc = journalMarkdown('Campagna Eroi', entries, { order: 'asc' })
    expect(asc).toContain('# Diario della campagna: Campagna Eroi')
    expect(asc).toContain('## Sessione 1')
    expect(asc).toContain('## Sessione 3 — Il ponte')
    expect(asc).toContain('## Sessione 4 — La città')
    expect(asc).toContain('## Sessione 5 — Infiltrazione')
    expect(asc).not.toContain('Pausa')

    const idx1 = asc.indexOf('Sessione 1')
    const idx3 = asc.indexOf('Sessione 3')
    const idx5 = asc.indexOf('Sessione 5')
    expect(idx1).toBeLessThan(idx3)
    expect(idx3).toBeLessThan(idx5)

    // Ordine decrescente
    const desc = journalMarkdown('Campagna Eroi', entries, { order: 'desc' })
    const descIdx1 = desc.indexOf('Sessione 1')
    const descIdx5 = desc.indexOf('Sessione 5')
    expect(descIdx5).toBeLessThan(descIdx1)

    // Filtro per intervallo [session 3, session 4]
    const range = journalMarkdown('Campagna Eroi', entries, { from: 3, to: 4, order: 'asc' })
    expect(range).not.toContain('## Sessione 1')
    expect(range).toContain('## Sessione 3 — Il ponte')
    expect(range).toContain('## Sessione 4 — La città')
    expect(range).not.toContain('## Sessione 5 — Infiltrazione')
  })

  it('garanzia di privacy: gmNotes e altri campi privati non compaiono MAI nell’output', () => {
    const entryWithSecret = {
      session: 7,
      title: 'Il tradimento',
      playerRecap: 'I PG hanno scoperto una cassa nascosta.',
      gmNotes: 'SEGRETO GM: La cassa contiene veleno letale e una falsa lettera del duca.',
      transcript: { source: 'tessitura', blobKey: 'transcript:123' },
    }

    // Anche se un oggetto intero viene passato (cast)
    const text = recapToText(entryWithSecret as unknown as PublicHistoryEntry)
    expect(text).not.toContain('SEGRETO GM')
    expect(text).not.toContain('veleno')
    expect(text).not.toContain('transcript')

    const md = recapToMarkdown(entryWithSecret as unknown as PublicHistoryEntry)
    expect(md).not.toContain('SEGRETO GM')
    expect(md).not.toContain('veleno')

    const journal = journalMarkdown('Mia Campagna', [entryWithSecret as unknown as PublicHistoryEntry], { order: 'asc' })
    expect(journal).not.toContain('SEGRETO GM')
    expect(journal).not.toContain('veleno')
  })
})
