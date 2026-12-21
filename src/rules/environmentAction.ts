import type { AdversaryInstance, AdversaryTemplate, Combat, Countdown, EnvironmentTemplate, PC, PcEffect } from '../types.ts'
import { tickCountdown } from './countdown.ts'
import { EXPIRY_LABEL, safeEffects, withEffects } from './effects.ts'
import { parseDice } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export interface EnvironmentActionState {
  fear: number
  pcs: PC[]
  countdowns: Countdown[]
  combat: Combat | null
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
}
export interface EnvironmentActionRequest {
  environmentId: string
  featureIndex: number
  confirmed: boolean
  /** Collegamenti scelti dal GM: il testo della caratteristica non viene interpretato. */
  links?: {
    countdown?: { id: string; ticks: number }
    effect?: { pcId: string; effect: PcEffect }
    adversary?: { templateId: string; instanceId: string }
  }
}
export type EnvironmentActionPatch = Pick<EnvironmentActionState, 'fear' | 'pcs' | 'countdowns' | 'combat'>
export interface EnvironmentActionResult { patch?: EnvironmentActionPatch; notes?: string[]; problem?: string }

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, limit = 160): value is string => typeof value === 'string' && !!value.trim() && value.length <= limit
const integer = (value: unknown, minimum = 0): value is number => Number.isSafeInteger(value) && (value as number) >= minimum
const uniqueIds = (values: unknown): values is { id: string }[] => Array.isArray(values) && values.every((value) => record(value) && text(value.id)) && new Set(values.map((value) => value.id)).size === values.length
const traits = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']
const modifiers = ['proficiency', 'evasion', 'armorScore', 'major', 'severe', 'attack', 'damage']
const boundedModifier = (value: unknown) => integer(value, -20) && value <= 20

/** Non corregge silenziosamente un effetto non valido mentre ne paga il costo. */
function validEffect(effect: unknown): effect is PcEffect {
  if (!record(effect) || !text(effect.id) || !text(effect.name, 120) || !text(effect.source, 120)
    || !Object.hasOwn(EXPIRY_LABEL, String(effect.expires)) || !Array.isArray(effect.conditions)
    || effect.conditions.some((condition) => !['hidden', 'restrained', 'vulnerable'].includes(condition))
    || new Set(effect.conditions).size !== effect.conditions.length
    || effect.cardId !== undefined && !text(effect.cardId)
    || effect.restMoves !== undefined && (!integer(effect.restMoves, 1) || effect.restMoves > 4)) return false
  if (effect.modifiers === undefined) return true
  const values = effect.modifiers
  if (!record(values) || Object.keys(values).some((key) => ![...modifiers, 'traits'].includes(key))
    || modifiers.some((key) => values[key] !== undefined && !boundedModifier(values[key]))) return false
  return values.traits === undefined || record(values.traits) && Object.entries(values.traits).every(([key, value]) => traits.includes(key) && boundedModifier(value))
}

function validCountdown(countdown: Countdown): boolean {
  return integer(countdown.start) && integer(countdown.current) && integer(countdown.triggeredTimes)
    && ['standard', 'loop', 'increasing', 'decreasing'].includes(countdown.mode)
    && ['normal', 'progress', 'consequence'].includes(countdown.kind)
    && (countdown.paused === undefined || typeof countdown.paused === 'boolean')
}

function validTemplate(template: AdversaryTemplate): boolean {
  const damage = typeof template.damage === 'string' ? parseDice(template.damage) : null
  const attackDice = template.atkDice === undefined ? undefined : typeof template.atkDice === 'string' ? parseDice(template.atkDice) : null
  return text(template.name) && integer(template.tier, 1) && template.tier <= 4
    && ['Bruiser', 'Horde', 'Leader', 'Minion', 'Ranged', 'Skulk', 'Social', 'Solo', 'Standard', 'Support'].includes(template.type)
    && integer(template.hp, 1) && integer(template.stress) && integer(template.difficulty, 1) && Number.isSafeInteger(template.atk)
    && (template.major === null || integer(template.major)) && (template.severe === null || integer(template.severe))
    && (template.major === null || template.severe === null || template.major <= template.severe)
    && text(template.attackName) && text(template.range) && text(template.damageType)
    && !!damage && Number.isSafeInteger(damage.modifier) && damage.dice.every((die) => Math.abs(die.count) <= 100 && die.sides <= 1000)
    && (attackDice === undefined || !!attackDice && Number.isSafeInteger(attackDice.modifier) && attackDice.dice.every((die) => Math.abs(die.count) <= 100 && die.sides <= 1000))
    && typeof template.description === 'string' && typeof template.motives === 'string' && ['custom', 'import'].includes(template.source)
    && Array.isArray(template.features) && template.features.every((feature) => record(feature) && text(feature.name) && ['Passive', 'Action', 'Reaction'].includes(feature.kind) && typeof feature.text === 'string')
    && Array.isArray(template.experiences) && template.experiences.every((experience) => record(experience) && text(experience.name) && Number.isSafeInteger(experience.bonus))
}

/** Prepara una sola pubblicazione: tutte le conseguenze sono convalidate prima della spesa. */
export function resolveEnvironmentAction(state: EnvironmentActionState, request: EnvironmentActionRequest): EnvironmentActionResult {
  const fail = (problem: string): EnvironmentActionResult => ({ problem })
  if (!record(state) || !integer(state.fear) || state.fear > 12 || !uniqueIds(state.pcs) || !uniqueIds(state.countdowns)
    || !uniqueIds(state.environments) || !uniqueIds(state.adversaries)) return fail(t('Stato ambientale non valido o identificativi duplicati: nessuna Paura spesa.'))
  if (!record(request) || request.confirmed !== true || !text(request.environmentId) || !integer(request.featureIndex)) return fail(t('Conferma la caratteristica, il suo innesco e i collegamenti scelti.'))
  const environment = state.environments.find((entry) => entry.id === request.environmentId)
  const feature = Array.isArray(environment?.features) ? environment.features[request.featureIndex] : undefined
  if (!feature || !record(feature) || !['Action', 'Reaction'].includes(feature.kind)) return fail(t('La caratteristica ambientale non è più disponibile o è una passiva.'))
  const cost = feature.fearCost === undefined ? 0 : feature.fearCost
  if (!integer(cost) || cost > 12 || feature.stressCost !== undefined && (!integer(feature.stressCost) || feature.stressCost > 0)) return fail(t('Costo ambientale non valido: la riserva ambientale può pagare soltanto Paura.'))
  if (cost > state.fear) return fail(t('Paura insufficiente: nessuna conseguenza applicata.'))
  const links = request.links === undefined ? {} : request.links
  if (!record(links) || Object.keys(links).some((key) => !['countdown', 'effect', 'adversary'].includes(key))) return fail(t('Collegamenti ambientali non validi.'))
  const countdownLink = links.countdown, effectLink = links.effect, adversaryLink = links.adversary
  let countdown: Countdown | undefined, effect: PcEffect | undefined, instance: AdversaryInstance | undefined
  const notes = [cost ? t('Mossa ambientale: {cost} Paura spesa.', { cost }) : t('Mossa ambientale senza costo in Paura.')]
  if (countdownLink !== undefined) {
    if (!record(countdownLink) || !text(countdownLink.id) || !Number.isSafeInteger(countdownLink.ticks)) return fail(t('Conto o avanzamento ambientale non valido.'))
    const current = state.countdowns.find((entry) => entry.id === countdownLink.id)
    if (!current || !validCountdown(current)) return fail(t('Il conto collegato non è più disponibile o non è valido.'))
    const ticked = tickCountdown(current, countdownLink.ticks)
    if (!validCountdown(ticked.countdown)) return fail(t('L’avanzamento supera i valori sicuri del conto: nessuna Paura spesa.'))
    countdown = ticked.countdown
    notes.push(current.paused ? t('Il conto collegato resta in pausa.') : t('Conto ambientale: avanzamento {ticks}{triggered}.', { ticks: countdownLink.ticks, triggered: ticked.triggered ? t(', innesco raggiunto') : '' }))
  }
  if (effectLink !== undefined) {
    if (!record(effectLink) || !text(effectLink.pcId) || !validEffect(effectLink.effect)) return fail(t('Destinatario o effetto ambientale non valido.'))
    const target = state.pcs.find((entry) => entry.id === effectLink.pcId)
    if (!target || target.dead || target.effects !== undefined && !uniqueIds(target.effects)) return fail(t('Il destinatario dell’effetto non è più disponibile o ha effetti non validi.'))
    if (target.effects?.some((entry) => !entry || entry.id === effectLink.effect.id)) return fail(t('Identificativo dell’effetto già usato: conserva le fonti precedenti e scegli un nuovo effetto.'))
    effect = safeEffects([effectLink.effect])[0]
    notes.push(t('Effetto ambientale applicato a {name}.', { name: target.name }))
  }
  if (adversaryLink !== undefined) {
    if (!record(adversaryLink) || !text(adversaryLink.templateId) || !text(adversaryLink.instanceId)) return fail(t('Collegamento dell’avversario non valido.'))
    const combat = state.combat, template = state.adversaries.find((entry) => entry.id === adversaryLink.templateId)
    if (!combat || !record(combat) || !text(combat.id) || !uniqueIds(combat.adversaries)) return fail(t('Serve uno scontro corrente valido per aggiungere l’avversario.'))
    if (!template || !validTemplate(template)) return fail(t('Il modello dell’avversario non è più disponibile o non è valido.'))
    if (combat.adversaries.some((entry) => entry.id === adversaryLink.instanceId) || state.pcs.some((entry) => entry.id === adversaryLink.instanceId)) return fail(t('L’identificativo della nuova istanza è già usato nello scontro o da un PG.'))
    let snapshot: AdversaryTemplate
    try { snapshot = structuredClone(template) } catch { return fail(t('Il modello dell’avversario contiene dati non copiabili.')) }
    instance = { id: adversaryLink.instanceId, label: snapshot.name, template: snapshot, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }
    notes.push(t('Un avversario collegato entra nello scontro corrente.'))
  }
  return { patch: {
    fear: state.fear - cost,
    pcs: effect && effectLink ? state.pcs.map((pc) => pc.id === effectLink.pcId ? withEffects(pc, [effect!]) : pc) : state.pcs,
    countdowns: countdown ? state.countdowns.map((entry) => entry.id === countdown!.id ? countdown! : entry) : state.countdowns,
    combat: instance ? { ...state.combat!, adversaries: [...state.combat!.adversaries, instance] } : state.combat,
  }, notes }
}
