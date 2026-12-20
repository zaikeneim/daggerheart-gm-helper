import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { withAdversaryEffect } from './adversaryEffects.ts'
import { rollDie, type Rng } from './dice.ts'
import { markStress, resolveDamage } from './damage.ts'
import { withEffects } from './effects.ts'
import { pcStats } from './equipment.ts'
import { spendPcCosts } from './pcCosts.ts'

/**
 * Terranamante: un avversario segna 1 Stress per un effetto legato all'habitat della sua posizione.
 * Dati e procedura in parole proprie; habitat, portata, reazioni e colpi sono confermati dal GM.
 */
export type TerraSpell = 'heat' | 'growth' | 'wind' | 'ice' | 'poison' | 'stone' | 'water'
export const TERRA_SPELLS: Record<TerraSpell, { name: string; habitats: string; die?: number; type?: 'phy' | 'mag'; direct?: boolean; roll: 'reaction' | 'attack' | 'none'; reaction?: string; range: string }> = {
  heat: { name: t('Calore'), habitats: t('Deserto, Saline, Vulcano'), die: 6, type: 'mag', direct: true, roll: 'reaction', reaction: 'Istinto', range: 'Prossima' },
  growth: { name: t('Crescita Rigogliosa'), habitats: t('Foresta, Giungla'), die: 8, type: 'phy', roll: 'reaction', reaction: 'Agilità', range: 'Ravvicinata' },
  wind: { name: t('Vento'), habitats: t('Scogliere, Pianure, Steppa'), die: 8, type: 'mag', roll: 'reaction', reaction: 'Forza', range: 'Ravvicinata' },
  ice: { name: t('Ghiaccio'), habitats: t('Alpino, Ghiacciaio, Tundra'), die: 10, type: 'mag', roll: 'attack', range: 'Ravvicinata, di fronte' },
  poison: { name: t('Veleno'), habitats: t('Brughiera, Palude, Zone umide'), die: 6, type: 'mag', direct: true, roll: 'reaction', reaction: 'Forza', range: 'Ravvicinata' },
  stone: { name: t('Pietra'), habitats: t('Canyon, Montagna, Terre Desolate'), roll: 'none', range: 'sé stesso' },
  water: { name: t('Acqua'), habitats: t('Terre Fluviali, Mare'), roll: 'attack', range: 'Prossima' },
}
export { FROZEN, GROWTH, NAUSEA, STONE, TERRA, terraThresholdBonus, nauseated, WIND } from './terraIds.ts'
import { FROZEN, GROWTH, NAUSEA, STONE, WIND, nauseated } from './terraIds.ts'
import { t } from '../i18n/i18n.ts'
const tierOf = (a: AdversaryInstance) => Math.min(4, Math.max(1, Number.isSafeInteger(a.template.tier) ? a.template.tier : 1))

export const isTerranamancer = (a: AdversaryInstance) => a.template.features.some((f) => /^(terranamante|terramancer)\b/i.test(f.name.trim()))
/** Vento: gli attacchi contro l'avversario hanno svantaggio finché non subisce danni. */
export const terraWindDisadvantage = (a: AdversaryInstance | undefined) => a?.effects?.some((e) => e.id.startsWith(WIND)) ? 1 : 0
/** Dopo un danno all'avversario: il Vento cade con qualsiasi danno, la Pietra con un danno Grave. */
export function afterTerraDamage(a: AdversaryInstance, hp: number, severe: boolean): AdversaryInstance {
  if (hp <= 0 || !a.effects?.some((e) => e.id.startsWith(WIND) || severe && e.id.startsWith(STONE))) return a
  return { ...a, effects: a.effects.filter((e) => !e.id.startsWith(WIND) && !(severe && e.id.startsWith(STONE))) }
}

export function clearNauseaOnHp(pcs: PC[], pcId: string, hp: number): PC[] {
  return hp > 0 ? pcs.map((p) => p.id === pcId && nauseated(p) ? { ...p, effects: p.effects!.filter((e) => !e.id.startsWith(NAUSEA)) } : p) : pcs
}
/** Congelato: −1 Competenza finché il PG non spende 1 Speranza per liberarsi. */
export const frozen = (pc: Pick<PC, 'effects'>) => !!pc.effects?.some((e) => e.id.startsWith(FROZEN))
export function thawFrozen(pc: PC): { pc?: PC; problem?: string } {
  if (!frozen(pc)) return { problem: t('Il personaggio non è Congelato.') }
  if (!(pc.hope >= 1)) return { problem: t('Serve 1 Speranza per eliminare Congelato.') }
  const paid = spendPcCosts(pc, { hope: 1 }, 0)
  return paid.pc ? { pc: { ...paid.pc, effects: pc.effects!.filter((e) => !e.id.startsWith(FROZEN)) } } : paid
}

export interface TerraRequest {
  id: string; enemyId: string; spell: TerraSpell; confirmed: boolean
  /** PG entro la portata confermata */
  targetIds: string[]
  /** PG che falliscono la reazione o vengono colpiti dall'attacco */
  affectedIds: string[]
  /** dadi del danno al tavolo, uno per rango */
  values?: number[]
}
export interface TerraResult { pcs?: PC[]; combat?: Combat; note?: string; problem?: string; damage?: number }

export function resolveTerranamancy(pcs: PC[], combat: Combat | null, request: TerraRequest, rng: Rng = Math.random): TerraResult {
  const enemy = combat?.adversaries.find((a) => a.id === request.enemyId && !a.defeated), spell = TERRA_SPELLS[request.spell]
  if (!combat || !enemy || !spell || !isTerranamancer(enemy) || request.confirmed !== true || !request.id?.trim()) return { problem: t('Conferma avversario Terranamante, habitat della sua posizione e portata.') }
  if (combat.resolvedEventIds?.includes(`terra:${request.id}`)) return { problem: t('Effetto già risolto.') }
  if (!Array.isArray(request.targetIds) || !Array.isArray(request.affectedIds) || new Set(request.targetIds).size !== request.targetIds.length || request.affectedIds.some((id) => !request.targetIds.includes(id)) || request.targetIds.some((id) => !pcs.some((p) => p.id === id && !p.dead))) return { problem: t('Bersagli non validi: chi fallisce o è colpito deve essere fra i PG nella portata.') }
  if (spell.roll !== 'none' && !request.targetIds.length) return { problem: t('Scegli i PG entro la portata dell’effetto.') }
  if (!(enemy.stressMarked < enemy.template.stress)) return { problem: t('L’avversario non ha Stress libero per attivare la terrana.') }
  const tier = tierOf(enemy), affected = request.affectedIds.length
  // i dadi servono solo se qualcuno fallisce o è colpito
  if (spell.die && affected && request.values && (request.values.length !== tier || request.values.some((n) => !Number.isInteger(n) || n < 1 || n > spell.die!))) return { problem: t('Inserisci {tier} d{die} validi, uno per rango.', { tier, die: spell.die }) }
  const rolls = spell.die && affected ? request.values ?? Array.from({ length: tier }, () => rollDie(spell.die!, rng)) : []
  const damage = rolls.reduce((a, b) => a + b, 0), notes: string[] = []
  let caster: AdversaryInstance = { ...enemy, stressMarked: enemy.stressMarked + 1 }
  if (request.spell === 'stone') caster = withAdversaryEffect({ ...caster, effects: caster.effects?.filter((e) => !e.id.startsWith(STONE)) }, { id: `${STONE}${tier}:${request.id}`, name: t('Pietra · soglie +{tier}', { tier }), source: 'Terranamante', conditions: [] })
  if (request.spell === 'wind') caster = withAdversaryEffect(caster, { id: `${WIND}${request.id}`, name: t('Vento · attacchi contro con svantaggio finché non subisce danni'), source: 'Terranamante', conditions: [] })
  const next = pcs.map((pc) => {
    if (!request.affectedIds.includes(pc.id)) return pc
    let p = pc
    if (spell.direct && damage > 0) {
      // danno magico diretto: soglie della scheda, nessuna Casella Armatura
      const stats = pcStats(p), hit = resolveDamage({ amount: damage, major: stats.major, severe: stats.severe, direct: true })
      p = { ...p, hpMarked: Math.min(p.hpMax, p.hpMarked + hit.hp) }
      notes.push(t('{name}: {damage} danni magici diretti, {hp} PF', { name: p.name, damage, hp: hit.hp }))
      if (hit.hp > 0 && request.spell !== 'poison') p = clearNauseaOnHp([p], p.id, hit.hp)[0]
    }
    const stress = request.spell === 'heat' ? 1 : request.spell === 'water' ? tier : 0
    if (stress) {
      const marked = markStress({ marked: p.stressMarked, max: p.stressMax }, stress)
      p = { ...p, stressMarked: marked.stressMarked, hpMarked: Math.min(p.hpMax, p.hpMarked + marked.hpOverflow) }
    }
    if (request.spell === 'growth') p = withEffects(p, [{ id: `${GROWTH}${request.id}`, name: t('Trattenuto · rami e rovi (Tiro Forza per liberarsi)'), source: enemy.label, expires: 'manual', conditions: ['restrained'] }])
    if (request.spell === 'ice') p = withEffects(p, [{ id: `${FROZEN}${request.id}`, name: t('Congelato · −1 Competenza (1 Speranza per liberarsi)'), source: enemy.label, expires: 'manual', conditions: [], modifiers: { proficiency: -1 } }])
    if (request.spell === 'poison') p = withEffects(p, [{ id: `${NAUSEA}${request.id}`, name: t('Nauseato · nessuna Speranza finché non subisce PF'), source: enemy.label, expires: 'manual', conditions: [] }])
    return p
  })
  if (spell.die && affected && !spell.direct) notes.push(t('{damage} danni {type} da applicare dalla scheda di ciascun PG colpito (Armatura a scelta del giocatore)', { damage, type: spell.type === 'mag' ? 'magici' : 'fisici' }))
  if (request.spell === 'wind') notes.push(t('chi fallisce è spinto fino a Lontana'))
  if (request.spell === 'water') notes.push(t('chi è colpito è respinto a Ravvicinata dalla posizione precedente'))
  const nextCombat: Combat = { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? caster : a), resolvedEventIds: [...combat.resolvedEventIds ?? [], `terra:${request.id}`].slice(-200) }
  return { pcs: next, combat: nextCombat, damage, note: t('{label}: Terranamante, {name} (1 Stress){v}{v2}', { label: enemy.label, name: spell.name, v: rolls.length ? t(', dadi [{v}]', { v: rolls.join(', ') }) : '', v2: notes.length ? `; ${notes.join('; ')}` : '' }) }
}
