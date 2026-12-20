import type { PC } from '../types.ts'
import { withProficiency } from './dice.ts'
import { pcStats } from './equipment.ts'
import { hopeFearStage, isMartialArtist } from './hopeFear.ts'
import { spendHfCosts } from './hopeFearCosts.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export function spiritualCannonAvailable(pc: PC): boolean {
  return isMartialArtist(pc) && hopeFearStage(pc, 'brawler') !== 'foundation'
}

/** È un attacco di Istinto, non un Tiro Incantesimo né un attacco con arma. */
export function spiritualCannonAttack(pc: PC) {
  const stats = pcStats(pc)
  return spiritualCannonAvailable(pc) ? {
    name: t('Cannone Spirituale'), trait: 'instinct' as const,
    modifier: stats.traits.instinct + stats.attackBonus,
    damage: withProficiency('d20+3', stats.proficiency), warnings: [],
  } : null
}

/** Preparazione pura: nessun dado, salvataggio o consumo degli altri benefici. */
export function prepareSpiritualCannon(pc: PC, confirmed: boolean, reaction: boolean, applyResources: boolean): { pc?: PC; problem?: string } {
  if (!spiritualCannonAvailable(pc)) return { problem: t('Cannone Spirituale richiede la Specializzazione di Artista Marziale.') }
  if (pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax) return { problem: t('Il PG non può agire: verifica la scheda.') }
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!applyResources) return { problem: t('Cannone Spirituale richiede Applica Speranza/Paura attivo per pagare il Focus.') }
  if (reaction) return { problem: t('Cannone Spirituale è un tiro azione, non una reazione.') }
  if (!confirmed) return { problem: t('Conferma un avversario entro Lontana prima di usare Cannone Spirituale.') }
  if (!Number.isSafeInteger(pcStats(pc).proficiency) || pcStats(pc).proficiency < 1) return { problem: t('Competenza non valida: nessun Focus speso.') }
  return spendHfCosts(pc, { focus: 1 }, pcStats(pc).armorScore)
}
