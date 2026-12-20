import type { PC, PcCosts, PcResource } from '../types.ts'
import { painfulStress } from './armorProperties.ts'
import { applyArmorCostEvent } from './armorCostEvents.ts'
import { t } from '../i18n/i18n.ts'

export const resourcesOf = (pc: Pick<PC, 'resources'>): PcResource[] => Array.isArray(pc.resources) ? pc.resources : []

/** Un costo volontario non trabocca: tutto o niente. Non applica ancora gli effetti. */
export function spendPcCosts(pc: PC, costs: PcCosts, armorScore: number): { pc: PC; problem?: never } | { problem: string; pc?: never } {
  const hope = costs.hope ?? 0, armor = costs.armor ?? 0
  const resourceCosts = new Map(Object.entries(costs.resources ?? {}))
  const amounts = [hope, costs.stress ?? 0, armor, ...resourceCosts.values()]
  if (amounts.some((n) => !Number.isSafeInteger(n) || n < 0)) return { problem: t('Costo non valido.') }
  // Dolorose: ogni Casella Armatura segnata da chi indossa l'armatura costa anche uno Stress, chiunque ne benefici
  const painful = painfulStress(pc, armor), stress = (costs.stress ?? 0) + painful
  const validBalance = (value: number) => Number.isSafeInteger(value) && value >= 0
  if (hope > 0 && !validBalance(pc.hope)) return { problem: t('Riserva Speranza non valida: verifica la scheda.') }
  if (stress > 0 && (!validBalance(pc.stressMax) || !validBalance(pc.stressMarked))) return { problem: t('Traccia Stress non valida: verifica la scheda.') }
  if (armor > 0 && (!validBalance(armorScore) || !validBalance(pc.armorMarked))) return { problem: t('Traccia Armatura non valida: verifica la scheda.') }
  if (hope > 0 && hope > pc.hope) return { problem: t('Speranza insufficiente.') }
  if (stress > 0 && stress > pc.stressMax - pc.stressMarked) return { problem: painful ? t('Non ci sono abbastanza caselle Stress libere: l’armatura Dolorose chiede {painful} Stress per {painful2}.', { painful, painful2: painful === 1 ? t('la Casella Armatura') : t('le Caselle Armatura') }) : t('Non ci sono abbastanza caselle Stress libere.') }
  if (armor > 0 && armor > Math.max(0, armorScore - pc.armorMarked)) return { problem: t('Non ci sono abbastanza Caselle Armatura libere.') }
  const resources = resourcesOf(pc)
  for (const [id, amount] of resourceCosts) {
    const matches = resources.filter((r) => r.id === id), resource = matches[0]
    if (!resource) return { problem: t('Risorsa insufficiente: {id}.', { id }) }
    if (amount > 0 && (matches.length !== 1 || !validBalance(resource.current))) return { problem: t('Risorsa non valida: {name}. Verifica la scheda.', { name: resource.name }) }
    if (amount > 0 && resource.current < amount) return { problem: t('Risorsa insufficiente: {name}.', { name: resource.name }) }
  }
  // Non normalizzare riserve estranee alla spesa, nemmeno con aritmetica su zero.
  const next: PC = { ...pc,
    ...(hope > 0 ? { hope: pc.hope - hope } : {}),
    ...(stress > 0 ? { stressMarked: pc.stressMarked + stress } : {}),
    ...(armor > 0 ? { armorMarked: pc.armorMarked + armor } : {}),
    ...(Array.isArray(pc.resources) ? { resources: resources.map((r) => {
      const amount = resourceCosts.get(r.id) ?? 0
      return amount > 0 ? { ...r, current: r.current - amount } : { ...r }
    }) } : {}),
  }
  return applyArmorCostEvent(pc, next, { hopeSpent: hope, armorSlotsMarked: armor })
}

