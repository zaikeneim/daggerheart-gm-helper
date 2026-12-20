import type { AdversaryInstance, Combat, Countdown, PC } from '../types.ts'
import { rollDie, type Rng } from './dice.ts'
import { resolveIncomingDamage } from './incomingDamage.ts'
import { lycanthropyCountdown, lycanthropyOf } from './lycanthropy.ts'
import { hfOf } from './hopeFear.ts'

/**
 * Maledizioni del Vampiro e del Lupo (Il Cuore Oscuro di Andaluria): attacco in Mischia, 1 Paura sul successo,
 * danni per rango e trasformazione o conto della licantropia in un'unica conferma. Il consenso del giocatore
 * rende automatico il successo e la conseguenza.
 */
export type CurseKind = 'vampire' | 'wolf'
const PATTERNS: Record<CurseKind, RegExp> = { vampire: /^(maledizione del vampiro|vampire'?s curse)\b/i, wolf: /^(maledizione del lupo|wolf'?s curse)\b/i }
export const curseKinds = (a: AdversaryInstance): CurseKind[] => (Object.keys(PATTERNS) as CurseKind[]).filter((k) => a.template.features.some((f) => PATTERNS[k].test(f.name.trim())))
const tierOf = (a: AdversaryInstance) => Math.min(4, Math.max(1, Number.isSafeInteger(a.template.tier) ? a.template.tier : 1))
export const curseDie = (kind: CurseKind) => kind === 'vampire' ? 8 : 20

export interface CurseRequest {
  id: string; enemyId: string; pcId: string; kind: CurseKind; confirmed: boolean
  /** Il giocatore vuole la trasformazione: l'attacco riesce e la conseguenza si applica comunque */
  consent: boolean
  /** Esito dell'attacco dopo reazioni e difese, se senza consenso */
  hit: boolean
  /** Il PG segna una Casella Armatura contro il danno fisico */
  useArmor: boolean
  values?: number[]; d6?: number
}
export interface CurseResult { pcs?: PC[]; combat?: Combat; countdowns?: Countdown[]; fearDelta?: number; note?: string; problem?: string }

export function resolveCurse(pcs: PC[], combat: Combat | null, countdowns: Countdown[], fear: number, request: CurseRequest, rng: Rng = Math.random): CurseResult {
  const enemy = combat?.adversaries.find((a) => a.id === request.enemyId && !a.defeated), pc = pcs.find((p) => p.id === request.pcId && !p.dead)
  if (!combat || !enemy || !pc || !curseKinds(enemy).includes(request.kind) || request.confirmed !== true || !request.id) return { problem: 'Conferma avversario con la maledizione, bersaglio in Mischia e momento.' }
  if (combat.resolvedEventIds?.includes(`curse:${request.id}`)) return { problem: 'Maledizione già risolta.' }
  if (!request.consent && !request.hit) return { problem: 'L’attacco è fallito: nessuna Paura spesa e nessuna conseguenza.' }
  if (!(fear >= 1)) return { problem: 'Serve 1 Paura per la maledizione.' }
  const tier = tierOf(enemy), die = curseDie(request.kind)
  if (request.values && (request.values.length !== tier || request.values.some((n) => !Number.isInteger(n) || n < 1 || n > die))) return { problem: `Inserisci ${tier} d${die} validi, uno per rango.` }
  if (request.d6 !== undefined && (!Number.isInteger(request.d6) || request.d6 < 1 || request.d6 > 6)) return { problem: 'Il d6 del Vampiro va da 1 a 6.' }
  const rolls = request.values ?? Array.from({ length: tier }, () => rollDie(die, rng)), amount = rolls.reduce((a, b) => a + b, 0)
  const hit = resolveIncomingDamage(pcs, combat, { id: `curse:${request.id}`, pcId: pc.id, amount, damageType: 'phy', resistance: 'none', useArmor: request.useArmor, direct: false, attackHit: true, enemyId: enemy.id, melee: true }, () => `curse-last-${request.id}`, rng)
  if (!hit.pcs) return { problem: hit.problem ?? 'Danno non applicabile.' }
  let next = hit.pcs, nextCountdowns = countdowns
  const notes = [`${enemy.label}: Maledizione del ${request.kind === 'vampire' ? 'Vampiro' : 'Lupo'} (1 Paura), ${tier}d${die} [${rolls.join(', ')}] = ${amount} danni fisici, ${hit.hp ?? 0} PF a ${pc.name}`]
  if (request.kind === 'vampire') {
    const d6 = request.consent ? undefined : request.d6 ?? rollDie(6, rng), turned = request.consent || rolls.includes(d6!)
    if (!request.consent) notes.push(`d6 ${d6}${turned ? ' uguale a un dado del danno' : ': nessuna corrispondenza'}`)
    if (turned) {
      next = next.map((p) => p.id === pc.id ? { ...p, stressMarked: p.stressMax, hf: { ...hfOf(p), transformation: 'vampire' } } : p)
      notes.push(`${pc.name} segna tutto lo Stress e diventa Vampiro${request.consent ? ' (consenso del giocatore)' : ''}`)
    }
  } else {
    const major = (hit.hp ?? 0) >= 2
    if (request.consent || major) {
      if (lycanthropyOf(pc, countdowns)) notes.push('conto della licantropia già attivo: nessun secondo conto')
      else {
        nextCountdowns = [...countdowns, { ...lycanthropyCountdown(pc), id: `cd-lycan-${request.id}`, triggeredTimes: 0 }]
        notes.push(`avviato il conto della licantropia (6)${request.consent ? ' per consenso del giocatore' : ', danno Maggiore o superiore'}`)
      }
    } else notes.push('danno inferiore a Maggiore: nessun conto della licantropia')
  }
  const nextCombat: Combat = { ...(hit.combat ?? combat), resolvedEventIds: [...(hit.combat ?? combat).resolvedEventIds ?? [], `curse:${request.id}`].slice(-200) }
  return { pcs: next, combat: nextCombat, ...(nextCountdowns !== countdowns ? { countdowns: nextCountdowns } : {}), fearDelta: -1, note: notes.join('; ') }
}
