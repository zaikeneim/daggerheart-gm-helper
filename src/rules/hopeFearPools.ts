import type { PC, PcExpansion } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { t } from '../i18n/i18n.ts'

export type HfPoolId = 'toxins' | 'talisman'
const POOLS = [
  { id: 'toxins', label: t('Tossine'), classId: 'assassin', subclass: 'Gilda degli Avvelenatori', field: 'toxins', clearsOn: 'long' },
  { id: 'talisman', label: t('Talismano'), classId: 'witch', subclass: 'Strega Liminale', field: 'talismanTokens', clearsOn: 'short' },
] as const
/** Ordine di presentazione: primaria prima. Non determina il proprietario del salvataggio storico. */
export function hfPools(pc: PC) {
  return POOLS.filter((p) => subclassOf(pc, p.classId) === p.subclass).sort((a, b) => a.classId === pc.classId ? -1 : b.classId === pc.classId ? 1 : 0)
}
// La vecchia interfaccia dava precedenza agli Avvelenatori anche dalla multiclasse.
const legacyPool = (pc: PC) => POOLS.find((p) => subclassOf(pc, p.classId) === p.subclass)?.id
export function hfPoolValue(pc: PC, id: HfPoolId): number {
  const pools = hfPools(pc), info = pools.find((p) => p.id === id)
  if (!info) return 0
  const value = pc.hf?.[info.field] ?? (legacyPool(pc) === id ? pc.hf?.subclassTokens : 0) ?? 0
  return Number.isSafeInteger(value) && value >= 0 ? value : 0
}
/** Mantiene il campo storico solo per il suo proprietario, per le copie precedenti dell'app. */
export function hfPoolPatch(pc: PC, id: HfPoolId, value: number): Partial<PcExpansion> {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(t('Numero di gettoni non valido.'))
  const field = POOLS.find((p) => p.id === id)!.field
  return { [field]: value, ...(legacyPool(pc) === id ? { subclassTokens: value } : {}) }
}
