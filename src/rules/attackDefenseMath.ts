import type { AdversaryInstance, PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { pcStats } from './equipment.ts'
import { isBeastbound } from './companion.ts'
import { hasMark } from './hopeFear.ts'
import { t } from '../i18n/i18n.ts'

export const focusDefenseAvailable = (p: PC, enemyId: string) => subclassOf(p, 'ranger') === 'Apripista' && classStage(p, 'ranger') !== 'foundation' && p.classState?.rangerFocus?.targetId === enemyId
export const companionDefenseAvailable = (p: PC) => isBeastbound(p) && classStage(p, 'ranger') !== 'foundation' && !!p.companion && !p.companion.away
export const scorpionDefenseAvailable = (p: PC, enemy: AdversaryInstance) => subclassOf(p, 'assassin') === 'Gilda dei Carnefici' && classStage(p, 'assassin') !== 'foundation' && hasMark(enemy, 'markedForDeath')
export function attackEvasion(p: PC, enemyId: string, options: { focus?: boolean; companion?: boolean; shield?: number; scorpion?: boolean; enemy?: AdversaryInstance } = {}) {
  const focus = (options.focus ?? p.coreRules === 'automatic') && focusDefenseAvailable(p, enemyId)
  const companion = options.companion && companionDefenseAvailable(p)
  const scorpion = (options.scorpion ?? p.coreRules === 'automatic') && options.enemy?.id === enemyId && scorpionDefenseAvailable(p, options.enemy)
  const sources = [...(focus ? [t('Predatore Furtivo +2')] : []), ...(companion ? [t('Uniti nella Battaglia +2')] : []), ...(scorpion ? [t('Posa dello Scorpione +2')] : []), ...(options.shield ? [t('Scudo della Natura +{shield}', { shield: options.shield })] : [])]
  return { evasion: pcStats(p).evasion + (focus ? 2 : 0) + (companion ? 2 : 0) + (scorpion ? 2 : 0) + (options.shield ?? 0), sources }
}
