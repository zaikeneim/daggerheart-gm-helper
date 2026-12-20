import type { AdversaryInstance, AdversaryPool, AdversaryTemplate, Combat, Feature } from '../types.ts'
import { parseDice } from './dice.ts'
import { RANGE_IT } from './constants.ts'

export type PoolMove = { kind: 'create'; id: string; name: string; memberIds: string[] } | { kind: 'adjust'; id: string; delta: number } | { kind: 'members'; id: string; memberIds: string[] } | { kind: 'remove'; id: string; confirmed: boolean }
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('it')
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 10000
export function resolvePoolMove(combat: Combat, move: PoolMove): { combat?: Combat; note?: string; problem?: string } {
  const pools = combat.pools ?? [], pool = pools.find((p) => p.id === move.id)
  const fail = (problem: string) => ({ problem })
  if (move.kind !== 'create' && !pool) return fail('Accumulo non disponibile.')
  const ids = 'memberIds' in move ? move.memberIds : []
  if ('memberIds' in move && (!ids.length || new Set(ids).size !== ids.length || ids.some((id) => !combat.adversaries.some((a) => a.id === id)))) return fail('Scegli almeno un avversario presente, senza doppioni.')
  let next: AdversaryPool[] = pools
  if (move.kind === 'create') {
    if (!move.id.trim() || !move.name.trim() || move.name.length > 100 || pools.some((p) => p.id === move.id || fold(p.name) === fold(move.name))) return fail('Nome univoco e identificativo richiesti per l’accumulo.')
    next = [...pools, { id: move.id, name: move.name.trim(), value: 0, memberIds: [...ids] }]
  }
  if (move.kind === 'adjust') {
    if (!Number.isSafeInteger(move.delta) || !natural(pool!.value + move.delta)) return fail('Il numero di gettoni non può diventare negativo o non intero.')
    next = pools.map((p) => p.id === move.id ? { ...p, value: p.value + move.delta } : p)
  }
  if (move.kind === 'members') next = pools.map((p) => p.id === move.id ? { ...p, memberIds: [...ids] } : p)
  if (move.kind === 'remove') { if (!move.confirmed) return fail('Conferma la rimozione dell’accumulo.'); next = pools.filter((p) => p.id !== move.id) }
  return { combat: { ...combat, pools: next }, note: `Accumulo ${'name' in move ? move.name.trim() : pool!.name}: ${move.kind === 'create' ? 'creato vuoto' : move.kind === 'adjust' ? `${move.delta > 0 ? '+' : ''}${move.delta} gettoni → ${pool!.value + move.delta}` : move.kind === 'members' ? 'partecipanti aggiornati' : 'rimosso'}` }
}

export interface AdversaryEvolution {
  healHp: number
  clearStress: number
  template?: AdversaryTemplate
  attack?: Pick<AdversaryTemplate, 'atk' | 'damage' | 'damageType' | 'range'>
}
export const evolutionFeature = (feature: Feature) => /\b(?:evoluzione|evolution)\b/i.test(feature.name)
export function evolutionProblem(actor: AdversaryInstance, evolution: AdversaryEvolution, confirmed: boolean): string | undefined {
  if (!confirmed || actor.evolutionUsed) return 'Conferma l’innesco; l’Evoluzione può avvenire solo una volta per scena.'
  if (!natural(evolution.healHp) || !natural(evolution.clearStress)) return 'Recuperi non validi.'
  const t = evolution.template
  if (t && (!t.id || !t.name || !natural(t.hp) || t.hp < 1 || !natural(t.stress) || !Number.isFinite(t.difficulty) || !Array.isArray(t.features) || !Array.isArray(t.experiences))) return 'Modello della nuova forma non valido.'
  const attack = evolution.attack ?? t
  if (attack && (!Number.isSafeInteger(attack.atk) || Math.abs(attack.atk) > 100 || !parseDice(attack.damage) || !Object.hasOwn(RANGE_IT, attack.range) || !['phy', 'mag', 'phy/mag'].includes(attack.damageType))) return 'Attacco della nuova forma non valido.'
}
export function applyEvolution(actor: AdversaryInstance, evolution: AdversaryEvolution): AdversaryInstance {
  const template = { ...(evolution.template ?? actor.template), ...evolution.attack }
  const hpMarked = Math.min(template.hp, Math.max(0, actor.hpMarked - evolution.healHp)), stressMarked = Math.min(template.stress, Math.max(0, actor.stressMarked - evolution.clearStress))
  return { ...actor, template, hpMarked, stressMarked, defeated: hpMarked >= template.hp, evolutionUsed: true }
}
export function resetAdversaryScene(combat: Combat): Combat {
  return { ...combat, ...(combat.pools ? { pools: combat.pools.map((p) => ({ ...p, value: 0 })) } : {}), adversaries: combat.adversaries.map((a) => {
    const marks = a.marks?.filter((m) => m.kind !== 'blighted' && m.kind !== 'reactionPoison')
    return a.evolutionUsed || a.weredragonFinale || marks?.length !== a.marks?.length ? { ...a, evolutionUsed: false, weredragonFinale: false, marks } : a
  }) }
}
