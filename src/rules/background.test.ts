import { afterEach, describe, expect, it } from 'vitest'
import { indexPage, type BookIndex } from '../import/book.ts'
import { newPc } from '../store/core.ts'
import type { BackgroundAnswer } from '../types.ts'
import { backgroundForClass, backgroundForExport, classBackgroundQuestions, safeBackground, suggestBackgroundQuestions } from './background.ts'
import { newCustomClass, sanitizeCustomClass, setCustomClasses } from './classes.ts'
import { CLASS_IDS, CLASSES } from './constants.ts'
import { pcToMarkdown } from './pcMarkdown.ts'
import { buildSheetFile, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'

// Domande inventate: nessun testo ufficiale nei test.
const book = (pages: string[], lang: 'it' | 'en' = 'it'): BookIndex => ({ lang, title: 'Manuale di prova', pages: pages.map((raw, i) => indexPage(i + 1, raw, [])) })
const manual = book([
  'PRIVILEGIO DELLA SPERANZA DEL BARDO\nTesto inventato.\nDOMANDE SUL BACKGROUND\nRispondi alle domande seguenti:\n• Quale isola hai visitato? Chi ti ha accompa-\ngnato?\n• Quale canzone hai dimenticato?\nLEGAMI\n• Chi conosci nel gruppo?',
  'PRIVILEGIO DELLA SPERANZA DELLA STREGA\nDOMANDE DI BACKGROUND\n• Quale pozione hai inventato?\nLEGAMI\n• Con chi viaggi?',
])
const saved: BackgroundAnswer = { id: 'manual-primo', classId: 'bard', question: 'Quale promessa hai fatto?', answer: 'Ritrovare il faro di vetro.' }

afterEach(() => setCustomClasses([]))

describe('domande di background', () => {
  it('estrae le domande della classe, mantiene le sotto-domande e si ferma prima dei legami', () => {
    const questions = classBackgroundQuestions('bard', manual)
    expect(questions.map((q) => q.question)).toEqual(['Quale isola hai visitato? Chi ti ha accompagnato?', 'Quale canzone hai dimenticato?'])
    expect(questions.every((q) => q.source === 'import' && q.classId === 'bard')).toBe(true)
    expect(classBackgroundQuestions('witch', manual).map((q) => q.question)).toEqual(['Quale pozione hai inventato?'])
    expect(classBackgroundQuestions('sorcerer', manual)).toEqual([])
  })

  it.each(CLASS_IDS)('riconosce %s dal percorso dei segnalibri, anche in inglese', (classId) => {
    const english = book(['BACKGROUND QUESTIONS\n• Where is your invented tower?\nCONNECTIONS\n• Who travels with you?'], 'en')
    english.pages[0].section = `Supplement › Classes › ${CLASSES[classId].nameEn} › Background`
    expect(classBackgroundQuestions(classId, english).map((q) => q.question)).toEqual(['Where is your invented tower?'])
  })

  it('legge domande a cavallo di pagina senza prendere quelle della classe successiva', () => {
    const pages = book(['DRUIDO\nDOMANDE SUL BACKGROUND\n• Quale albero hai', 'piantato?\n• Quale bosco custodisci?\nLEGAMI\nChi conosci?', 'GUARDIANO\nDOMANDE SUL BACKGROUND\n• Quale ponte difendi?'])
    expect(classBackgroundQuestions('druid', pages).map((q) => q.question)).toEqual(['Quale albero hai piantato?', 'Quale bosco custodisci?'])
    expect(classBackgroundQuestions('guardian', pages)).toHaveLength(1)
  })

  it('legge gli elenchi senza punti e ignora le istruzioni introduttive', () => {
    const pages = book(['RANGER\nDOMANDE SUL BACKGROUND\nRispondi alle domande seguenti:\nQuale sentiero conosci?\nQuale animale ti segue?\nLEGAMI\nCon chi viaggi?'])
    expect(classBackgroundQuestions('ranger', pages).map((q) => q.question)).toEqual(['Quale sentiero conosci?', 'Quale animale ti segue?'])
  })

  it('senza manuale non inventa domande e conserva quelle già compilate', () => {
    expect(classBackgroundQuestions('bard', null)).toEqual([])
    expect(backgroundForClass({ background: [saved] }, 'bard', null)).toEqual([saved])
    expect(backgroundForClass({ background: [saved] }, 'druid', null)).toEqual([])
  })

  it('usa il segnalibro della classe anche quando il testo inizia citando un’altra classe', () => {
    const pages = book(['Bardo e Strega possono viaggiare insieme.\nDOMANDE SUL BACKGROUND\nRispondi a questa domanda:\nQuale pozione custodisci?\nLEGAMI'])
    pages.pages[0].section = 'Hope & Fear › Strega'
    expect(classBackgroundQuestions('witch', pages).map((q) => q.question)).toEqual(['Quale pozione custodisci?'])
    expect(classBackgroundQuestions('bard', pages)).toEqual([])
  })

  it('mantiene gli identificativi e le risposte quando cambia solo l’impaginazione del manuale', () => {
    const first = classBackgroundQuestions('bard', manual)[0]
    const changed = book(['BARDO\nDOMANDE SUL BACKGROUND\n• Quale isola hai visitato? Chi ti ha accompagnato?\nLEGAMI'])
    const entry = { ...first, answer: 'Viaggiavo con Nube.' }
    expect(backgroundForClass({ background: [entry] }, 'bard', changed)).toEqual([entry])
    expect(backgroundForClass({ background: [{ ...entry, question: '' }] }, 'bard', changed)).toEqual([entry])
  })

  it('le domande della casa viaggiano nella definizione della classe', () => {
    const custom = { ...newCustomClass(), backgroundQuestions: [' Quale stella segui? ', '', 7] }
    const clean = sanitizeCustomClass(custom)!
    expect(clean.backgroundQuestions).toEqual(['Quale stella segui?'])
    setCustomClasses([clean])
    expect(classBackgroundQuestions(clean.id, null).map((q) => q.question)).toEqual(['Quale stella segui?'])
    const pc = { ...newPc(), classId: clean.id }
    expect(readSheetFile(JSON.parse(JSON.stringify(buildSheetFile([pc], { mode: 'complete', clean: false, includeNotes: true })))).classes[0].backgroundQuestions).toEqual(clean.backgroundQuestions)
  })

  it('scarta dati malformati e duplicati senza perdere le risposte valide', () => {
    expect(safeBackground([null, 7, { ...saved, answer: {} }, { ...saved, classId: 'inesistente' }, saved, saved])).toEqual([saved])
    expect(safeBackground({})).toEqual([])
    expect(sanitizePc({ ...newPc(), background: [saved, null] })).toMatchObject({ background: [saved] })
    expect((sanitizePc(newPc()) as { background?: unknown }).background).toBeUndefined()
  })
})

describe('risposte nel ciclo di vita della scheda', () => {
  it.each([199, 200, 201, 260])('conserva tutte le %s risposte valide fra più classi, anche dopo export e import', (count) => {
    const entries: BackgroundAnswer[] = Array.from({ length: count }, (_,i) => ({
      id: `manual-${i}`, classId: i % 2 ? 'druid' : 'bard', question: `Domanda inventata ${i}`, answer: `Risposta da conservare ${i}`,
      ...(i % 3 === 0 ? { kind: 'background' as const } : {}), ...(i % 11 === 0 ? { omitted: true } : {}),
    }))
    expect(safeBackground([null, ...entries, entries[0]])).toEqual(entries)
    for (const mode of ['complete', 'shareable'] as const) {
      const file = buildSheetFile([{ ...newPc(), background: entries }], { mode, clean: false, includeNotes: true })
      const read = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
      expect(read.background).toEqual(entries)
      expect(backgroundForExport(read, null).at(-1)?.answer).toBe(entries.filter((entry) => !entry.omitted).at(-1)?.answer)
    }
  })

  it('mantiene modifiche, testi svuotati e rimozioni delle domande predefinite dopo un export completo', () => {
    const [first, second] = classBackgroundQuestions('bard', manual)
    const pc = { ...newPc(), classId: 'bard' as const, background: [{ ...first, question: '', answer: 'Risposta conservata', edited: true }, { ...second, question: '', answer: '', omitted: true }] }
    const read = readSheetFile(JSON.parse(JSON.stringify(buildSheetFile([pc], { mode: 'complete', clean: false, includeNotes: true })))).pcs[0]
    expect(backgroundForClass(read, 'bard', manual)).toEqual([pc.background[0]])
    expect(backgroundForExport(read, manual)).toEqual([pc.background[0]])
  })
  it('salva, duplica e reimporta le risposte senza azzerarle nella scheda pulita', () => {
    const pc = { ...newPc(), background: [saved, { ...saved, id: 'manual-secondo', classId: 'druid' as const }] }
    const file = buildSheetFile([pc], { mode: 'complete', clean: true, includeNotes: true })
    expect(readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0].background).toEqual(pc.background)
    expect(withFreshIds(pc).background).toEqual(pc.background)
  })

  it('omette domande importate nelle copie condivisibili, mantenendo risposte e domande del GM', () => {
    const imported = { ...classBackgroundQuestions('bard', manual)[0], answer: 'RISPOSTA_PERSONAGGIO' }
    const pc = { ...newPc(), background: [imported, saved] }
    const file = buildSheetFile([pc], { mode: 'shareable', clean: false, includeNotes: true })
    expect(file.pcs[0].background).toEqual([{ ...imported, question: '' }, saved])
    expect(file.stripped).toContain(imported.id)
    expect(backgroundForClass(file.pcs[0], 'bard', manual)[0]).toEqual(imported)
    const markdown = pcToMarkdown(pc, { shareable: true, includeNotes: true, book: manual })
    expect(markdown).toContain('RISPOSTA_PERSONAGGIO')
    expect(markdown).toContain(saved.question)
    expect(markdown).not.toContain(imported.question)
    expect(pc.background[0].question).toBe(imported.question)
  })

  it('rispetta l’esclusione delle note in JSON e Markdown', () => {
    const pc = { ...newPc(), background: [saved] }
    for (const mode of ['complete', 'shareable'] as const) {
      expect(buildSheetFile([pc], { mode, clean: false, includeNotes: false }).pcs[0].background).toBeUndefined()
      expect(pcToMarkdown(pc, { shareable: mode === 'shareable', includeNotes: false })).not.toContain(saved.answer)
    }
    expect(pcToMarkdown(pc, { shareable: false, includeNotes: true })).toContain(saved.answer)
    expect(backgroundForExport(pc, null)).toEqual([saved])
  })
})

describe('generazione di proposte compatibili', () => {
  it.each(CLASS_IDS)('propone domande originali per %s senza modificare la scheda', (classId) => {
    const pc = { ...newPc(), classId }
    const before = JSON.stringify(pc)
    const proposals = suggestBackgroundQuestions(pc, 'class', classId, [], () => 0.5)
    expect(proposals).toHaveLength(3)
    expect(proposals.every((entry) => entry.classId === classId && !entry.source && entry.question.endsWith('?'))).toBe(true)
    expect(new Set(proposals.map((entry) => entry.question)).size).toBe(3)
    expect(JSON.stringify(pc)).toBe(before)
  })

  it('usa soltanto dati presenti, senza richiedere manuali o assegnare capacità', () => {
    const pc = { ...newPc(), ancestry: '', community: '', experiences: [], hooks: '', notes: '' }
    const proposals = suggestBackgroundQuestions(pc, 'background', pc.classId, [], () => 0.5)
    expect(proposals).toHaveLength(3)
    expect(proposals.every((entry) => entry.kind === 'background')).toBe(true)
    expect(proposals.map((entry) => entry.question).join(' ')).not.toMatch(/\{\w+\}|origine|comunità|esperienza|aggancio|appunto/)
  })

  it('collega le proposte a origine, comunità, esperienze, agganci e appunti senza duplicati', () => {
    const pc = { ...newPc(), ancestry: 'Origine di prova', community: 'Comunità di prova', experiences: [{ name: 'Cartografo delle nuvole', bonus: 2 }], hooks: 'Il debito con Vela', notes: 'Cerco la mia casa perduta.' }
    const collected: string[] = []
    for (let i = 0; i < 6; i++) collected.push(...suggestBackgroundQuestions(pc, 'background', pc.classId, collected, () => 0.5).map((entry) => entry.question))
    const text = collected.join('\n')
    for (const detail of [pc.ancestry, pc.community, pc.experiences[0].name, pc.hooks, pc.notes]) expect(text).toContain(detail)
    expect(new Set(collected).size).toBe(collected.length)
    const saved = suggestBackgroundQuestions(pc, 'background', pc.classId, [], () => 0.5)
    expect(suggestBackgroundQuestions({ ...pc, background: saved }, 'background', pc.classId, [], () => 0.5).every((entry) => !saved.some((old) => old.id === entry.id))).toBe(true)
  })

  it('supporta classi della casa senza attribuire temi di altre classi', () => {
    const custom = { ...newCustomClass(), name: 'Cartografo di prova' }
    setCustomClasses([custom])
    const pc = { ...newPc(), classId: custom.id, community: '', experiences: [], hooks: '' }
    expect(suggestBackgroundQuestions(pc, 'class', custom.id).every((entry) => entry.question.includes(custom.name))).toBe(true)
  })

  it('tiene separate le domande personali dalle domande della classe', () => {
    const personal = { ...saved, kind: 'background' as const }
    expect(backgroundForClass({ background: [personal] }, 'bard', null)).toEqual([])
    expect(backgroundForExport({ background: [personal] }, null)).toEqual([personal])
  })
})
