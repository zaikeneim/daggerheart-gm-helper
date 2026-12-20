import type { BookIndex, BookPage } from '../import/book.ts'
import { fold } from '../storage/bookIndex.ts'
import type { BackgroundAnswer, ClassId, PC } from '../types.ts'
import { classInfo, customClassOf, isBuiltinClassId, isClassId } from './classes.ts'
import { CLASS_IDS, CLASSES } from './constants.ts'
import { BACKGROUND_CLASS_QUESTIONS, BACKGROUND_PERSONAL_QUESTIONS } from '../data/backgroundQuestions.ts'
import { fillTemplate, type QuestionContext, type QuestionPc } from './questions.ts'
import { classLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

const tidy = (text: string) => text.replace(/(\p{L})\s?[-\u00ad]\s+(\p{Ll})/gu, '$1$2').replace(/\s+/g, ' ').trim()
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const CLASS_PAGE_PATTERNS = CLASS_IDS.flatMap((id) => [CLASSES[id].name, CLASSES[id].nameEn].map((name) => {
  const word = escape(fold(name))
  return {
    id,
    section: new RegExp(`(?:^|[›>])\\s*${word}(?:\\s*[›>]|$)`),
    heading: new RegExp(`privilegio della speranza dell?[a-z]?'?\\s*${word}\\b|\\b${word}\\s+hope feature\\b`),
    start: new RegExp(`^\\s*${word}\\b`),
  }
}))

function pageClass(page: BookPage): ClassId | undefined {
  const section = fold(page.section)
  const owner = CLASS_PAGE_PATTERNS.find((pattern) => pattern.section.test(section))
  if (owner) return owner.id
  const text = fold(page.text)
  return CLASS_PAGE_PATTERNS.find((pattern) => pattern.heading.test(text) || pattern.start.test(text))?.id
}

function readQuestions(text: string, kind: 'class' | 'bond' = 'class'): string[] {
  const heading = (kind === 'bond'
    ? /\b(?:LEGAMI|CONNESSIONI|CONNECTIONS|Legami|Connessioni|Connections)\b(?!\s*:)/g
    : /\b(?:DOMANDE\s+(?:SUL|DI|DI\s+DEFINIZIONE\s+DEL)\s+BACKGROUND|BACKGROUND\s+QUESTIONS)\b/i).exec(text)
  if (!heading) return []
  const body = text.slice(heading.index + heading[0].length).split(/\b(?:LEGAMI|CONNESSIONI|CONNECTIONS|SOTTOCLASSI|SUBCLASSES|PRIVILEGI\s+DI\s+CLASSE|CLASS\s+FEATURES|DOMANDE\s+(?:SUL|DI)\s+BACKGROUND|BACKGROUND\s+QUESTIONS)\b/)[0]
  const bullets = body.split(/\s*[•●▪]\s*|(?:^|\n)\s*[-*]\s+/)
  const questions = bullets.length > 1 ? bullets.slice(1) : body.split(/\n+/).filter((line) => line.includes('?'))
  return [...new Set(questions.map(tidy).filter((q) => q.includes('?')).map((q) => kind === 'bond' ? q.slice(0, q.lastIndexOf('?') + 1) : q))]
}

function questionId(classId: ClassId, question: string): string {
  let hash = 2166136261
  for (const char of fold(tidy(question))) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return `background-${classId}-${(hash >>> 0).toString(36)}`
}

/** Testi dal manuale locale o dalla classe della casa, senza incorporare domande ufficiali nel codice. */
export function classBackgroundQuestions(classId: ClassId, book: BookIndex | null, kind: 'class' | 'bond' = 'class'): BackgroundAnswer[] {
  const custom = customClassOf(classId)
  let questions = kind === 'class' ? custom?.backgroundQuestions ?? [] : []
  if (!custom && book) {
    for (let start = 0; start < book.pages.length; start++) {
      if (pageClass(book.pages[start]) !== classId) continue
      const pages: string[] = []
      for (let i = start; i < Math.min(start + 6, book.pages.length); i++) {
        const owner = pageClass(book.pages[i])
        if (owner && owner !== classId) break
        pages.push(book.pages[i].text)
      }
      questions = readQuestions(pages.join('\n'), kind)
      if (questions.length) break
    }
  }
  return [...new Set(questions.map(tidy).filter(Boolean))].map((question) => ({
    id: kind === 'bond' ? questionId(classId, question).replace(/^background-/, 'bond-') : questionId(classId, question), classId, question, answer: '', ...(kind === 'bond' ? { kind } : {}), ...(!custom ? { source: 'import' as const } : {}),
  }))
}

/** Vecchie schede e dati importati possono non avere questa sezione. */
export function safeBackground(raw: unknown): BackgroundAnswer[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return []
    const value = entry as Partial<BackgroundAnswer>
    if (typeof value.id !== 'string' || !value.id.trim() || !isClassId(value.classId)
      || typeof value.question !== 'string' || typeof value.answer !== 'string') return []
    const key = `${value.classId}:${value.id}`
    if (seen.has(key)) return []
    seen.add(key)
    return [{ id: value.id, classId: value.classId, question: value.question, answer: value.answer,
      ...(value.source === 'import' ? { source: 'import' as const } : {}),
      ...(value.kind === 'background' || value.kind === 'bond' ? { kind: value.kind } : {}),
      ...(value.kind === 'bond' && typeof value.targetId === 'string' && value.targetId.trim() ? { targetId: value.targetId.trim() } : {}),
      ...(value.kind === 'bond' && typeof value.targetName === 'string' && value.targetName.trim() ? { targetName: value.targetName.trim() } : {}),
      ...(value.kind === 'bond' && (value.voice === 'players' || value.voice === 'character') ? { voice: value.voice } : {}),
      ...(value.omitted === true ? { omitted: true } : {}),
      ...(value.edited === true ? { edited: true } : {}),
    }]
  })
}

/** Le risposte salvate restano disponibili anche se il manuale o le domande della classe cambiano. */
export function backgroundForClass(pc: Pick<PC, 'background'>, classId: ClassId, book: BookIndex | null, kind: 'class' | 'bond' = 'class'): BackgroundAnswer[] {
  const entries = new Map(classBackgroundQuestions(classId, book, kind).map((entry) => [entry.id, entry]))
  for (const saved of safeBackground(pc.background).filter((entry) => entry.classId === classId && (kind === 'bond' ? entry.kind === 'bond' : entry.kind !== 'background' && entry.kind !== 'bond'))) {
    if (saved.omitted) entries.delete(saved.id)
    else entries.set(saved.id, { ...saved, question: saved.question || (saved.edited ? '' : entries.get(saved.id)?.question) || '' })
  }
  return [...entries.values()]
}

/** Risposte compilate per stampa ed export; nessuna modifica ai dati della scheda. */
export function backgroundForExport(pc: Pick<PC, 'background'>, book: BookIndex | null, shareable = false): BackgroundAnswer[] {
  return safeBackground(pc.background).filter((entry) => !entry.omitted && (entry.question.trim() || entry.answer.trim())).map((entry) => ({
    ...entry,
    question: shareable && entry.source === 'import' ? '' : entry.question || (entry.edited ? '' : classBackgroundQuestions(entry.classId, book, entry.kind === 'bond' ? 'bond' : 'class').find((q) => q.id === entry.id)?.question) || '',
  }))
}

/** La voce descrive chi parla; il testo modificabile della guida resta conservato separatamente. */
export function bondAddress(entry: BackgroundAnswer, owner: Pick<PC, 'id' | 'name'>, pcs: Pick<PC, 'id' | 'name'>[] = []): string {
  const target = pcs.find((pc) => pc.id === entry.targetId && pc.id !== owner.id)
  const name = target?.name || entry.targetName || t('un compagno da scegliere')
  const missing = entry.targetId && !target ? t(' (PG non più presente)') : ''
  return entry.voice === 'character'
    ? t('{name} dice a {name2}{missing}:', { name: owner.name, name2: name, missing })
    : t('Il giocatore di {name} chiede al giocatore di {name2}{missing}, parlando dei rispettivi PG:', { name: owner.name, name2: name, missing })
}

/** Proposte narrative originali: soltanto i dati presenti nella scheda, senza cambiare risposte o regole. */
export function suggestBackgroundQuestions(pc: PC, kind: 'class' | 'background', classId: ClassId = pc.classId, exclude: string[] = [], rng: () => number = Math.random): BackgroundAnswer[] {
  const target: QuestionPc = {
    id: pc.id, name: pc.name, classId, className: classLabel(classId, classInfo(classId).name),
    ancestry: pc.ancestry.trim(), community: pc.community.trim(),
    experiences: pc.experiences.map((e) => e.name.trim()).filter(Boolean),
    hooks: pc.hooks.split('\n').map((line) => line.trim()).filter(Boolean),
  }
  const context: QuestionContext = { pcs: [target], places: [], cast: [], factions: [], adversaries: [] }
  const templates = kind === 'class' ? [
    ...(isBuiltinClassId(classId) ? BACKGROUND_CLASS_QUESTIONS[classId] : []),
    t('Quale scelta del passato ti ha avvicinato al percorso di {classe}?'),
    t('Quale valore personale vuoi esprimere attraverso il tuo cammino di {classe}?'),
    t('Quale insegnamento della comunità {comunita} porti nel tuo percorso di {classe}?'),
    t('Come si intreccia l’esperienza «{esperienza}» con il tuo percorso di {classe}?'),
    t('Quale legame unisce il tuo cammino di {classe} a «{aggancio}»?'),
  ] : BACKGROUND_PERSONAL_QUESTIONS
  const candidates = templates.flatMap((template) => {
    const question = fillTemplate(template, context, target, rng)
    return question ? [{ text: question.text, priority: question.uses.some((slot) => slot !== 'classe') ? 1 : 0 }] : []
  })
  if (kind === 'background') {
    const notes = pc.notes.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 3)
    for (const note of notes) candidates.push({ text: t('Quale momento della tua vita vorresti approfondire a partire da questo appunto: «{note}»?', { note: note.length > 160 ? `${note.slice(0, 157)}…` : note }), priority: 1 })
  }
  const blocked = new Set([...safeBackground(pc.background).flatMap((entry) => [entry.id, fold(tidy(entry.question))]), ...exclude.map((text) => fold(tidy(text)))])
  const seen = new Set<string>()
  return candidates.map((candidate) => ({ ...candidate, order: rng() }))
    .sort((a, b) => b.priority - a.priority || a.order - b.order)
    .flatMap(({ text }) => {
      const id = `generated-${kind}-${questionId(classId, text)}`
      const key = fold(tidy(text))
      if (blocked.has(id) || blocked.has(key) || seen.has(key)) return []
      seen.add(key)
      return [{ id, classId, question: text, answer: '', ...(kind === 'background' ? { kind } : {}) }]
    }).slice(0, 3)
}
