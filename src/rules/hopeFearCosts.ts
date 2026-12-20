import type { PC, PcCosts, PcResource } from '../types.ts'
import { spendPcCosts } from './effects.ts'
import { hfOf } from './hopeFear.ts'
import { t } from '../i18n/i18n.ts'

export type HfCosts = PcCosts & { focus?: number; favor?: number }
/** Il chiamante verifica la fonte; questa funzione paga tutto o niente, senza RNG. */
export function spendHfCosts(pc: PC, costs: HfCosts, armorScore: number): { pc?: PC; problem?: string } {
  const h = hfOf(pc), focus = costs.focus ?? 0, favor = costs.favor ?? 0
  if ([focus, favor].some((n) => !Number.isSafeInteger(n) || n < 0)) return { problem: t('Costo Focus/Favore non valido.') }
  if ((focus && (!Number.isSafeInteger(h.focus) || h.focus < 0)) || (favor && (!Number.isSafeInteger(h.favor) || h.favor < 0))) return { problem: t('Riserva Focus/Favore non valida: verifica la scheda.') }
  if (focus > h.focus || favor > h.favor) return { problem: focus > h.focus ? t('Focus insufficiente.') : t('Favore insufficiente.') }
  const result = spendPcCosts(pc, costs, armorScore)
  if (!result.pc) return result
  return { pc: focus || favor ? { ...result.pc, hf: { ...result.pc.hf, ...(focus ? { focus: h.focus - focus } : {}), ...(favor ? { favor: h.favor - favor } : {}) } } : result.pc }
}
export const hfUseAvailable = (pc: PC, id: string) => (pc.resources?.find((r) => r.id === `hf:${id}`)?.current ?? 1) > 0
export function spendHfUse(pc: PC, id: string, name: string, refresh: PcResource['refresh']): PC {
  return { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== `hf:${id}`), { id: `hf:${id}`, name, source: 'Hope & Fear', max: 1, current: 0, refresh }] }
}
