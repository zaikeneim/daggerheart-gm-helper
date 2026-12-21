import type { LastRoll, PC, TraitKey } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { spellcastChoices } from './classAccess.ts'
import { classInfo } from './classes.ts'
import { domainLabel, tierOfLevel } from './constants.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Rituali di Dominio, regola opzionale homebrew 2.0 del tavolo (testo completo in `src/data/homebrew/rituals-v2.0.md`).
 * Ogni Dominio ha una tradizione rituale; si celebrano soltanto rituali conosciuti dei propri Domini. Il rito cambia la
 * finzione: non assegna danni, condizioni, risorse o benefici numerici di carte e privilegi.
 */

export const RITUAL_DOMAINS = ['Arcana', 'Blade', 'Bone', 'Codex', 'Grace', 'Midnight', 'Sage', 'Splendor', 'Valor', 'Dread'] as const
export type RitualDomain = typeof RITUAL_DOMAINS[number]
const TRAITS: readonly TraitKey[] = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']

/** Tradizione di ogni Dominio: che cosa può cambiare, il confine, il tratto di chi non ha un Tratto da Incantatore */
export const RITUAL_TRADITIONS: Record<RitualDomain, { name: string; scope: string; boundary: string; traits: readonly TraitKey[] }> = {
  Arcana: { name: t('Elementalismo'), scope: t('acqua, fuoco, aria, roccia, fenomeni atmosferici, energia magica grezza'), boundary: t('nessun danno diretto travestito da fenomeno'), traits: ['instinct'] },
  Blade: { name: t('Giuramento d’Acciaio'), scope: t('armi e la loro memoria, giuramenti di battaglia, duelli d’onore, consacrare un campo di scontro'), boundary: t('non migliora le statistiche delle armi'), traits: ['strength', 'presence'] },
  Bone: { name: t('Ossomanzia'), scope: t('corpo, istinto, sangue e ossa; leggere tracce, morti e branchi; resistere a fame, freddo e fatica nella finzione'), boundary: t('non dà PF, Evasione o azioni extra'), traits: ['instinct', 'agility'] },
  Codex: { name: t('Glifismo'), scope: t('sigilli, scritture, circuiti magici, oggetti incantati, spostare cose attraverso lo spazio'), boundary: t('non è onnipotente «perché è scritto»'), traits: ['knowledge'] },
  Grace: { name: t('Incantamento'), scope: t('illusioni, apparenze, emozioni, fascino, voci e parole che arrivano lontano'), boundary: t('non obbliga una creatura ad agire contro sé stessa'), traits: ['presence'] },
  Midnight: { name: t('Umbromanzia'), scope: t('ombre, segreti, sonno, sogni, occultare luoghi, maledizioni narrative'), boundary: t('non applica la condizione Nascosto né maledizioni meccaniche'), traits: ['finesse', 'instinct'] },
  Sage: { name: t('Verdemanzia'), scope: t('animali, piante, stagioni, sensi animali, placare o richiamare creature selvatiche'), boundary: t('non acquisisce statistiche da creature'), traits: ['instinct'] },
  Splendor: { name: t('Vitalismo'), scope: t('vita e morte, malattie narrative, spiriti dei defunti, purificare luoghi e acque'), boundary: t('non cura PF e non resuscita'), traits: ['presence', 'knowledge'] },
  Valor: { name: t('Baluardo'), scope: t('barriere, protezione di luoghi e persone, giuramenti di difesa, resistere a catastrofi'), boundary: t('non dà slot Armatura né riduzione del danno'), traits: ['strength', 'presence'] },
  // facoltativa: il tratto si concorda al tavolo
  Dread: { name: t('Disfacimento'), scope: t('decadimento, paura, rovina, tempo che corrode'), boundary: t('non tocca la riserva di Paura del GM'), traits: TRAITS },
}

export const RITUAL_POWERS = {
  minor: { name: t('Minore'), weight: 2, difficulty: 11, steps: 4, study: 1, backlash: t('danno Minore (1 PF)') },
  medium: { name: t('Media'), weight: 3, difficulty: 14, steps: 6, study: 2, backlash: t('danno Maggiore (2 PF se non ridotto)') },
  major: { name: t('Maggiore'), weight: 4, difficulty: 17, steps: 6, study: 3, backlash: t('danno Grave (3 PF se non ridotto)') },
  extreme: { name: t('Estrema'), weight: 5, difficulty: 20, steps: 8, study: 4, backlash: t('danno Grave (3 PF se non ridotto) e una conseguenza rilevante di scena') },
} as const
export const RITUAL_AREAS = { individual: { name: t('Individuale'), multiplier: 1 }, small: { name: t('Piccola'), multiplier: 2 }, large: { name: t('Grande'), multiplier: 3 }, huge: { name: t('Enorme'), multiplier: 4 } } as const
/** Peso massimo canalizzabile per Rango */
export const CHANNEL_LIMITS = [6, 8, 10, 12] as const
/** Ogni co-celebrante allarga il limite di 1, fino a questo massimo */
export const MAX_CHORUS = 2
/** Speranze che riducono di 1 lo Stress totale, una volta per rito */
export const HOPE_DISCOUNT = 2
export const RITUAL_ORIGINS = { creation: t('Creazione del personaggio'), discovery: t('Scoperta e studio'), insight: t('Intuizione di Rango'), reward: t('Ricompensa del GM') } as const
export type RitualPower = keyof typeof RITUAL_POWERS
export type RitualArea = keyof typeof RITUAL_AREAS
export type RitualOrigin = keyof typeof RITUAL_ORIGINS
export type RitualOutcome = 'crit' | 'successHope' | 'successFear' | 'failureHope' | 'failureFear'

/** Sapere specifico annotato sulla scheda: la Potenza è fissata, area e bersagli si scelgono al momento */
export interface KnownRitual {
  id: string; pcId: string; name: string; domain: RitualDomain; power: RitualPower
  intent: string; trait: TraitKey; catalyst: string; origin: RitualOrigin
}
export interface RitualDefinition {
  knownId: string; leadId: string; area: RitualArea
  intent: string; targets: string; duration: string; preparations: string
  /** Facoltativa: senza testo la decide il GM al momento */
  fearComplication: string
  failureA: string; failureB: string
  inConflict: boolean; threat: string; preparationDC: number
  /** Il GM conferma che l'intento resta in quello del rituale conosciuto e nei confini dei Rituali. */
  confirmed: boolean
  retryOf?: string; newApproach?: string
}
export interface RitualPending {
  id: string; leadId: string; coIds: string[]; group: boolean; reactionDifficulty: number
  /** Il primo è il Tiro Rituale del celebrante (già con il bonus di gruppo); poi le reazioni dei co-celebranti, nello stesso ordine. */
  rolls: DualityResult[]
  /** Solo i partecipanti paganti: altre schede possono continuare a cambiare. */
  paidSignature: string
  notes: string[]; weight: number; stress: number; catalystName: string
}
export interface RitualRecord extends RitualDefinition {
  id: string; name: string; domain: RitualDomain; power: RitualPower; createdAt: number
  progress: number; consequences: number | null
  consequencePending: boolean; preparationReceipts: number[]
  status: 'preparing' | 'ready' | 'rolled' | 'resolved' | 'abandoned'
  pending?: RitualPending
  resolution?: { outcome: RitualOutcome; text: string; failureChoice?: 'a' | 'b'; manualOrdinary: boolean }
  notes: string[]
}
export interface RitualsState { enabled: boolean; known: KnownRitual[]; rites: RitualRecord[] }
export interface RitualBudget { baseWeight: number; weight: number; tier: number; tierLimit: number; chorus: number; limit: number; stress: number; difficulty: number; steps: number; catalystUseful: boolean }
export const emptyRituals = (): RitualsState => ({ enabled: false, known: [], rites: [] })

const OUTCOMES: RitualOutcome[] = ['crit', 'successHope', 'successFear', 'failureHope', 'failureFear']
const STATUSES: RitualRecord['status'][] = ['preparing', 'ready', 'rolled', 'resolved', 'abandoned']
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim()
const integer = (value: unknown, min = 0): value is number => Number.isSafeInteger(value) && (value as number) >= min
const unique = (values: unknown[]) => new Set(values).size === values.length
const strings = (value: unknown): value is string[] => Array.isArray(value) && Array.from(value).every((entry) => typeof entry === 'string')
const key = <T extends object>(table: T, value: unknown): value is keyof T => typeof value === 'string' && Object.hasOwn(table, value)
const isDomain = (value: unknown): value is RitualDomain => typeof value === 'string' && (RITUAL_DOMAINS as readonly string[]).includes(value)
const available = (pc: PC) => !pc.dead && !pc.unconscious && integer(pc.hpMax, 1) && integer(pc.hpMarked) && pc.hpMarked < pc.hpMax

/** Domini della classe e quello preso con la multiclasse */
export function ritualDomains(pc: Pick<PC, 'classId' | 'multiclassDomain'>): RitualDomain[] {
  return [...new Set([...classInfo(pc.classId).domains, pc.multiclassDomain])].filter(isDomain)
}

/** Chi ha un Tratto da Incantatore lo usa sempre; gli altri scelgono un tratto della tradizione */
export function ritualTraitChoices(pc: Pick<PC, 'spellcastTrait' | 'multiclass'>, domain: RitualDomain): TraitKey[] {
  const spell = spellcastChoices(pc)
  return spell.length ? spell : [...RITUAL_TRADITIONS[domain].traits]
}

export const ritualDomainLabel = (domain: RitualDomain) => `${domainLabel(domain)} · ${RITUAL_TRADITIONS[domain].name}`

function knownShapeProblem(value: unknown): string | null {
  if (!object(value) || !text(value.id) || !text(value.pcId) || !text(value.name) || !text(value.intent) || !isDomain(value.domain) || !key(RITUAL_POWERS, value.power) || !TRAITS.includes(value.trait as TraitKey) || typeof value.catalyst !== 'string' || !key(RITUAL_ORIGINS, value.origin)) return t('Rituale conosciuto non valido: servono nome, Dominio, Potenza, intento, tratto e provenienza.')
  if (value.origin === 'creation' && !['minor', 'medium'].includes(value.power as string)) return t('Alla creazione del personaggio si conosce un rituale Minore o Medio.')
  return null
}

/** Il PG può celebrare il rituale adesso: Dominio posseduto e tratto coerente con la scheda attuale */
export function celebrantProblem(pc: PC, known: KnownRitual | undefined): string | null {
  if (!known) return t('Il celebrante deve conoscere il rituale.')
  const shape = knownShapeProblem(known)
  if (shape) return shape
  if (pc.id !== known.pcId) return t('Il rituale appartiene a un altro personaggio.')
  if (!ritualDomains(pc).includes(known.domain)) return t('{name} non ha il Dominio {domainLabel}: può studiare «{name2}» ma non celebrarlo.', { name: pc.name, domainLabel: domainLabel(known.domain), name2: known.name })
  if (!ritualTraitChoices(pc, known.domain).includes(known.trait)) return spellcastChoices(pc).length ? t('«{name}»: chi ha un Tratto da Incantatore lo usa sempre nel Tiro Rituale; aggiorna il tratto annotato.', { name: known.name }) : t('«{name}»: il tratto annotato non è fra quelli della tradizione {name2}.', { name: known.name, name2: RITUAL_TRADITIONS[known.domain].name })
  return null
}

function definitionProblem(value: unknown): string | null {
  if (!object(value)) return t('Definizione del rito non valida.')
  if (!text(value.knownId) || !text(value.leadId)) return t('Scegli il celebrante e il rituale che conosce.')
  if (['intent', 'targets', 'duration', 'failureA', 'failureB'].some((k) => !text(value[k]))) return t('Completa intento, bersagli, durata ed entrambe le catastrofi annunciate per il fallimento.')
  if (typeof value.preparations !== 'string' || typeof value.fearComplication !== 'string') return t('Preparativi e complicazione devono essere testo.')
  if (!key(RITUAL_AREAS, value.area)) return t('Area rituale non valida.')
  if (typeof value.inConflict !== 'boolean' || typeof value.threat !== 'string' || !integer(value.preparationDC, 1) || value.confirmed !== true) return t('Conferma intento e confini del rito, la scena e la Difficoltà dei preparativi.')
  if (value.retryOf !== undefined && !text(value.retryOf)) return t('Riferimento del tentativo precedente non valido.')
  if (value.newApproach !== undefined && typeof value.newApproach !== 'string') return t('Il cambiamento concreto nella finzione deve essere descritto.')
  return null
}

function rollProblem(roll: unknown): string | null {
  if (!object(roll) || !integer(roll.hope, 1) || !integer(roll.fear, 1) || !Number.isSafeInteger(roll.total) || !Number.isSafeInteger(roll.modifier) || !Number.isSafeInteger(roll.extra) || !Number.isSafeInteger(roll.advantageApplied) || !Array.isArray(roll.advantageDice) || !Array.from(roll.advantageDice).every((n) => integer(n, 1) && n <= 1000) || typeof roll.withHope !== 'boolean' || typeof roll.crit !== 'boolean' || (roll.success !== undefined && typeof roll.success !== 'boolean')) return t('Dadi dell’attivazione rituale non validi.')
  if ((roll.hopeSides !== undefined && ![12, 20].includes(roll.hopeSides as number)) || (roll.fearSides !== undefined && !integer(roll.fearSides, 1)) || roll.hope > (roll.hopeSides as number | undefined ?? 12) || roll.fear > (roll.fearSides as number | undefined ?? 12) || (roll.difficulty !== undefined && !integer(roll.difficulty, 1))) return t('Facce o Difficoltà del tiro rituale non valide.')
  return null
}

function pendingProblem(value: unknown): string | null {
  if (!object(value) || !text(value.id) || !text(value.leadId) || !strings(value.coIds) || typeof value.group !== 'boolean' || !integer(value.reactionDifficulty, 1) || !Array.isArray(value.rolls) || !text(value.paidSignature) || !strings(value.notes) || typeof value.catalystName !== 'string' || !integer(value.weight, 1) || !integer(value.stress, 1)) return t('Attivazione rituale pagata non valida.')
  const ids = [value.leadId, ...Array.from(value.coIds)]
  if (!ids.every(text) || !unique(ids) || (value.group && value.coIds.length === 0) || value.rolls.length !== (value.group ? ids.length : 1) || value.stress < ids.length) return t('Partecipanti o risultati dell’attivazione rituale non validi.')
  for (const roll of Array.from(value.rolls)) {
    const issue = rollProblem(roll)
    if (issue) return issue
  }
  return null
}

/** Non ripara né abilita dati importati: un modulo incoerente resta da correggere esplicitamente. */
export function ritualStateProblem(state: unknown): string | null {
  if (!object(state) || typeof state.enabled !== 'boolean' || !Array.isArray(state.known) || !Array.isArray(state.rites)) return t('Modulo Rituali di Dominio non valido: attivazione, rituali conosciuti e riti devono essere espliciti.')
  if (Array.from(state.known).some((entry) => knownShapeProblem(entry)) || !unique(state.known.map((entry) => object(entry) ? entry.id : undefined))) return t('Rituali conosciuti non validi o duplicati.')
  if (!unique(Array.from(state.rites).map((entry) => object(entry) ? entry.id : undefined))) return t('Identificatori dei riti duplicati.')
  for (const value of Array.from(state.rites)) {
    const issue = definitionProblem(value)
    if (issue) return issue
    const r = value as unknown as RitualRecord
    if (!text(r.id) || !text(r.name) || !isDomain(r.domain) || !key(RITUAL_POWERS, r.power) || !integer(r.createdAt) || !integer(r.progress) || !STATUSES.includes(r.status) || typeof r.consequencePending !== 'boolean' || !Array.isArray(r.preparationReceipts) || !Array.from(r.preparationReceipts).every((ts) => integer(ts) && ts > r.createdAt) || !unique(r.preparationReceipts) || !strings(r.notes)) return t('Stato, tempi o ricevute del rito non validi.')
    const steps = RITUAL_POWERS[r.power].steps
    if (r.progress > steps || (r.consequences !== null && (!integer(r.consequences) || r.consequences > steps)) || (r.consequencePending && r.consequences !== 0)) return t('Conti rituali non validi.')
    if (r.consequencePending && !['preparing', 'ready'].includes(r.status)) return t('L’evento delle conseguenze deve essere risolto prima dell’attivazione o dell’abbandono.')
    if ((!r.inConflict && (r.progress !== 0 || r.consequences !== null)) || (r.consequences !== null && !text(r.threat))) return t('I Conti richiedono conflitto e una minaccia dichiarata.')
    if ((r.status === 'preparing' && r.progress === 0) || (['ready', 'rolled', 'resolved'].includes(r.status) && r.progress !== 0)) return t('Avanzamento e fase del rito non coincidono.')
    if (r.status === 'rolled') {
      const paid = pendingProblem(r.pending)
      if (paid) return paid
      if (r.pending!.leadId !== r.leadId) return t('Il celebrante deve guidare l’attivazione.')
      if (r.resolution !== undefined) return t('Un rito da risolvere non può avere già un esito definitivo.')
    } else if (r.pending !== undefined) return t('Attivazione pagata presente in una fase rituale non valida.')
    if (r.status === 'resolved') {
      const resolution = r.resolution
      if (!object(resolution) || !OUTCOMES.includes(resolution.outcome as RitualOutcome) || !text(resolution.text) || typeof resolution.manualOrdinary !== 'boolean' || (resolution.failureChoice !== undefined && !['a', 'b'].includes(resolution.failureChoice as string)) || (String(resolution.outcome).startsWith('failure') && resolution.failureChoice === undefined)) return t('Esito definitivo del rito non valido.')
    } else if (r.resolution !== undefined) return t('Esito definitivo presente prima della risoluzione del rito.')
    if (r.retryOf !== undefined) {
      const prior = Array.from(state.rites).find((entry) => object(entry) && entry.id === r.retryOf) as RitualRecord | undefined
      if (!prior || prior.id === r.id || prior.status !== 'resolved' || typeof prior.resolution?.outcome !== 'string' || !prior.resolution.outcome.startsWith('failure') || !text(r.newApproach)) return t('Un nuovo tentativo richiede un rito fallito e un cambiamento concreto nella finzione.')
    }
  }
  return null
}

/** Aggiunge o aggiorna un rituale conosciuto. Un rituale di un Dominio non posseduto si può studiare, non celebrare. */
export function saveKnownRitual(state: RitualsState, pcs: PC[], known: KnownRitual): { state?: RitualsState; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('Attiva i Rituali di Dominio prima di annotare i rituali conosciuti.') }
  const shape = knownShapeProblem(known)
  if (shape) return { problem: shape }
  const matches = pcs.filter((p) => p.id === known.pcId)
  if (matches.length !== 1) return { problem: t('Scegli un solo PG valido per il rituale conosciuto.') }
  const pc = matches[0]
  if (ritualDomains(pc).includes(known.domain) && !ritualTraitChoices(pc, known.domain).includes(known.trait)) return { problem: celebrantProblem(pc, known) ?? t('Tratto non valido.') }
  const previous = state.known.find((k) => k.id === known.id)
  if (previous && previous.pcId !== known.pcId) return { problem: t('Un rituale conosciuto non passa da un PG all’altro: annotalo sul nuovo PG.') }
  const busy = previous && state.rites.some((r) => r.knownId === known.id && ['preparing', 'ready', 'rolled'].includes(r.status))
  if (busy && (previous.power !== known.power || previous.domain !== known.domain)) return { problem: t('Un rito in corso usa questo rituale: Dominio e Potenza restano fissi finché non è risolto o abbandonato.') }
  const copy: KnownRitual = { ...known, name: known.name.trim(), intent: known.intent.trim(), catalyst: known.catalyst.trim() }
  return { state: { ...state, known: previous ? state.known.map((k) => k.id === known.id ? copy : k) : [...state.known, copy] } }
}

export function forgetKnownRitual(state: RitualsState, id: string): { state?: RitualsState; note?: string; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  const known = state.known.find((k) => k.id === id)
  if (!known) return { problem: t('Rituale conosciuto non trovato.') }
  if (state.rites.some((r) => r.knownId === id && ['preparing', 'ready', 'rolled'].includes(r.status))) return { problem: t('Un rito in corso usa questo rituale: risolvilo o abbandonalo prima.') }
  return { state: { ...state, known: state.known.filter((k) => k.id !== id) }, note: t('«{name}» tolto dai rituali conosciuti; i riti già celebrati restano nel registro.', { name: known.name }) }
}

/** Peso, limite di canalizzazione e costo. Il Peso non si spende: decide limite e Stress. */
export function budgetRitual(lead: Pick<PC, 'level'>, rite: { power: RitualPower; area: RitualArea }, catalyst: boolean, coCount = 0, anchorLimit?: number): { plan?: RitualBudget; problem?: string } {
  if (!integer(lead.level, 1) || lead.level > 10 || typeof catalyst !== 'boolean' || !integer(coCount) || !key(RITUAL_POWERS, rite.power) || !key(RITUAL_AREAS, rite.area)) return { problem: t('Livello, Potenza, area, co-celebranti o catalizzatore non validi.') }
  if (anchorLimit !== undefined && !integer(anchorLimit, 1)) return { problem: t('Indica il Peso massimo autorizzato dall’Ancoraggio per questo rito.') }
  const power = RITUAL_POWERS[rite.power], baseWeight = power.weight * RITUAL_AREAS[rite.area].multiplier
  const weight = catalyst ? Math.ceil(baseWeight / 2) : baseWeight
  const tier = tierOfLevel(lead.level), tierLimit = CHANNEL_LIMITS[tier - 1], chorus = Math.min(MAX_CHORUS, coCount), limit = tierLimit + chorus
  const allowed = Math.max(limit, anchorLimit ?? limit)
  if (weight > allowed) return { problem: t('Peso {weight} oltre il limite di canalizzazione {limit} ({tierLimit} del Rango {tier}{chorus}): servono un catalizzatore, co-celebranti o un Ancoraggio autorizzato dal GM.', { weight, limit, tierLimit, tier, chorus: chorus ? t(' + Coro {chorus}', { chorus }) : '' }) }
  const stress = Math.max(1, Math.ceil(weight / 4))
  return { plan: { baseWeight, weight, tier, tierLimit, chorus, limit, stress, difficulty: power.difficulty, steps: power.steps, catalystUseful: catalyst && (stress < Math.max(1, Math.ceil(baseWeight / 4)) || baseWeight > allowed) } }
}

export function createRitual(state: RitualsState, pcs: PC[], definition: RitualDefinition, id: string, now: number): { state?: RitualsState; problem?: string } {
  const issue = ritualStateProblem(state) ?? definitionProblem(definition)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  if (!text(id) || state.rites.some((r) => r.id === id) || !integer(now)) return { problem: t('Identificatore o data del rito non validi.') }
  const matches = pcs.filter((p) => p.id === definition.leadId), lead = matches[0]
  if (matches.length !== 1 || !available(lead)) return { problem: t('Scegli un celebrante disponibile nel gruppo.') }
  const known = state.known.find((k) => k.id === definition.knownId && k.pcId === lead.id)
  const problem = celebrantProblem(lead, known)
  if (problem) return { problem }
  if (definition.retryOf !== undefined) {
    const old = state.rites.find((r) => r.id === definition.retryOf)
    if (!old || old.status !== 'resolved' || !old.resolution?.outcome.startsWith('failure') || !text(definition.newApproach)) return { problem: t('Dopo un fallimento serve un cambiamento concreto nella finzione: bersaglio, preparazione, catalizzatore, luogo, alleati o minaccia.') }
  }
  const steps = RITUAL_POWERS[known!.power].steps
  const rite: RitualRecord = { ...definition, id, name: known!.name, domain: known!.domain, power: known!.power, createdAt: now, progress: definition.inConflict ? steps : 0, consequences: definition.inConflict && text(definition.threat) ? steps : null, consequencePending: false, preparationReceipts: [], status: definition.inConflict ? 'preparing' : 'ready', notes: [] }
  return { state: { ...state, rites: [...state.rites, rite] } }
}

export function recordRitualPreparation(state: RitualsState, pcs: PC[], ritualId: string, lastRoll: LastRoll | null, confirmed: boolean, difficulty = 13): { state?: RitualsState; note?: string; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  const rite = state.rites.find((r) => r.id === ritualId)
  if (!rite || rite.status !== 'preparing' || rite.progress === 0) return { problem: t('Il rito non è in preparazione; completato il progresso serve una nuova azione per attivarlo.') }
  if (rite.consequencePending) return { problem: t('Risolvi prima l’evento del Conto di conseguenze esaurito.') }
  if (confirmed !== true || !integer(difficulty, 1)) return { problem: t('Conferma che il tiro risolto sia pertinente ai preparativi e indica la Difficoltà.') }
  if (!lastRoll || lastRoll.reaction !== false || !['crit', 'hope', 'fear'].includes(lastRoll.kind) || !Number.isSafeInteger(lastRoll.total) || !integer(lastRoll.hope, 1) || !integer(lastRoll.fear, 1) || lastRoll.hope > 20 || lastRoll.fear > 20 || !integer(lastRoll.ts) || lastRoll.ts <= rite.createdAt || rite.preparationReceipts.includes(lastRoll.ts)) return { problem: t('Serve un nuovo tiro azione già risolto dopo l’inizio del rito, non una reazione o un tiro già contato.') }
  const actors = pcs.filter((p) => p.name === lastRoll.who && available(p))
  if (actors.length !== 1 || pcs.filter((p) => p.id === actors[0]?.id).length !== 1) return { problem: t('Il tiro deve appartenere a un partecipante disponibile e identificabile nel gruppo.') }
  // Conti dinamici: critico 3/0, successo con Speranza 2/0, con Paura 1/1, fallimento con Speranza 0/2, con Paura 0/3
  const success = lastRoll.kind === 'crit' || lastRoll.total >= difficulty
  const progressTicks = lastRoll.kind === 'crit' ? 3 : success ? lastRoll.kind === 'hope' ? 2 : 1 : 0
  const consequenceTicks = lastRoll.kind === 'crit' || success && lastRoll.kind === 'hope' ? 0 : success ? 1 : lastRoll.kind === 'hope' ? 2 : 3
  const progress = Math.max(0, rite.progress - progressTicks), consequences = rite.consequences === null ? null : Math.max(0, rite.consequences - consequenceTicks)
  const consequencePending = rite.consequences !== null && rite.consequences > 0 && consequences === 0
  const note = t('{name}: preparazione di {name2}, progresso {progress}→{progress2}{consequences}{progress3}{consequencePending}. Risorse del tiro già risolte, nessun secondo premio.', { name: actors[0].name, name2: rite.name, progress: rite.progress, progress2: progress, consequences: rite.consequences === null ? '' : t(', conseguenze {consequences}→{consequences2}', { consequences: rite.consequences, consequences2: consequences }), progress3: progress === 0 ? t('; rito pronto, serve una nuova azione del celebrante per attivarlo') : '', consequencePending: consequencePending ? t('; accade l’evento annunciato: risolvilo prima di proseguire') : '' })
  return { state: { ...state, rites: state.rites.map((r) => r.id === ritualId ? { ...r, progress, consequences, consequencePending, preparationReceipts: [...r.preparationReceipts, lastRoll.ts], status: progress === 0 ? 'ready' : 'preparing', notes: [...r.notes, note] } : r) }, note }
}

/** L'evento non cancella il rito né il progresso; se la scena lo permette il Conto riparte con una nuova conseguenza. */
export function acknowledgeRitualConsequence(state: RitualsState, id: string, canContinue: boolean, newThreat?: string): { state?: RitualsState; note?: string; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  const rite = state.rites.find((r) => r.id === id)
  if (!rite || !['preparing', 'ready'].includes(rite.status) || !rite.consequencePending || typeof canContinue !== 'boolean' || (newThreat !== undefined && typeof newThreat !== 'string')) return { problem: t('Non c’è un evento di conseguenze da risolvere o la scelta non è valida.') }
  const threat = newThreat?.trim() ?? ''
  if (!canContinue && threat) return { problem: t('Un rito interrotto non apre un nuovo Conto di conseguenze.') }
  const note = t('{name}: evento delle conseguenze risolto; {canContinue}.', { name: rite.name, canContinue: canContinue ? threat ? t('il Conto riparte con una nuova conseguenza dichiarata') : t('il rito può continuare, senza cancellare il progresso') : t('l’evento rende impossibile continuare: rito abbandonato') })
  return { state: { ...state, rites: state.rites.map((r) => r.id === id ? { ...r, consequencePending: false, ...(threat ? { threat, consequences: RITUAL_POWERS[r.power].steps } : {}), status: canContinue ? r.status : 'abandoned', notes: [...r.notes, note] } : r) }, note }
}

export function abandonRitual(state: RitualsState, id: string): { state?: RitualsState; note?: string; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  const rite = state.rites.find((r) => r.id === id)
  if (!rite || !['preparing', 'ready'].includes(rite.status)) return { problem: t('Puoi abbandonare soltanto un rito non ancora attivato; un rito già pagato va risolto.') }
  const note = t('{name}: rito abbandonato prima del pagamento; ciò che è stato speso nelle azioni di preparazione resta speso.', { name: rite.name })
  return { state: { ...state, rites: state.rites.map((r) => r.id === id ? { ...r, status: 'abandoned', consequencePending: false, notes: [...r.notes, note] } : r) }, note }
}
