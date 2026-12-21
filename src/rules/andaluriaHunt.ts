import { t } from '../i18n/i18n.ts'
/** Caccia opzionale di Andaluria (Hope & Fear, pp. 160–161): appunti privati del GM. */
export const HUNT_PHASES = { arrival: t('Arrivo'), investigation: t('Indagine'), escalation: t('Escalation'), confrontation: t('Confronto'), epilogue: t('Epilogo') } as const
export const HUNT_QUESTIONS = { identity: t('Che cos’è?'), motive: t('Cosa vuole?'), lair: t('Dove si trova?'), weakness: t('Come si può sconfiggere?') } as const
export const HUNT_LIMITS = { id: 160, title: 160, answer: 4000, clue: 4000, minClues: 4, maxClues: 6, time: 1_000_000_000_000 } as const
export type HuntPhase = keyof typeof HUNT_PHASES
export type HuntQuestion = keyof typeof HUNT_QUESTIONS
export type HuntMonster = Record<HuntQuestion, string>
export interface HuntClue {
  id: string
  question: HuntQuestion
  prepared: string
  /** Fatto ormai stabilito; at è un istante logico fornito dal chiamante, anche prima dell’epoca. */
  revealed?: { text: string; at: number }
}
export interface AndaluriaHunt { version: 1; id: string; title: string; phase: HuntPhase; monster: HuntMonster; clues: HuntClue[] }
export type AndaluriaHuntRequest =
  | { kind: 'create'; hunt: AndaluriaHunt }
  | { kind: 'update'; hunt: AndaluriaHunt }
  | { kind: 'reveal'; huntId: string; clueId: string; text: string; at: number }
export interface AndaluriaHuntResult { state?: AndaluriaHunt; note?: string; problem?: string }

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, limit: number, required = false): value is string => typeof value === 'string' && value.length <= limit && (!required || !!value.trim())
const identifier = (value: unknown): value is string => text(value, HUNT_LIMITS.id, true) && value === value.trim() && Array.from(value).every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
const logicalTime = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= HUNT_LIMITS.time
const member = <T extends object>(values: T, value: unknown): value is keyof T => typeof value === 'string' && Object.hasOwn(values, value)

/** Valida l’intera scheda: nessun indizio o fatto importato viene scartato o corretto in silenzio. */
export function andaluriaHuntProblem(raw: unknown): string | null {
  if (!object(raw) || raw.version !== 1 || !identifier(raw.id) || !text(raw.title, HUNT_LIMITS.title, true) || !member(HUNT_PHASES, raw.phase)) return t('Scheda della Caccia non valida: controlla versione, identità, titolo e fase.')
  const monster = raw.monster
  if (!object(monster) || Object.keys(HUNT_QUESTIONS).some((key) => !text(monster[key], HUNT_LIMITS.answer))) return t('Le quattro risposte sul mostro devono essere testi entro 4000 caratteri.')
  if (!Array.isArray(raw.clues) || raw.clues.length < HUNT_LIMITS.minClues || raw.clues.length > HUNT_LIMITS.maxClues) return t('Prepara da quattro a sei indizi liminali.')
  const ids = new Set<string>([raw.id])
  for (const clue of Array.from(raw.clues)) {
    if (!object(clue) || !identifier(clue.id) || ids.has(clue.id) || !member(HUNT_QUESTIONS, clue.question) || !text(clue.prepared, HUNT_LIMITS.clue, true)) return t('Indizi non validi: servono identità distinte, domanda associata e testo preparato entro 4000 caratteri.')
    ids.add(clue.id)
    if (clue.revealed !== undefined && (!object(clue.revealed) || !text(clue.revealed.text, HUNT_LIMITS.clue, true) || !logicalTime(clue.revealed.at))) return t('Ogni indizio rivelato richiede un fatto concreto e un istante logico intero valido.')
  }
  return null
}

/** Whitelist del dato persistito; assenza o dati non validi non creano una Caccia. */
export function sanitizeAndaluriaHunt(raw: unknown): AndaluriaHunt | undefined {
  if (andaluriaHuntProblem(raw)) return undefined
  const hunt = raw as AndaluriaHunt
  return {
    version: 1, id: hunt.id, title: hunt.title, phase: hunt.phase,
    monster: { identity: hunt.monster.identity, motive: hunt.monster.motive, lair: hunt.monster.lair, weakness: hunt.monster.weakness },
    clues: hunt.clues.map((clue) => ({ id: clue.id, question: clue.question, prepared: clue.prepared, ...(clue.revealed !== undefined ? { revealed: { text: clue.revealed.text, at: clue.revealed.at } } : {}) })),
  }
}

/** Comandi puri: ID e tempo sono espliciti; nessun tiro, avanzamento di fase o dato creato implicitamente. */
export function resolveAndaluriaHunt(current: unknown, request: AndaluriaHuntRequest): AndaluriaHuntResult {
  if (!object(request) || !['create', 'update', 'reveal'].includes(request.kind)) return { problem: t('Comando della Caccia non valido.') }
  if (request.kind === 'create') {
    if (current !== undefined) return { problem: t('Una scheda della Caccia è già presente: nessuna sostituzione applicata.') }
    const problem = andaluriaHuntProblem(request.hunt)
    if (problem) return { problem }
    const state = sanitizeAndaluriaHunt(request.hunt)!
    if (state.clues.some((clue) => clue.revealed !== undefined)) return { problem: t('Una nuova Caccia contiene indizi preparati: registra le rivelazioni con il loro comando.') }
    return { state, note: t('Caccia «{title}» preparata con {v} indizi liminali.', { title: state.title, v: state.clues.length }) }
  }
  const problem = andaluriaHuntProblem(current)
  if (problem) return { problem: current === undefined ? t('Prepara prima una scheda della Caccia.') : problem }
  const previous = sanitizeAndaluriaHunt(current)!
  if (request.kind === 'update') {
    const invalid = andaluriaHuntProblem(request.hunt)
    if (invalid) return { problem: invalid }
    const state = sanitizeAndaluriaHunt(request.hunt)!
    if (state.id !== previous.id) return { problem: t('La Caccia da aggiornare non corrisponde alla scheda corrente.') }
    for (const clue of previous.clues.filter((entry) => entry.revealed !== undefined)) {
      const next = state.clues.find((entry) => entry.id === clue.id)
      if (!next || next.question !== clue.question || next.prepared !== clue.prepared || next.revealed?.text !== clue.revealed!.text || next.revealed?.at !== clue.revealed!.at) return { problem: t('Un indizio già rivelato è un fatto stabilito: conserva identità, testo e istante della scoperta.') }
    }
    if (state.clues.some((clue) => clue.revealed !== undefined && !previous.clues.find((entry) => entry.id === clue.id)?.revealed)) return { problem: t('Usa il comando di rivelazione per rendere concreto un nuovo indizio.') }
    return { state, note: t('Caccia «{title}» aggiornata; fase {HUNT_PHASES}.', { title: state.title, HUNT_PHASES: HUNT_PHASES[state.phase] }) }
  }
  if (!identifier(request.huntId) || request.huntId !== previous.id || !identifier(request.clueId) || !text(request.text, HUNT_LIMITS.clue, true) || !logicalTime(request.at)) return { problem: t('Conferma Caccia, indizio, fatto concreto e istante logico della scoperta.') }
  const clue = previous.clues.find((entry) => entry.id === request.clueId)
  if (!clue) return { problem: t('Indizio non presente nella Caccia corrente.') }
  if (clue.revealed !== undefined) return { problem: t('Questo indizio è già stato rivelato: il fatto stabilito resta conservato.') }
  return {
    state: { ...previous, clues: previous.clues.map((entry) => entry.id === clue.id ? { ...entry, revealed: { text: request.text, at: request.at } } : entry) },
    note: t('Caccia «{title}»: rivelato un indizio su «{HUNT_QUESTIONS}».', { title: previous.title, HUNT_QUESTIONS: HUNT_QUESTIONS[clue.question] }),
  }
}
