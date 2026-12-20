import type { Combat, LastRoll, PC } from '../types.ts'
import { classStage } from './classState.ts'
import { subclassOf } from './classAccess.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface ShadowCloudRequest {
  confirmed: boolean
  blockedEnemyIds: string[]
  visibilityConfirmed: boolean
}
export interface ShadowCloudResult { pc?: PC; problem?: string; note?: string }

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const identifier = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 160
const ids = (value: unknown): value is string[] => Array.isArray(value) && value.every(identifier) && new Set(value).size === value.length
function validCloud(value: unknown): value is NonNullable<PC['shadowCloud']> {
  return record(value) && identifier(value.rollId) && typeof value.active === 'boolean'
    && (value.combatId === null || identifier(value.combatId)) && ids(value.blockedEnemyIds)
    && (value.combatId !== null || value.blockedEnemyIds.length === 0)
}

/** Only the primary Nightwalker can acquire this specialization; aliases stay canonical. */
export function shadowCloudAvailable(pc: PC): boolean {
  if (!record(pc) || !identifier(pc.id) || pc.classId !== 'rogue' || typeof pc.subclass !== 'string'
    || pc.subclassStage !== undefined && !['foundation', 'specialization', 'mastery'].includes(pc.subclassStage)
    || pc.advancements !== undefined && (!Array.isArray(pc.advancements) || pc.advancements.some((entry) => !record(entry) || !identifier(entry.id)))) return false
  return subclassOf(pc, 'rogue') === 'Ombra Notturna' && classStage(pc, 'rogue') !== 'foundation'
}

/** Check capability before the native roll, rather than while recording its settled effect. */
export function shadowCloudCastProblem(pc: PC): string | null {
  if (!shadowCloudAvailable(pc)) return t('Nube di Tenebra richiede Ombra Notturna come classe principale e la Specializzazione o Maestria.')
  if (pc.dead !== false || pc.unconscious !== false || !Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1
    || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax || pc.beastform) return t('Il personaggio deve essere in grado di lanciare l’incantesimo.')
  return cursedActionProblem(pc)
}

/** Visibility is specific to the current combat and the GM-confirmed living target. */
export function shadowCloudCloaked(pc: PC, combat: Combat | null, targetId: string): boolean {
  return validCloud(pc.shadowCloud) && pc.shadowCloud.active && combat !== null && pc.shadowCloud.combatId === combat.id
    && pc.shadowCloud.blockedEnemyIds.includes(targetId) && combat.adversaries.some((enemy) => enemy.id === targetId && !enemy.defeated)
}

function scopeProblem(combat: Combat | null, request: ShadowCloudRequest): string | null {
  if (!record(request) || request.confirmed !== true || request.visibilityConfirmed !== true || !ids(request.blockedEnemyIds)) return t('Conferma area, linea di vista e avversari selezionati dal GM, senza riferimenti duplicati.')
  if (combat !== null && (!record(combat) || !identifier(combat.id) || !Array.isArray(combat.adversaries)
    || combat.adversaries.some((enemy) => !record(enemy) || !identifier(enemy.id) || typeof enemy.defeated !== 'boolean')
    || new Set(combat.adversaries.map((enemy) => enemy.id)).size !== combat.adversaries.length)) return t('Lo scontro corrente non è valido: riapri la procedura.')
  return request.blockedEnemyIds.some((id) => !combat?.adversaries.some((enemy) => enemy.id === id && !enemy.defeated))
    ? t('Un avversario selezionato non è più presente o è sconfitto.') : null
}

/** Uses an already settled native spell roll; visibility remains an explicit GM decision. */
export function applyShadowCloud(pc: PC, lastRoll: LastRoll | null, combat: Combat | null, request: ShadowCloudRequest): ShadowCloudResult {
  const fail = (problem: string): ShadowCloudResult => ({ problem })
  if (!record(pc) || !identifier(pc.id)) return fail(t('Personaggio non valido: nessuna nube applicata.'))
  if (pc.shadowCloud !== undefined && !validCloud(pc.shadowCloud)) return fail(t('La registrazione precedente della Nube di Tenebra non è valida. Correggila prima di applicarne un’altra.'))
  if (!shadowCloudAvailable(pc)) return fail(t('Nube di Tenebra richiede Ombra Notturna come classe principale e la Specializzazione o Maestria.'))
  if (!record(lastRoll) || !record(lastRoll.declaration)) return fail(t('Serve un tiro individuale dichiarato e già risolto dal pannello dadi.'))
  const declaration = lastRoll.declaration
  const metadata = declaration as unknown as Record<string, unknown>
  if (metadata.feature !== 'shadow-cloud' || !identifier(declaration.id) || declaration.pcId !== pc.id || declaration.trait !== 'finesse'
    || declaration.spell !== true || declaration.attack !== false || declaration.difficulty !== 15
    || declaration.resourcesApplied !== true || lastRoll.reaction !== false) return fail(t('Seleziona Nube di Tenebra prima del tiro: Incantesimo con Astuzia, Difficoltà 15, senza attacco o reazione, con risorse applicate per questo PG.'))
  // Old native declarations use d12. Explicit exceptions preserve the actual dice.
  const hopeSides = metadata.hopeSides ?? 12, fearSides = metadata.fearSides ?? 12
  const naturalKind = lastRoll.hope === lastRoll.fear ? 'crit' : lastRoll.hope > lastRoll.fear ? 'hope' : 'fear'
  const converted = metadata.kindConverted === true && naturalKind === 'fear' && lastRoll.kind === 'hope'
  if ((hopeSides !== 12 && hopeSides !== 20) || (fearSides !== 12 && fearSides !== 20)
    || !Number.isSafeInteger(lastRoll.hope) || lastRoll.hope < 1 || lastRoll.hope > hopeSides
    || !Number.isSafeInteger(lastRoll.fear) || lastRoll.fear < 1 || lastRoll.fear > fearSides
    || !Number.isSafeInteger(lastRoll.total)
    || metadata.kindConverted !== undefined && typeof metadata.kindConverted !== 'boolean'
    || metadata.kindConverted === true && !converted
    || lastRoll.kind !== naturalKind && !converted) return fail(t('I dadi o l’esito del tiro Incantesimo non sono validi.'))
  if (pc.shadowCloud?.rollId === declaration.id) return fail(t('Questo tiro ha già creato una Nube di Tenebra, anche se la nube è terminata.'))
  if (lastRoll.kind !== 'crit' && lastRoll.total < 15) return fail(t('Il tiro Incantesimo non è riuscito: nessuna nube creata.'))
  const invalidScope = scopeProblem(combat, request)
  if (invalidScope) return fail(invalidScope)
  return {
    pc: { ...pc, shadowCloud: { rollId: declaration.id, active: true, combatId: combat?.id ?? null, blockedEnemyIds: [...request.blockedEnemyIds] } },
    note: t('Nube di Tenebra creata dopo il tiro Incantesimo riuscito. Ammantato soltanto verso gli avversari per cui il GM ha confermato la linea di vista bloccata.'),
  }
}

/** GM correction after movement: changes geometry only, without another spell or reward. */
export function updateShadowCloudScope(pc: PC, combat: Combat | null, request: ShadowCloudRequest): ShadowCloudResult {
  if (!record(pc) || !identifier(pc.id) || !validCloud(pc.shadowCloud) || !pc.shadowCloud.active) return { problem: t('Serve una Nube di Tenebra attiva e valida. Una nube terminata non può essere riattivata cambiando la visibilità.') }
  const invalidScope = scopeProblem(combat, request)
  if (invalidScope) return { problem: invalidScope }
  return {
    pc: { ...pc, shadowCloud: { ...pc.shadowCloud, combatId: combat?.id ?? null, blockedEnemyIds: [...request.blockedEnemyIds] } },
    note: t('Visibilità della Nube di Tenebra aggiornata dal GM; nessun nuovo tiro, costo o beneficio.'),
  }
}

/** Ending the temporary area keeps its receipt and never requires another action or cost. */
export function endShadowCloud(pc: PC): ShadowCloudResult {
  if (!record(pc) || !validCloud(pc.shadowCloud)) return { problem: t('Nessuna registrazione valida della Nube di Tenebra da terminare.') }
  return { pc: pc.shadowCloud.active ? { ...pc, shadowCloud: { ...pc.shadowCloud, active: false } } : pc, note: t('Nube di Tenebra terminata; il tiro rimane registrato.') }
}
