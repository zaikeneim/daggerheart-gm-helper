import type { PC, PcEvent, PcResource } from '../types.ts'
import { armorProperty } from './armorProperties.ts'
import { MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { nauseated } from './terraIds.ts'
import { t } from '../i18n/i18n.ts'

export const SHINING_PENDING = 'hf-equipment:shining-pending'
const SHINING_USE = 'hf-equipment:shining'
const natural = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

function validResources(value: unknown): value is PcResource[] {
  return Array.isArray(value) && value.length <= 100 && value.every((resource) => object(resource)
    && typeof resource.id === 'string' && !!resource.id.trim() && resource.id.length <= 2048
    && typeof resource.name === 'string' && typeof resource.source === 'string'
    && natural(resource.max) && natural(resource.current) && resource.current <= resource.max
    && typeof resource.refresh === 'string' && ['manual', 'scene', 'rest', 'longRest', 'session'].includes(resource.refresh))
    && new Set(value.map((resource) => resource.id)).size === value.length
}

/** Conseguenze di un costo già valido: l'evento esplicito non viene dedotto dalle correzioni della scheda. */
export function applyArmorCostEvent(before: PC, after: PC, event: { hopeSpent?: number; armorSlotsMarked?: number }): { pc: PC; problem?: never } | { problem: string; pc?: never } {
  const property = armorProperty(before.armor)
  if (property === 'divine') {
    const marked = event.armorSlotsMarked ?? 0
    if (!natural(marked)) return { problem: t('Divina: numero di Caselle Armatura segnate non valido.') }
    if (!marked) return { pc: after }
    if (!natural(before.armorMarked) || !natural(after.armorMarked) || after.armorMarked - before.armorMarked !== marked) return { problem: t('Divina: conferma soltanto le Caselle Armatura effettivamente segnate.') }
    if (nauseated(after)) return { pc: after }
    if (!natural(after.hope) || !natural(after.scars)) return { problem: t('Divina: riserva Speranza o Cicatrici non valide.') }
    let maximum: number
    try { maximum = Math.max(0, MAX_HOPE - after.scars) + companionHopeBonus(after) }
    catch { return { problem: t('Divina: impossibile verificare il limite di Speranza del compagno.') } }
    if (!natural(maximum) || after.hope > maximum) return { problem: t('Divina: riserva Speranza oltre il limite della scheda.') }
    const hope = Math.min(maximum, after.hope + marked)
    return { pc: hope === after.hope ? after : { ...after, hope } }
  }
  if (property !== 'shining') return { pc: after }
  const spent = event.hopeSpent ?? 0
  if (!natural(spent)) return { problem: t('Risplendente: quantità di Speranza spesa non valida.') }
  if (!spent) return { pc: after }
  if (!natural(before.hope) || !natural(after.hope) || before.hope - after.hope !== spent) return { problem: t('Risplendente: conferma soltanto la Speranza effettivamente spesa.') }
  if (!natural(before.armorMarked)) return { problem: t('Risplendente: Caselle Armatura segnate non valide.') }
  if (!before.armorMarked) return { pc: after }
  const resources = after.resources === undefined ? [] : after.resources
  if (!validResources(resources)) return { problem: t('Risplendente: risorse della scheda non valide o duplicate.') }
  const use = resources.find((resource) => resource.id === SHINING_USE)
  if (use && (use.max !== 1 || use.refresh !== 'scene')) return { problem: t('Risplendente: utilizzo della scena non valido.') }
  if (use?.current === 0) return { pc: after }
  const pending = resources.find((resource) => resource.id === SHINING_PENDING)
  if (pending && (pending.max !== 1 || pending.refresh !== 'manual')) return { problem: t('Risplendente: scelta in attesa non valida.') }
  if (pending?.current === 1) return { pc: after }
  if (!pending && resources.length >= 100) return { problem: t('Risplendente: non c’è spazio per conservare la scelta facoltativa.') }
  const source = before.armor?.name
  if (typeof source !== 'string' || !source.trim()) return { problem: t('Risplendente: fonte dell’armatura non valida.') }
  const choice: PcResource = { id: SHINING_PENDING, name: t('Risplendente: riparazione facoltativa disponibile'), source, max: 1, current: 1, refresh: 'manual' }
  return { pc: { ...after, resources: pending ? resources.map((resource) => resource.id === SHINING_PENDING ? choice : resource) : [...resources, choice] } }
}

/** La scelta non usata termina con la scena o un riposo; le altre risorse restano del loro proprietario. */
export function clearArmorCostEvents(pc: PC, event: PcEvent): PC {
  if (!['scene', 'shortRest', 'longRest'].includes(event) || !Array.isArray(pc.resources)) return pc
  const resources = pc.resources.filter((resource) => resource?.id !== SHINING_PENDING)
  return resources.length === pc.resources.length ? pc : { ...pc, resources }
}
