import type { PC } from '../types.ts'
import type { AttackMomentChoice, AttackMomentContext, AttackMomentResult } from './attackMoments.ts'
import { subclassOf } from './classAccess.ts'
import { t } from '../i18n/i18n.ts'

const prefix = 'hf:first-strike:'
const marker = (state: 'pending' | 'ready' | 'used', id: string) => `${prefix}${state}:${id}`
export const hasFirstStrike = (pc: PC) => subclassOf(pc, 'assassin') === 'Gilda dei Carnefici'

/** Una sola memoria di scena: anche un colpo il cui danno sarà risolto al tavolo consuma la precedenza. */
export function trackFirstStrike(pc: PC, id: string, hit: boolean): PC {
  if (!id || !hasFirstStrike(pc) || pc.effects?.some((e) => e.id.startsWith(`${prefix}ready:`) || e.id.startsWith(`${prefix}used:`))) return pc
  return { ...pc, effects: [...(pc.effects ?? []).filter((e) => !e.id.startsWith(prefix)), { id: marker(hit ? 'ready' : 'pending', id), name: hit ? t('Primo Colpo · danno da risolvere') : t('Primo Colpo · attacco da confermare'), source: 'Gilda dei Carnefici', expires: 'scene', conditions: [] }] }
}

/** Rettifiche e tiri senza Difficoltà possono confermare soltanto l'attacco registrato nella scena corrente. */
export function confirmFirstStrike(pc: PC, id: string): PC {
  return pc.effects?.some((e) => e.id === marker('pending', id)) ? trackFirstStrike(pc, id, true) : pc
}

export function firstStrikeChoices(pc: PC, context: AttackMomentContext): AttackMomentChoice[] {
  if (pc.id !== context.ownerId || !hasFirstStrike(pc) || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || context.committed || context.roll.success === false || context.used.includes('assassin-first-strike') || !pc.effects?.some((e) => e.id === marker('ready', context.id))) return []
  return [{ id: 'assassin-first-strike', name: t('Primo Colpo · danni doppi'), costs: {}, hint: t('Primo colpo riuscito della scena, già registrato. Conferma che non ci siano colpi precedenti risolti fuori dall’app. Raddoppia il danno, incluso il massimo del critico; risolvi prima dei veleni e delle conseguenze sui bersagli. La somma fissa della Combinazione rimane invariata.') }]
}

export function resolveFirstStrike(pcs: PC[], context: AttackMomentContext): AttackMomentResult {
  const pc = pcs.find((p) => p.id === context.ownerId)
  if (!pc || !firstStrikeChoices(pc, context).length) return { problem: t('Primo Colpo non disponibile per questo attacco e questa scena.') }
  const excluded = context.comboDamage ?? 0
  const total = context.damage.total + Math.max(0, context.damage.total - excluded)
  if (![total, context.damage.total, excluded].every(Number.isSafeInteger) || context.damage.total < 0 || excluded < 0) return { problem: t('Danno non valido: nessun raddoppio applicato.') }
  const next = { ...pc, effects: pc.effects?.map((e) => e.id === marker('ready', context.id) ? { ...e, id: marker('used', context.id), name: t('Primo Colpo · risolto') } : e) }
  const note = t('Primo Colpo: {total} → {total2} danni; nessun nuovo tiro o PF automatico', { total: context.damage.total, total2: total })
  return { pcs: pcs.map((p) => p.id === pc.id ? next : p), context: { ...context, damage: { ...context.damage, total }, used: [...context.used, 'assassin-first-strike'], notes: [...(context.notes ?? []), note] }, note: `${pc.name}: ${note}` }
}
