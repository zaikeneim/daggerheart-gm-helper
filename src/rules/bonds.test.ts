import { describe, expect, it } from 'vitest'
import { indexPage, type BookIndex } from '../import/book.ts'
import { newPc } from '../store/core.ts'
import type { BackgroundAnswer } from '../types.ts'
import { backgroundForClass, backgroundForExport, classBackgroundQuestions, safeBackground } from './background.ts'
import { pcToMarkdown } from './pcMarkdown.ts'
import { buildSheetFile, readSheetFile, withFreshIds } from './pcSheet.ts'
import { CLASS_IDS, CLASSES } from './constants.ts'

const book = (raw: string[], lang: 'it' | 'en' = 'it'): BookIndex => ({ title: 'Guida inventata', lang, pages: raw.map((text, i) => indexPage(i + 1, text, [])) })
const italian = book(['BARDO\nDOMANDE SUL BACKGROUND\n• Quale faro cerchi?\nLEGAMI\nPonete una domanda a un altro giocatore.\n• Quale promessa ci siamo fatti?\n• Cosa mi hai insegnato?\n29 Capitolo 1: Classe', 'DRUIDO\nDOMANDE SUL BACKGROUND\n• Quale albero proteggi?\nLEGAMI\n• Perché viaggiamo insieme?'])
const bond: BackgroundAnswer = { id: 'manual-bond', kind: 'bond', classId: 'bard', question: 'Quale promessa ci siamo fatti?', answer: 'Ritrovare il faro insieme.', targetId: 'q', targetName: 'Nube', voice: 'players' }

describe('Legami delle guide', () => {
  it('importa la sezione Legami, separata dalle domande personali e dalla classe successiva', () => {
    const entries = classBackgroundQuestions('bard', italian, 'bond')
    expect(entries.map((e) => e.question)).toEqual(['Quale promessa ci siamo fatti?', 'Cosa mi hai insegnato?'])
    expect(entries.every((e) => e.kind === 'bond' && e.source === 'import' && e.id.startsWith('bond-bard-'))).toBe(true)
    expect(classBackgroundQuestions('bard', italian).map((e) => e.question)).toEqual(['Quale faro cerchi?'])
    expect(classBackgroundQuestions('druid', italian, 'bond').map((e) => e.question)).toEqual(['Perché viaggiamo insieme?'])
  })
  it.each(CLASS_IDS)('riconosce Connections dalla guida inglese di %s', (id) => {
    const english = book(['BACKGROUND QUESTIONS\n• Which invented tower do you seek?\nCONNECTIONS\n• What promise did we make?'], 'en')
    english.pages[0].section = `Classes › ${CLASSES[id].nameEn}`
    expect(classBackgroundQuestions(id, english, 'bond').map((e) => e.question)).toEqual(['What promise did we make?'])
  })
  it('gestisce domande a cavallo di pagina e intestazioni con maiuscole miste', () => {
    const split = book(['BARDO\nConnections\n• Which invented', 'bridge did we cross?\n• Who helped us?\nSUBCLASSES\n• This must not appear?'], 'en')
    expect(classBackgroundQuestions('bard', split, 'bond').map((e) => e.question)).toEqual(['Which invented bridge did we cross?', 'Who helped us?'])
  })
  it('conserva rimozioni, modifiche e risposte dei Legami senza confonderle con il background', () => {
    const [first, second] = classBackgroundQuestions('bard', italian, 'bond')
    const pc = { background: [{ ...first, answer: 'Risposta', targetId: 'q', targetName: 'Nube' }, { ...second, omitted: true }, bond] }
    expect(backgroundForClass(pc, 'bard', italian, 'bond')).toEqual([pc.background[0], bond])
    expect(backgroundForClass(pc, 'bard', italian).every((e) => e.kind !== 'bond')).toBe(true)
    expect(backgroundForClass(pc, 'druid', italian, 'bond')).toHaveLength(1)
    expect(backgroundForExport(pc, null).map((e) => e.id)).toEqual([first.id, bond.id])
  })
})

describe('risposte e destinatari dei Legami', () => {
  it('valida i metadati senza perdere risposte valide o convertire i Legami in domande di classe', () => {
    expect(safeBackground([bond, { ...bond, id: 'invalid-metadata', targetId: 9, targetName: {}, voice: 'invalid' }])).toEqual([
      bond, { id: 'invalid-metadata', kind: 'bond', classId: 'bard', question: bond.question, answer: bond.answer },
    ])
  })
  it('conserva legami, destinatario, voce e agganci in JSON completo, condivisibile e copie', () => {
    const imported = { ...bond, source: 'import' as const }, pc = { ...newPc(), classId: 'bard' as const, hooks: 'Aggancio libero da conservare', background: [imported] }
    for (const mode of ['complete', 'shareable'] as const) {
      const read = readSheetFile(JSON.parse(JSON.stringify(buildSheetFile([pc], { mode, clean: false, includeNotes: true })))).pcs[0]
      expect(read.background?.[0]).toMatchObject({ ...imported, question: mode === 'shareable' ? '' : imported.question })
      expect(read.hooks).toBe(pc.hooks)
    }
    expect(withFreshIds(pc).background).toEqual(pc.background)
  })
  it('Markdown identifica voce e destinatario, usa il nome corrente e conserva il nome se il PG viene eliminato', () => {
    const pc = { ...newPc(), name: 'Lume', background: [bond] }, options = { shareable: false, includeNotes: true }
    const renamed = pcToMarkdown(pc, { ...options, pcs: [{ id: 'q', name: 'Nube rinominata' }] })
    expect(renamed).toContain('Legami')
    expect(renamed).toContain('giocatore di Nube rinominata')
    expect(renamed).toContain(bond.answer)
    expect(pcToMarkdown(pc, options)).toContain('Nube')
    expect(pcToMarkdown(pc, { ...options, includeNotes: false })).not.toContain(bond.answer)
  })
})
