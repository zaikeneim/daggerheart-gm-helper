/**
 * Creazione del nemico alla sessione zero: si pescano a caso alcune domande sul cattivo e i giocatori, a turno, ne
 * prendono una, la leggono e rispondono; possono passarla a un altro giocatore o scartarla. Le risposte diventano un
 * PNG «nemico» della campagna. L'app non contiene domande dei manuali: vengono dal PDF dell'utente o dal GM.
 */
import type { CampaignNpc, VillainAnswer } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Domande pescate se il GM non sceglie altrimenti (il modello suggerisce «circa quindici») */
export const DEFAULT_DRAW = 15
const MAX_QUESTIONS = 200
const MAX_TEXT = 600

export interface VillainQuestion {
  id: string
  text: string
  /** Scritta dal GM: il nemico che ne nasce è homebrew */
  homebrew: boolean
}

export interface VillainSession {
  id: string
  /** Giocatori in ordine di turno, dal primo alla sinistra del GM */
  players: string[]
  /** Indice del giocatore di turno in `players` */
  turn: number
  /** Domande ancora sul tavolo: si prende sempre la prima */
  queue: VillainQuestion[]
  answers: VillainAnswer[]
  discarded: VillainQuestion[]
  /** Ordine delle mosse, per annullare l'ultima */
  moves: ('answer' | 'discard')[]
  /** Da dove vengono le domande, per il PNG e il diario */
  source: string
  startedAt: number
}

/** Stato salvato con la campagna: le domande del GM vanno nel backup, quelle del PDF solo se pescate */
export interface VillainBuilderState {
  questions: string[]
  session?: VillainSession
}

const text = (value: unknown, max = MAX_TEXT) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** Domande scritte dal GM, una per riga: numeri ed elenchi iniziali tolti, doppioni e righe vuote scartati */
export function parseQuestionLines(input: string): string[] {
  const seen = new Set<string>()
  return input
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+\s*[.)\]:-]|[-*•])\s*/, '').trim().slice(0, MAX_TEXT))
    .filter((line) => {
      const key = line.toLocaleLowerCase('it')
      if (!line || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MAX_QUESTIONS)
}

/** Pesca senza ripetizioni (Fisher–Yates parziale): stesse domande scritte due volte valgono una */
export function drawQuestions(deck: Omit<VillainQuestion, 'id'>[], count: number, newId: () => string, random = Math.random): VillainQuestion[] {
  const seen = new Set<string>()
  const pool = deck.filter((q) => {
    const key = q.text.trim().toLocaleLowerCase('it')
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
  const n = Math.max(0, Math.min(Math.floor(count), pool.length))
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (pool.length - i))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, n).map((q) => ({ id: newId(), text: q.text.trim(), homebrew: q.homebrew }))
}

export function startSession(id: string, players: string[], queue: VillainQuestion[], source: string, now = Date.now()): VillainSession {
  return { id, players: players.map((p) => p.trim()).filter(Boolean), turn: 0, queue, answers: [], discarded: [], moves: [], source, startedAt: now }
}

export const currentPlayer = (s: VillainSession) => s.players[s.turn % Math.max(1, s.players.length)] ?? ''

/**
 * Risponde alla domanda in cima. Chi era di turno può passarla: risponde `player`, ma il turno va comunque al giocatore
 * dopo quello di turno.
 */
export function answerCurrent(s: VillainSession, player: string, answer: string): VillainSession {
  const [question, ...queue] = s.queue
  if (!question || !answer.trim()) return s
  return {
    ...s,
    queue,
    answers: [...s.answers, { question: question.text, player: player || currentPlayer(s), answer: answer.trim(), homebrew: question.homebrew }],
    moves: [...s.moves, 'answer'],
    turn: s.players.length ? (s.turn + 1) % s.players.length : 0,
  }
}

/** Scarta la domanda in cima: chi è di turno prende la successiva */
export function discardCurrent(s: VillainSession): VillainSession {
  const [question, ...queue] = s.queue
  if (!question) return s
  return { ...s, queue, discarded: [...s.discarded, question], moves: [...s.moves, 'discard'] }
}

/** Rimette sul tavolo l'ultima domanda risposta o scartata, con il turno di allora */
export function undoLast(s: VillainSession, newId: () => string): VillainSession {
  const last = s.moves.at(-1)
  if (last === 'discard') {
    const question = s.discarded.at(-1)!
    return { ...s, queue: [question, ...s.queue], discarded: s.discarded.slice(0, -1), moves: s.moves.slice(0, -1) }
  }
  if (last === 'answer') {
    const answer = s.answers.at(-1)!
    const n = Math.max(1, s.players.length)
    return {
      ...s,
      queue: [{ id: newId(), text: answer.question, homebrew: answer.homebrew }, ...s.queue],
      answers: s.answers.slice(0, -1),
      moves: s.moves.slice(0, -1),
      turn: (s.turn - 1 + n) % n,
    }
  }
  return s
}

/** Il PNG nemico della campagna: risposte in ordine, chi le ha date, homebrew se una domanda era del GM */
export function villainNpc(base: CampaignNpc, s: VillainSession): CampaignNpc {
  return {
    ...base,
    role: 'villain',
    homebrew: s.answers.some((a) => a.homebrew),
    villainAnswers: s.answers,
    notes: [base.notes, t('Creato alla sessione zero con {v} risposte ({source}).', { v: s.answers.length, source: s.source })].filter(Boolean).join('\n'),
  }
}

/** Giocatori proposti: i nomi dei giocatori dei PG nell'ordine del gruppo, altrimenti i nomi dei PG */
export function playersFromPcs(pcs: { name: string; player?: string }[]): string[] {
  const names = pcs.map((pc) => pc.player?.trim() || pc.name.trim()).filter(Boolean)
  return [...new Set(names)]
}

function readQuestion(raw: unknown): VillainQuestion | null {
  if (!raw || typeof raw !== 'object') return null
  const q = raw as Record<string, unknown>
  const value = text(q.text)
  return value && typeof q.id === 'string' ? { id: q.id, text: value, homebrew: q.homebrew === true } : null
}

export function readVillainAnswer(raw: unknown): VillainAnswer | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  const question = text(a.question)
  return question ? { question, player: text(a.player, 80), answer: text(a.answer, 4000), homebrew: a.homebrew === true } : null
}

/** Lettura difensiva dello stato salvato (backup vecchi, modifiche a mano): ciò che non torna si scarta */
export function readVillainBuilder(raw: unknown): VillainBuilderState {
  if (!raw || typeof raw !== 'object') return { questions: [] }
  const r = raw as Record<string, unknown>
  const questions = Array.isArray(r.questions) ? parseQuestionLines(r.questions.filter((q): q is string => typeof q === 'string').join('\n')) : []
  const s = r.session as Record<string, unknown> | undefined
  if (!s || typeof s !== 'object' || typeof s.id !== 'string') return { questions }
  const list = <T>(value: unknown, read: (x: unknown) => T | null) => (Array.isArray(value) ? value.map(read).filter((x): x is T => x !== null) : [])
  const players = list(s.players, (p) => text(p, 80) || null)
  const session: VillainSession = {
    id: s.id,
    players,
    turn: Number.isInteger(s.turn) && (s.turn as number) >= 0 ? (s.turn as number) % Math.max(1, players.length) : 0,
    queue: list(s.queue, readQuestion),
    answers: list(s.answers, readVillainAnswer),
    discarded: list(s.discarded, readQuestion),
    moves: list(s.moves, (m) => (m === 'answer' || m === 'discard' ? m : null)),
    source: text(s.source, 200),
    startedAt: typeof s.startedAt === 'number' ? s.startedAt : 0,
  }
  // le mosse devono corrispondere alle risposte e agli scarti, altrimenti «annulla» non si fida
  const consistent = session.moves.filter((m) => m === 'answer').length === session.answers.length && session.moves.filter((m) => m === 'discard').length === session.discarded.length
  return { questions, session: consistent ? session : { ...session, moves: [] } }
}
