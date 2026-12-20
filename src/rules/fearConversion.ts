import type { PC } from '../types.ts'
import { hasAncestryFeature } from './heritage.ts'
import { spendHfUse } from './hopeFearCosts.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { t } from '../i18n/i18n.ts'

export interface FearConversionChoice { kind: 'freed' | 'blessed'; ownerId: string }
export interface FearConversionOption { choice: FearConversionChoice; name: string; refresh: 'session' | 'longRest' }
const canAct = (pc: PC) => !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax
const resourceId = (kind: FearConversionChoice['kind']) => kind === 'freed' ? 'freeborne-hope' : 'blessed-aura'
const remaining = (pc: PC, kind: FearConversionChoice['kind']) => {
  const uses = pc.resources?.filter((r) => r.id === `hf:${resourceId(kind)}`) ?? []
  return uses.length === 0 || (uses.length === 1 && uses[0].max === 1 && uses[0].current === 1)
}
/** Riceve il solo gruppo in gioco: un assente non può prestare l'Aura. */
export function fearConversionOptions(party: PC[], actorId: string): FearConversionOption[] {
  const actor = party.find((p) => p.id === actorId)
  if (!actor || !canAct(actor)) return []
  const list: FearConversionOption[] = []
  if (actor.heritage?.community.mode !== 'custom' && canonicalHopeFearName(actor.community, 'community') === 'Affrancata' && remaining(actor, 'freed')) list.push({ choice: { kind: 'freed', ownerId: actor.id }, name: t('Senza Vincoli'), refresh: 'session' })
  for (const owner of party) if (owner.id !== actor.id && canAct(owner) && hasAncestryFeature(owner, 'Aetheris', 0) && remaining(owner, 'blessed')) list.push({ choice: { kind: 'blessed', ownerId: owner.id }, name: t('Aura Benedetta · {name}', { name: owner.name }), refresh: 'longRest' })
  return list
}
export function fearConversionProblem(party: PC[], actorId: string, choice: FearConversionChoice | null, confirmed: boolean): string | null {
  if (!choice) return null
  if (!confirmed) return t('Conferma il privilegio e, per Aura Benedetta, l’alleato entro distanza Ravvicinata.')
  if (!fearConversionOptions(party, actorId).some((o) => o.choice.kind === choice.kind && o.choice.ownerId === choice.ownerId)) return t('Conversione non disponibile: verifica origine, comunità, gruppo e ricarica.')
  return null
}
/** Il chiamante passa solo l'evento di conversione effettivamente prodotto dal tiro finale. */
export function consumeFearConversion(pcs: PC[], party: PC[], actorId: string, choice: FearConversionChoice, confirmed: boolean, used: boolean): { pcs?: PC[]; problem?: string; note?: string } {
  const problem = fearConversionProblem(party, actorId, choice, confirmed)
  if (problem) return { problem }
  if (!used) return { pcs }
  const option = fearConversionOptions(party, actorId).find((o) => o.choice.kind === choice.kind && o.choice.ownerId === choice.ownerId)!
  const owner = pcs.find((p) => p.id === choice.ownerId)
  if (!owner || !remaining(owner, choice.kind)) return { problem: t('Proprietario o utilizzo modificati: nessuna risorsa spesa.') }
  return { pcs: pcs.map((p) => p.id === owner.id ? spendHfUse(p, resourceId(choice.kind), option.name, option.refresh) : p), note: t('{name}: esito con Speranza, stesso totale e successo; un solo evento di tiro.', { name: option.name }) }
}
