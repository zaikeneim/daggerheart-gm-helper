import type { AdversaryInstance, PC, TraitKey } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { t } from '../i18n/i18n.ts'

export interface ExperienceModes { stressKeys: string[]; mastery: Record<string, number> }
export const NO_EXPERIENCE_MODES: ExperienceModes = { stressKeys: [], mastery: {} }
export function knowledgeExperience(pc: PC) { return subclassOf(pc, 'wizard') === 'Scuola della Conoscenza' }
export function masteryExperience(pc: PC) { return knowledgeExperience(pc) && classStage(pc, 'wizard') === 'mastery' }
/** Iniziato e Padronanza: non interpretare testo delle carte, né regalare il raddoppio senza Stress. */
export function experiencePlan(pc: PC, indices: number[], companionIndices: number[], modes: ExperienceModes = NO_EXPERIENCE_MODES) {
  let hope = 0, stress = 0, bonus = 0
  const entries = [
    ...indices.map((i) => ({ key: `pc:${i}`, experience: pc.experiences[i] })),
    ...companionIndices.map((i) => ({ key: `companion:${i}`, experience: pc.companion?.experiences[i] })),
  ]
  if (new Set(entries.map((e) => e.key)).size !== entries.length || entries.some((e) => !e.experience?.name || !Number.isFinite(e.experience.bonus))) return { hope, stress, bonus, problem: t('Esperienze non più disponibili o non valide.') }
  for (const entry of entries) {
    const doubled = modes.stressKeys.includes(entry.key)
    const d6 = modes.mastery[entry.key]
    if (doubled && !knowledgeExperience(pc)) return { hope, stress, bonus, problem: t('Iniziato richiede la Scuola della Conoscenza.') }
    if (d6 !== undefined && (!masteryExperience(pc) || !Number.isInteger(d6) || d6 < 1 || d6 > 6)) return { hope, stress, bonus, problem: t('Padronanza Affinata richiede Maestria e un valore d6 valido.') }
    bonus += entry.experience!.bonus * (doubled ? 2 : 1)
    if (doubled) stress++
    else if (d6 === undefined || d6 < 5) hope++
  }
  return { hope, stress, bonus }
}
export function challengeAvailable(pc: PC) {
  return subclassOf(pc, 'warrior') === 'Chiamata del Coraggio' && classStage(pc, 'warrior') !== 'foundation' && pc.hpMax - pc.hpMarked <= 2
}
export function classRollAdvantage(pc: PC, trait: TraitKey | 'none', context?: { attack: boolean; target?: Pick<AdversaryInstance, 'marks'> | null }): string[] {
  const sources: string[] = []
  if (subclassOf(pc, 'druid') === 'Custode degli Elementi' && pc.classState?.channel?.element === 'air' && trait === 'agility') sources.push(t('Incarnazione di Aria'))
  if (subclassOf(pc, 'seraph') === 'Sentinella Alata' && classStage(pc, 'seraph') !== 'foundation' && pc.classState?.flying && trait === 'presence') sources.push(t('Volto Celeste'))
  if (context?.attack && subclassOf(pc, 'witch') === 'Strega Liminale' && classStage(pc, 'witch') !== 'foundation' && context.target?.marks?.some((mark) => mark.kind === 'hexed' && mark.pcId === pc.id)) sources.push(t('Malia Vessante'))
  return sources
}
export function warMagicDice(pc: PC): number {
  return pc.coreRules === 'automatic' && subclassOf(pc, 'wizard') === 'Scuola della Guerra' ? { foundation: 1, specialization: 2, mastery: 3 }[classStage(pc, 'wizard')] : 0
}
