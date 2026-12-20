import type { Campaign } from '../types.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import type { AdversaryInstance, AdversaryMark, Combat, PC } from '../types.ts'
import type { Rng } from './dice.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { spendHfCosts } from './hopeFearCosts.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadChainsRequest {
  ownerId: string
  cardId: string
  enemyId: string
  closeConfirmed: boolean
  eventId: string
}
export interface DreadChainsResult { pcs?: PC[]; combat?: Combat; note?: string; problem?: string }

const managedBy = (mark: AdversaryMark, ownerId: string) => mark?.kind === 'chained' && mark.source === 'dread-chains' && mark.pcId === ownerId
const receiptFor = (ownerId: string, eventId: string) => `dread:chains:${encodeURIComponent(ownerId)}:${encodeURIComponent(eventId)}`
const validHp = (max: number, marked: number) => Number.isSafeInteger(max) && max > 0 && Number.isSafeInteger(marked) && marked >= 0 && marked <= max

function prepareDreadChains(pcs: PC[], combat: Combat, request: DreadChainsRequest): { owner?: PC; paid?: PC; enemy?: AdversaryInstance; receipt?: string; problem?: string } {
  const owners = pcs.filter((p) => p.id === request.ownerId), owner = owners[0]
  if (!request.ownerId || owners.length !== 1 || !validHp(owner.hpMax, owner.hpMarked) || owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) return { problem: t('Serve un possessore di Catene della Sofferenza in grado di agire.') }
  const blocked = cursedActionProblem(owner)
  if (blocked) return { problem: blocked }
  const selected = Array.isArray(owner.domainCards) ? owner.domainCards.filter((d) => d?.id === request.cardId) : []
  if (!request.cardId || selected.length !== 1 || !activeDomainMechanic({ domainCards: selected }, 'dread-chains')) return { problem: t('La carta scelta deve avere Catene della Sofferenza attivo in dotazione.') }
  if (request.closeConfirmed !== true) return { problem: t('Conferma che il bersaglio sia entro distanza Ravvicinata.') }
  const enemies = combat.adversaries.filter((a) => a.id === request.enemyId), enemy = enemies[0]
  if (!request.enemyId || enemies.length !== 1 || enemy.defeated || !validHp(enemy.template.hp, enemy.hpMarked) || enemy.hpMarked >= enemy.template.hp) return { problem: t('Scegli un avversario presente nello scontro e non sconfitto.') }
  if (typeof request.eventId !== 'string' || !request.eventId.trim() || request.eventId.length > 512) return { problem: t('Invio di Catene della Sofferenza non valido: riapri il dialogo.') }
  if (combat.resolvedEventIds !== undefined && (!Array.isArray(combat.resolvedEventIds) || combat.resolvedEventIds.some((id) => typeof id !== 'string'))) return { problem: t('Ricevute dello scontro non valide: verifica il salvataggio.') }
  const receipt = receiptFor(owner.id, request.eventId)
  if (combat.resolvedEventIds?.includes(receipt)) return { problem: t('Questo invio di Catene della Sofferenza è già stato risolto.') }
  if (combat.adversaries.some((a) => a.marks !== undefined && (!Array.isArray(a.marks) || a.marks.some((mark) => !mark || typeof mark !== 'object' || Array.isArray(mark))))) return { problem: t('Condizioni degli avversari non valide: verifica il salvataggio.') }
  const payment = spendHfCosts(owner, { stress: 2 }, 0)
  return payment.pc ? { owner, paid: payment.pc, enemy, receipt } : { problem: payment.problem }
}

/** Anteprima condivisa e pura: non tira Furia Ululante e non applica il costo. */
export function dreadChainsProblem(pcs: PC[], combat: Combat, request: DreadChainsRequest): string | undefined {
  return prepareDreadChains(pcs, combat, request).problem
}

/** Incatenato è un'unica condizione anche quando conserva cause indipendenti. */
export function chainedHpReduction(inst: AdversaryInstance): 0 | 1 {
  return Array.isArray(inst.marks) && inst.marks.some((mark) => mark?.kind === 'chained') ? 1 : 0
}

/** Il GM può terminare la causa del possessore senza costi o requisiti per agire. */
export function endDreadChains(combat: Combat, ownerId: string): Combat {
  if (!ownerId) return combat
  let changed = false
  const adversaries = combat.adversaries.map((a) => {
    if (!Array.isArray(a.marks)) return a
    const marks = a.marks.filter((mark) => !managedBy(mark, ownerId))
    if (marks.length === a.marks.length) return a
    changed = true
    return { ...a, marks }
  })
  return changed ? { ...combat, adversaries } : combat
}

/** Costo e sostituzione della sola causa gestita sono atomici; ogni nuovo lancio può rinnovarla. */
export function resolveDreadChains(pcs: PC[], combat: Combat, request: DreadChainsRequest, rng: Rng = Math.random, campaign?: Campaign): DreadChainsResult {
  const prepared = prepareDreadChains(pcs, combat, request)
  if (!prepared.owner || !prepared.paid || !prepared.enemy || !prepared.receipt) return { problem: prepared.problem }
  const { owner, enemy, receipt } = prepared
  const scars = prepareFuryBonus(prepared.paid, campaign, !!owner.hf?.wolfForm && prepared.paid.stressMarked === prepared.paid.stressMax)
  if (scars.problem) return { problem: scars.problem }
  let paid = prepared.paid
  const notes: string[] = []
  if (owner.hf?.transformation === 'werewolf' && owner.hf.wolfForm && paid.stressMarked === paid.stressMax) {
    paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
    notes.push(rollFuryDamage(paid, scars.bonus, rng).note)
  }
  const cleared = endDreadChains(combat, owner.id)
  const mark: AdversaryMark = { kind: 'chained', pcId: owner.id, source: 'dread-chains' }
  return {
    pcs: pcs.map((p) => p.id === owner.id ? paid : p),
    combat: { ...cleared, adversaries: cleared.adversaries.map((a) => a.id === enemy.id ? { ...a, marks: [...(a.marks ?? []), mark] } : a), resolvedEventIds: [...(combat.resolvedEventIds ?? []), receipt].slice(-200) },
    note: t('{name}: Catene della Sofferenza su {label}, 2 Stress; condizione temporanea Incatenato{v}', { name: owner.name, label: enemy.label, v: notes.length ? ` — ${notes.join('; ')}` : '' }),
  }
}
