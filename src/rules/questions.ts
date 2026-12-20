import { CLASS_QUESTION_MOMENTS, CLASS_QUESTIONS, QUESTION_BANK, type QuestionMoment } from '../data/questions.ts'
import type { ClassId } from '../types.ts'
import { t } from '../i18n/i18n.ts'
import { ancestryLabel, communityLabel } from '../i18n/labels.ts'

export interface QuestionPc {
  id: string
  name: string
  classId: ClassId
  className: string
  ancestry: string
  community: string
  hooks: string[]
  experiences: string[]
}

/** Cosa sa l'app della partita in corso: più dati, domande più pertinenti */
export interface QuestionContext {
  pcs: QuestionPc[]
  adventure?: string
  places: string[]
  cast: string[]
  factions: string[]
  adversaries: string[]
  environment?: string
  frame?: string
}

export interface ComposedQuestion {
  text: string
  /** Destinatario o coppia di interlocutori; assente se è per tutto il tavolo. */
  to?: string
  /** Segnaposto riempiti: mostrano perché la domanda è pertinente */
  uses: string[]
}

const SLOT = /\{(\w+)\}/g

export type BondQuestionVoice = 'players' | 'character'

type Rng = () => number
const pickFrom = <T>(list: T[], rng: Rng): T => list[Math.floor(rng() * list.length)]

function slotValue(slot: string, ctx: QuestionContext, pc: QuestionPc | undefined, rng: Rng): string | undefined {
  const others = ctx.pcs.filter((p) => p.id !== pc?.id)
  const any = <T>(list: T[]) => (list.length ? pickFrom(list, rng) : undefined)
  switch (slot) {
    case 'pg':
      return pc?.name
    case 'altro':
      return any(others)?.name
    case 'luogo':
      return any(ctx.places)
    case 'png':
      return any(ctx.cast)
    case 'fazione':
      return any(ctx.factions)
    case 'nemico':
      return any(ctx.adversaries)
    case 'avventura':
      return ctx.adventure
    case 'ambiente':
      return ctx.environment
    case 'cornice':
      return ctx.frame
    case 'aggancio':
      return pc ? any(pc.hooks) : undefined
    case 'esperienza':
      return pc ? any(pc.experiences) : undefined
    case 'comunita':
      return pc?.community ? communityLabel(pc.community) : undefined
    case 'origine':
      return pc?.ancestry ? ancestryLabel(pc.ancestry) : undefined
    case 'classe':
      return pc?.className
    default:
      return undefined
  }
}

/** Riempie i segnaposto; undefined se un dato manca (la domanda non è pertinente) */
export function fillTemplate(template: string, ctx: QuestionContext, pc: QuestionPc | undefined, rng: Rng = Math.random): ComposedQuestion | undefined {
  const uses: string[] = []
  const memo = new Map<string, string>()
  let missing = false
  const text = template.replace(SLOT, (_, slot: string) => {
    if (memo.has(slot)) return memo.get(slot)!
    const v = slotValue(slot, ctx, pc, rng)
    if (!v) {
      missing = true
      return ''
    }
    memo.set(slot, v)
    uses.push(slot)
    return v
  })
  if (missing) return undefined
  return { text, to: pc?.name, uses }
}

function templatesFor(moment: QuestionMoment, pc: QuestionPc | undefined, bondVoice: BondQuestionVoice): string[] {
  const base = QUESTION_BANK.filter((q) => q.m.includes(moment)).map((q) => moment === 'legami' && bondVoice === 'character' ? q.characterText ?? q.t : q.t)
  const byClass = pc && CLASS_QUESTION_MOMENTS.includes(moment) ? (CLASS_QUESTIONS[pc.classId] ?? []) : []
  return [...base, ...byClass]
}

/**
 * Compone domande per il momento scelto, rivolte a turno ai PG. Le domande che usano dati
 * della partita (luoghi, PNG, agganci…) vengono preferite a quelle generiche.
 * Nei Legami il PG selezionato pone la domanda a un compagno distinto, fra giocatori o in prima persona.
 */
export function composeQuestions(ctx: QuestionContext, moment: QuestionMoment, count = 6, rng: Rng = Math.random, targetId?: string, bondVoice: BondQuestionVoice = 'players'): ComposedQuestion[] {
  const shuffle = <T>(list: T[]) => list.map((x) => [rng(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)
  const targets: (QuestionPc | undefined)[] = targetId ? ctx.pcs.filter((p) => p.id === targetId) : ctx.pcs.length ? shuffle(ctx.pcs) : [undefined]
  // per ogni PG: prima le domande legate alla partita (luoghi, PNG, agganci…), poi le generiche
  const queues = targets.map((pc) => {
    const specific: ComposedQuestion[] = []
    const generic: ComposedQuestion[] = []
    const others = ctx.pcs.filter((other) => other.id !== pc?.id)
    const partner = moment === 'legami' && pc && others.length ? pickFrom(others, rng) : undefined
    if (moment === 'legami' && !partner) return []
    for (const tpl of templatesFor(moment, pc, bondVoice)) {
      const q = fillTemplate(tpl, ctx, pc, rng)
      if (q && pc && partner) q.to = bondVoice === 'players' ? t('Giocatore di {pc} al giocatore di {partner}', { pc: pc.name, partner: partner.name }) : t('{pc} a {partner}', { pc: pc.name, partner: partner.name })
      if (q) (q.uses.some((u) => u !== 'pg' && u !== 'altro') ? specific : generic).push(q)
    }
    return [...shuffle(specific), ...shuffle(generic)]
  })
  const out: ComposedQuestion[] = []
  const used = new Set<string>()
  // a turno tra i PG, senza ripetere lo stesso testo
  while (out.length < count && queues.some((q) => q.length)) {
    for (const queue of queues) {
      if (out.length >= count) break
      while (queue.length) {
        const q = queue.shift()!
        if (used.has(q.text)) continue
        used.add(q.text)
        out.push(q)
        break
      }
    }
  }
  return out
}

/** Riga di testo per diario o appunti */
export function questionLine(q: ComposedQuestion): string {
  return q.to ? `${q.to}: ${q.text}` : q.text
}
