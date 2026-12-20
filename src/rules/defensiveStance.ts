import type { PC } from '../types.ts'
import { tierOfLevel } from './constants.ts'
import { hfOf, isMartialArtist } from './hopeFear.ts'

/** Difensiva richiede la posa conosciuta e attiva di un Artista Marziale dal rango 2. */
export function defensiveStanceAvailable(pc: PC): boolean {
  const hf = hfOf(pc)
  return !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax && Number.isInteger(pc.level) && pc.level >= 2 && pc.level <= 10 && tierOfLevel(pc.level) >= 2 && isMartialArtist(pc) && hf.activeStance === 'defensive' && Array.isArray(hf.stances) && hf.stances.includes('defensive')
}

/** Vantaggio e svantaggio si annullano; altre fonti di svantaggio non aggiungono dadi. */
export function defensiveAttackAdvantage(pc: PC, advantage: -1 | 0 | 1, melee: boolean, ignoreStress = false): -1 | 0 | 1 {
  return melee && !ignoreStress && defensiveStanceAvailable(pc) ? advantage === 1 ? 0 : -1 : advantage
}
