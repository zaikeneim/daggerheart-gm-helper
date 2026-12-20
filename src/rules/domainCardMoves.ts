import type { CardUsageRule, PC, PcDomainCard, PcResource } from '../types.ts'
import { pcStats } from './equipment.ts'
import { classStage } from './classState.ts'
import { subclassOf } from './classAccess.ts'
import { spendPcCosts } from './effects.ts'
import { safeCardUsage } from './cardUsageRules.ts'
import { domainMechanicFor } from './domainMechanics.ts'
import { preserveDreadTraumaUse } from './dreadTrauma.ts'
import { preserveDreadStateUse } from './dreadStates.ts'
import { cursedActionProblem } from './pcAction.ts'
import { effectiveLoadoutMax, loadoutCount, loadoutExempt } from './loadoutCapacity.ts'
import { acquireProfessionSecrets, type ProfessionSecretSelection } from './coreCardRules.ts'
import { acquireVitality, BOOST_MANUAL, isBoostCard, isMasteryCard, isVitalityCard, MASTERY_MANUAL, type VitalityBenefit } from './coreDomainCards.ts'
import { t } from '../i18n/i18n.ts'

export type DomainCardMove =
  | { kind: 'professionSecrets'; cardId: string; selections: ProfessionSecretSelection[]; confirmed: boolean; alreadyApplied?: boolean }
  | { kind: 'vitality'; cardId: string; benefits: VitalityBenefit[]; confirmed: boolean; alreadyApplied?: boolean }
  | { kind: 'boostManual'; cardId: string; alreadyIncluded: boolean }
  | { kind: 'masteryManual'; cardId: string; alreadyIncluded: boolean }
  | { kind: 'recall'; cardId: string; replaceId?: string; memory?: boolean }
  | { kind: 'free'; cardId: string; replaceId?: string; context: 'rest' | 'levelUp' | 'gm' }
  | { kind: 'vault'; cardId: string }
  | { kind: 'retire'; cardId: string }
  | { kind: 'configure'; cardId: string; usage: Omit<CardUsageRule, 'used'> }
  | { kind: 'use'; cardId: string }
  | { kind: 'resetUsage'; cardId: string; confirmed: boolean }
  | { kind: 'linkEffect'; cardId: string; effectId: string; unlink?: boolean }
  | { kind: 'mechanic'; cardId: string; enabled: boolean; confirmed: boolean }
export const MEMORY_RESOURCE = 'core:perfect-memory'
export function memoryAvailable(pc: PC): boolean {
  return subclassOf(pc, 'wizard') === 'Scuola della Conoscenza' && classStage(pc, 'wizard') !== 'foundation' && (pc.resources?.find((r) => r.id === MEMORY_RESOURCE)?.current ?? 1) > 0
}
export function recallPrice(card: PcDomainCard, memory = false): number {
  return Math.max(0, card.card.recallCost - (memory ? 1 : 0))
}

/** Costo e scambio formano un'unica modifica: mai una carta persa o Stress senza richiamo. */
export function moveDomainCard(pc: PC, move: DomainCardMove): { pc?: PC; problem?: string; note?: string; stress?: number } {
  if (move.kind === 'use' || move.kind === 'recall') {
    const blocked = cursedActionProblem(pc)
    if (blocked) return { problem: blocked }
  }
  const card = pc.domainCards.find((d) => d.id === move.cardId)
  if (!card) return { problem: t('Carta non più disponibile.') }
  if (move.kind === 'vitality') return acquireVitality(pc, move.cardId, move.benefits, move.confirmed, move.alreadyApplied)
  if (move.kind === 'professionSecrets') return acquireProfessionSecrets(pc, move.cardId, move.selections, move.confirmed, move.alreadyApplied)
  if ((move.kind === 'vault' || move.kind === 'retire') && loadoutExempt(card)) return { problem: t('Famigerato non occupa posti e non può essere messo in riserva.') }
  if (move.kind === 'boostManual') {
    if (!isBoostCard(card.card) || typeof move.alreadyIncluded !== 'boolean') return { problem: t('Configura il bonus manuale solo per Armatura Rinforzata.') }
    const resources = (pc.resources ?? []).filter((r) => r.id !== BOOST_MANUAL)
    if (move.alreadyIncluded && resources.length >= 100) return { problem: t('Serve spazio per conservare la scelta del bonus già incluso.') }
    return { pc: { ...pc, resources: [...resources, ...(move.alreadyIncluded ? [{ id: BOOST_MANUAL, name: t('Armatura Rinforzata · bonus già incluso manualmente'), source: 'Carta dominio', current: 1, max: 1, refresh: 'manual' as const }] : [])] }, note: t('{name}: Armatura Rinforzata, bonus {alreadyIncluded}.', { name: pc.name, alreadyIncluded: move.alreadyIncluded ? t('già incluso manualmente; nessun doppio conteggio') : t('calcolato dalla carta in dotazione mentre indossi armatura') }) }
  }
  if (move.kind === 'masteryManual') {
    if (!isMasteryCard(card.card) || typeof move.alreadyIncluded !== 'boolean') return { problem: t('Configura il bonus manuale solo per una Padronanza con bonus fissi.') }
    const id = `${MASTERY_MANUAL}${card.id}`, resources = (pc.resources ?? []).filter((r) => r.id !== id)
    if (move.alreadyIncluded && resources.length >= 100) return { problem: t('Serve spazio per conservare la scelta del bonus già incluso.') }
    return { pc: { ...pc, resources: [...resources, ...(move.alreadyIncluded ? [{ id, name: t('{name} · bonus già incluso manualmente', { name: card.card.name }), source: 'Carta dominio', current: 1, max: 1, refresh: 'manual' as const }] : [])] }, note: t('{name}: {name2}, bonus fissi {alreadyIncluded}.', { name: pc.name, name2: card.card.name, alreadyIncluded: move.alreadyIncluded ? t('già inclusi manualmente; nessun doppio conteggio') : t('calcolati con 4 o più carte del dominio in dotazione') }) }
  }
  if (move.kind === 'linkEffect') {
    if (!pc.effects?.some((e) => e.id === move.effectId)) return { problem: t('Effetto non più disponibile.') }
    return { pc: { ...pc, effects: pc.effects.map((e) => e.id === move.effectId ? { ...e, cardId: move.unlink ? undefined : card.id } : e) }, note: t('{name}: {unlink} a {name2}; durata invariata', { name: pc.name, unlink: move.unlink ? t('rimuove il collegamento') : t('collega un effetto'), name2: card.card.name }) }
  }
  if (card.permanentVault) return { problem: t('La carta è ritirata definitivamente: non può essere richiamata né rimessa in dotazione.') }
  if (move.kind === 'retire' && isVitalityCard(card.card)) return { problem: t('Per ritirare Vitalità scegli prima i due benefici con il comando dedicato: vengono conservati insieme al ritiro.') }
  if (move.kind === 'mechanic') {
    if (!move.confirmed) return { problem: t('Conferma la configurazione dell’automatismo e la sostituzione di eventuali regole generiche.') }
    const candidate = domainMechanicFor(card.card)
    if (move.enabled && !candidate) return { problem: t('Non è disponibile un automatismo verificato per questa carta.') }
    const stateUse = candidate === 'dread-liminal-veil' || candidate === 'dread-dread-mastery' || candidate === 'dread-dark-army'
    const sharedUse = candidate === 'dread-shared-trauma' || stateUse
    const spent = move.enabled && sharedUse && pc.domainCards.some((d) => domainMechanicFor(d.card) === candidate && (d.exhausted || (d.usage?.used ?? 0) > 0))
    const preserved = move.enabled && candidate === 'dread-shared-trauma' ? preserveDreadTraumaUse(pc, spent) : move.enabled && stateUse ? preserveDreadStateUse(pc, candidate, spent) : { pc }
    if (!preserved.pc) return { problem: preserved.problem }
    return { pc: { ...preserved.pc, domainCards: pc.domainCards.map((d) => {
      if (d.id === card.id) return { ...d, mechanic: move.enabled ? candidate : undefined, ...(move.enabled ? { usage: undefined, exhausted: false } : {}) }
      if (spent && domainMechanicFor(d.card) === candidate && (d.exhausted || (d.usage?.used ?? 0) > 0)) return { ...d, exhausted: false, ...(d.usage ? { usage: { ...d.usage, used: 0 } } : {}) }
      return d
    }) }, note: t('{name}: automatismo di {name2} {enabled}{spent}; nessun costo o recupero applicato', { name: pc.name, name2: card.card.name, enabled: move.enabled ? t('attivato con conferma; sostituiti gli eventuali limiti generici') : 'disattivato', spent: spent ? t('; utilizzi generici delle copie trasferiti nel contatore comune con la ricarica prevista e vecchie annotazioni rimosse') : '' }) }
  }
  if (move.kind === 'configure') {
    if (card.mechanic) return { problem: t('Disattiva prima l’automatismo verificato per impostare limiti generici.') }
    const values = [move.usage.max, move.usage.hopeCost, move.usage.stressCost, move.usage.armorCost]
    if (values.some((v) => !Number.isSafeInteger(v) || v < 0) || move.usage.max < 1 || move.usage.max > 100 || values.slice(1).some((v) => v > 12) || !['manual', 'scene', 'rest', 'longRest', 'session'].includes(move.usage.refresh)) return { problem: t('Limiti o costi della carta non validi.') }
    const usage = safeCardUsage({ ...move.usage, used: card.usage?.used ?? (card.exhausted ? move.usage.max : 0) })!
    return { pc: { ...pc, domainCards: pc.domainCards.map((d) => d.id === card.id ? { ...d, usage, exhausted: usage.used >= usage.max } : d) }, note: t('{name}: regole d’uso di {name2} confermate dal GM, utilizzi già spesi conservati', { name: pc.name, name2: card.card.name }) }
  }
  if (move.kind === 'use' || move.kind === 'resetUsage') {
    if (card.mechanic) return { problem: t('Usa il comando contestuale della carta nel pannello dadi: il costo viene pagato lì una sola volta.') }
    const u = card.usage
    if (!u) return { problem: t('Configura prima i limiti d’uso della carta.') }
    if (move.kind === 'resetUsage' && !move.confirmed) return { problem: t('La correzione richiede conferma del GM.') }
    if (move.kind === 'use' && (!card.inLoadout || card.exhausted || u.used >= u.max)) return { problem: t('Carta in riserva o senza utilizzi disponibili.') }
    const paid = move.kind === 'use' ? spendPcCosts(pc, { hope: u.hopeCost, stress: u.stressCost, armor: u.armorCost }, pcStats(pc).armorScore) : { pc }
    if (!paid.pc) return { problem: paid.problem }
    const used = move.kind === 'use' ? u.used + 1 : 0
    return { pc: { ...paid.pc, domainCards: pc.domainCards.map((d) => d.id === card.id ? { ...d, usage: { ...u, used }, exhausted: used >= u.max } : d) }, stress: move.kind === 'use' ? u.stressCost : 0, note: t('{name}: {name2}, {kind}; gli effetti già attivi restano indipendenti', { name: pc.name, name2: card.card.name, kind: move.kind === 'use' ? t('utilizzo {used}/{max} (costi: {hopeCost} Speranza, {stressCost} Stress, {armorCost} Armatura)', { used, max: u.max, hopeCost: u.hopeCost, stressCost: u.stressCost, armorCost: u.armorCost }) : t('ricarica manuale confermata dal GM') }) }
  }
  if (move.kind === 'retire' || move.kind === 'vault') return {
    pc: { ...pc, domainCards: pc.domainCards.map((d) => d.id === card.id ? { ...d, inLoadout: false, ...(move.kind === 'retire' ? { permanentVault: true } : {}) } : d) },
    note: `${pc.name}: ${card.card.name} ${move.kind === 'retire' ? t('ritirata definitivamente dal gioco') : t('spostata in riserva')}`,
  }
  if (card.inLoadout) return { problem: t('La carta è già nella dotazione.') }
  if (move.kind === 'free' && !['rest', 'levelUp', 'gm'].includes(move.context)) return { problem: t('Specifica il contesto dello scambio gratuito.') }
  const capacity = effectiveLoadoutMax(pc)
  if (capacity.problem) return { problem: capacity.problem }
  const active = pc.domainCards.filter((d) => d.inLoadout)
  const outgoing = move.replaceId ? active.find((d) => d.id === move.replaceId && !d.permanentVault && !loadoutExempt(d)) : undefined
  if (move.replaceId && !outgoing) return { problem: t('La carta uscente non è più nella dotazione.') }
  if (loadoutCount(active) - (outgoing ? 1 : 0) + Number(!loadoutExempt(card)) > capacity.max!) return { problem: t('Dotazione piena: scegli una carta da mettere in riserva.') }
  if (!Number.isSafeInteger(card.card.recallCost) || card.card.recallCost < 0) return { problem: t('Costo di Richiamo non valido: correggi la carta.') }
  const memory = move.kind === 'recall' && !!move.memory
  if (memory && (!memoryAvailable(pc) || card.card.recallCost === 0)) return { problem: t('Memoria Perfetta non disponibile per questo richiamo.') }
  let owner = pc
  if (memory) {
    const old = pc.resources?.find((r) => r.id === MEMORY_RESOURCE)
    const resource: PcResource = old ?? { id: MEMORY_RESOURCE, name: t('Memoria Perfetta'), source: 'Scuola della Conoscenza', max: 1, current: 1, refresh: 'rest' }
    owner = { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== MEMORY_RESOURCE), resource] }
  }
  const stress = move.kind === 'recall' ? recallPrice(card, memory) : 0
  const paid = spendPcCosts(owner, { stress, ...(memory ? { resources: { [MEMORY_RESOURCE]: 1 } } : {}) }, 0)
  if (!paid.pc) return { problem: paid.problem }
  const next = { ...paid.pc, domainCards: pc.domainCards.map((d) => d.id === card.id ? { ...d, inLoadout: true } : d.id === outgoing?.id ? { ...d, inLoadout: false } : d) }
  const context = move.kind === 'free' ? move.context === 'rest' ? t('inizio riposo') : move.context === 'levelUp' ? t('salita di livello') : t('correzione esplicita GM') : ''
  return { pc: next, stress, note: t('{name}: {name2} in dotazione{outgoing} ({kind})', { name: pc.name, name2: card.card.name, outgoing: outgoing ? t(', {name} in riserva', { name: outgoing.card.name }) : '', kind: move.kind === 'recall' ? t('{stress} Stress{memory}', { stress, memory: memory ? t(', Memoria Perfetta') : '' }) : t('scambio gratuito: {context}', { context }) }) }
}
