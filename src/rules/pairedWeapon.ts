import type { PC } from '../types.ts'
import { tierOfLevel } from './constants.ts'
import { ignoresBurden } from './coreBonuses.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim()
const integer = (value: unknown, min: number) => Number.isSafeInteger(value) && Number(value) >= min

/** Proprietà verificata, non nome dell'arma o bonus dedotto dal suo rango. */
function propertyBonus(feature: string, level: number): number | null {
  const normalized = feature.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  const fixed = normalized.match(/^(?:Accoppiata|Accoppiato):\s*\+([2-5]) al danno dell'arma primaria contro (?:i )?bersagli entro distanza di Mischia\.?$/i)
    ?? normalized.match(/^Paired:\s*\+([2-5]) to primary weapon damage to targets within Melee range\.?$/i)
  if (fixed) return Number(fixed[1])
  if (/^Accoppiato:\s*Ottenete un bonus pari a 1\s*\+\s*il vostro rango al danno dell'arma primaria contro i bersagli entro distanza di Mischia\.?$/i.test(normalized)) return 1 + tierOfLevel(level)
  return null
}

/** Il risultato si somma una sola volta al danno primario; non modifica statistiche o dadi. */
export function preparePairedWeapon(pc: PC, primaryId: string, meleeConfirmed: boolean): { bonus: number; problem?: string } {
  const fail = (problem: string) => ({ bonus: 0, problem })
  if (typeof meleeConfirmed !== 'boolean') return fail(t('Conferma della distanza di Mischia non valida.'))
  if (!meleeConfirmed) return { bonus: 0 }
  if (!pc || typeof pc !== 'object' || Array.isArray(pc) || typeof pc.dead !== 'boolean' || typeof pc.unconscious !== 'boolean' || pc.dead || pc.unconscious || !integer(pc.hpMax, 1) || !integer(pc.hpMarked, 0) || pc.hpMarked >= pc.hpMax) return fail(t('Il PG non è disponibile per usare Accoppiato.'))
  if (!integer(pc.level, 1) || pc.level > 10) return fail(t('Livello del PG non valido per Accoppiato.'))
  if (pc.beastform !== undefined && pc.beastform !== null) return fail(t('Accoppiato non è disponibile in Forma Bestiale.'))
  if (pc.hf !== undefined && (!pc.hf || typeof pc.hf !== 'object' || Array.isArray(pc.hf))) return fail(t('Stato del PG non valido: verifica le maledizioni prima di agire.'))
  const blocked = cursedActionProblem(pc)
  if (blocked) return fail(blocked)
  const primary = pc.primaryWeapon, secondary = pc.secondaryWeapon
  if (!text(primaryId) || !primary || typeof primary !== 'object' || !secondary || typeof secondary !== 'object' || !text(primary.id) || primary.id !== primaryId || primary.category !== 'primary' || ![1, 2].includes(primary.burden) || !text(secondary.id) || secondary.category !== 'secondary' || secondary.burden !== 1 || typeof secondary.feature !== 'string') return fail(t('Accoppiato richiede la primaria scelta equipaggiata e una secondaria a una mano con proprietà riconosciuta.'))
  if (!Array.isArray(pc.inventoryWeapons) || pc.inventoryWeapons.some((w) => !w || typeof w !== 'object' || !text(w.id))) return fail(t('Inventario delle armi non valido: verifica gli identificatori prima di usare Accoppiato.'))
  const ids = [primary.id, secondary.id, ...pc.inventoryWeapons.map((w) => w.id)]
  if (new Set(ids).size !== ids.length) return fail(t('Le armi equipaggiate e nello zaino devono avere identificatori distinti.'))
  if (!text(pc.classId) || pc.multiclass !== undefined && (!pc.multiclass || typeof pc.multiclass !== 'object' || Array.isArray(pc.multiclass) || !text(pc.multiclass.classId))) return fail(t('Classi del PG non valide: verifica la deroga di impugnatura.'))
  if (primary.burden + secondary.burden > 2 && !ignoresBurden(pc)) return fail(t('La primaria e la secondaria non possono essere impugnate insieme.'))
  const bonus = propertyBonus(secondary.feature, pc.level)
  return bonus === null ? fail(t('La proprietà Accoppiato della secondaria è assente o non interpretabile: verifica formula, bonus e distanza prima di applicarla.')) : { bonus }
}

export function pairedWeaponAvailable(pc: PC): boolean {
  return preparePairedWeapon(pc, pc?.primaryWeapon?.id ?? '', true).bonus > 0
}
