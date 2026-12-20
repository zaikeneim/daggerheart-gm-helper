import type { DomainCard, PC, PendingDomainChoice } from '../types.ts'
import type { LevelUpChoices, Pick as LevelPick } from './leveling.ts'
import { classInfo } from './classes.ts'
import { subclassOf } from './classAccess.ts'
import { effectiveLoadoutMax, loadoutCount, loadoutExempt } from './loadoutCapacity.ts'
import { t } from '../i18n/i18n.ts'

/** Congela i limiti nel livello in cui la scelta viene acquisita, anche se rinviata. */
export function levelCardSlots(pc: PC, picks: LevelPick[], choices: LevelUpChoices): PendingDomainChoice[] {
  const level = pc.level + 1
  const primary = classInfo(pc.classId).domains
  const multi = picks.some((p) => p.id === 'multiclass') ? choices.multiclass?.domain : pc.multiclassDomain
  const domains = [...primary.map((name) => ({ name, maxLevel: level })), ...(multi ? [{ name: multi, maxLevel: Math.ceil(level / 2) }] : [])]
  const caps = [level, ...picks.filter((p) => p.id === 'domainCard').map((p) => Math.min(level, ({ 2: 4, 3: 7, 4: 10 })[p.tier]))]
  if (subclassOf(pc, 'wizard') === 'Scuola della Conoscenza' && picks.some((p) => p.id === 'subclass')) caps.push(level)
  if (picks.some((p) => p.id === 'multiclass') && choices.multiclass?.classId === 'wizard' && choices.multiclass.subclass === 'Scuola della Conoscenza') caps.push(level)
  return caps.map((maxLevel, i) => ({ id: `level-card:${pc.id}:${level}:${i}`, level, maxLevel, domains }))
}
export function cardsForChoice(pc: PC, slot: PendingDomainChoice, library: DomainCard[]) {
  return library.filter((c) => c.level >= 1 && c.level <= slot.maxLevel && slot.domains.some((d) => d.name === c.domain && c.level <= d.maxLevel) && !pc.domainCards.some((d) => d.card.id === c.id))
}
export function levelCardProblems(pc: PC, slots: PendingDomainChoice[], ids: string[], defer: boolean, library: DomainCard[]): string[] {
  const capacity = effectiveLoadoutMax(pc)
  if (capacity.problem) return [capacity.problem]
  if (new Set(ids.filter(Boolean)).size !== ids.filter(Boolean).length) return [t('Scegli carte diverse.')]
  if (ids.length > slots.length || (!defer && slots.some((_, i) => !ids[i]))) return [t('Scegli tutte le carte oppure dichiara di rinviare le scelte mancanti.')]
  if (slots.some((slot, i) => ids[i] && !cardsForChoice(pc, slot, library).some((c) => c.id === ids[i]))) return [t('Una carta non è disponibile per dominio, livello o proprietà: nessuna acquisizione applicata.')]
  return []
}
export function acquireLevelCards(pc: PC, slots: PendingDomainChoice[], ids: string[], library: DomainCard[], makeId: () => string): Pick<PC, 'domainCards' | 'pendingDomainChoices'> {
  const max = effectiveLoadoutMax(pc).max ?? 0
  const domainCards = [...pc.domainCards]
  const pending = [...(pc.pendingDomainChoices ?? [])]
  for (const [i, slot] of slots.entries()) {
    const card = library.find((c) => c.id === ids[i])
    if (card) domainCards.push({ id: makeId(), card, inLoadout: loadoutExempt({ card }) || loadoutCount(domainCards) < max, exhausted: false, tokens: 0 })
    else pending.push(slot)
  }
  return { domainCards, pendingDomainChoices: pending }
}
export function fulfillDomainChoice(pc: PC, slotId: string, card: DomainCard, makeId: () => string): { pc?: PC; problem?: string } {
  const capacity = effectiveLoadoutMax(pc)
  if (capacity.problem) return { problem: capacity.problem }
  const slot = pc.pendingDomainChoices?.find((s) => s.id === slotId)
  if (!slot || !cardsForChoice(pc, slot, [card]).length) return { problem: t('Scelta non più disponibile o carta non valida per quel livello.') }
  const acquired = acquireLevelCards({ ...pc, pendingDomainChoices: pc.pendingDomainChoices!.filter((s) => s.id !== slot.id) }, [slot], [card.id], [card], makeId)
  return { pc: { ...pc, ...acquired } }
}
export function safePendingChoices(raw: unknown): PendingDomainChoice[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 30).filter((s) => s && typeof s.id === 'string' && Number.isInteger(s.level) && s.level >= 2 && s.level <= 10 && Number.isInteger(s.maxLevel) && s.maxLevel >= 1 && s.maxLevel <= s.level && Array.isArray(s.domains)).map((s) => ({ id: s.id.slice(0, 160), level: s.level, maxLevel: s.maxLevel, domains: s.domains.slice(0, 3).filter((d: PendingDomainChoice['domains'][number]) => d && typeof d.name === 'string' && Number.isInteger(d.maxLevel) && d.maxLevel >= 1 && d.maxLevel <= s.level).map((d: PendingDomainChoice['domains'][number]) => ({ name: d.name.slice(0, 80), maxLevel: d.maxLevel })) }))
}
