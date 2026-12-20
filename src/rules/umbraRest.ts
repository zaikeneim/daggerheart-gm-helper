import type { Campaign, PC } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { challengeAvailable } from './classRoll.ts'
import { rollDie, type Rng } from './dice.ts'

export const umbraRestAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['the-age-of-umbra']
export interface UmbraDie { sides: 12 | 20; value?: number }
export interface UmbraRolls { gm: number; watchers: { id: string; name: string; sides: 12 | 20; value: number }[] }
export interface UmbraOutcome { fear: number; hope: boolean; note: string }

/** Dadi isolati di fine interludio: nessun premio di un tiro azione e nessun costo di trasformazione. */
export function prepareUmbraRolls(pcs: PC[], watcherIds: string[], gm: number | undefined, dice: Record<string, UmbraDie>, rng: Rng = Math.random): { rolls?: UmbraRolls; problem?: string } {
  if (gm !== undefined && (!Number.isSafeInteger(gm) || gm < 1 || gm > 12)) return { problem: 'Oscurità in Agguato richiede un d12 da 1 a 12.' }
  if (new Set(watcherIds).size !== watcherIds.length || Object.keys(dice).length !== watcherIds.length || Object.keys(dice).some((id) => !watcherIds.includes(id))) return { problem: 'Le sentinelle non corrispondono alle mosse Veglia del riposo.' }
  for (const id of watcherIds) {
    const pc = pcs.find((p) => p.id === id), die = dice[id]
    if (!pc || pc.dead || pc.unconscious || !die || ![12, 20].includes(die.sides) || (die.sides === 20 && !challengeAvailable(pc))) return { problem: 'Sentinella o Dado Speranza non disponibile dopo i recuperi del riposo.' }
    if (die.value !== undefined && (!Number.isSafeInteger(die.value) || die.value < 1 || die.value > die.sides)) return { problem: 'Inserisci un risultato intero valido per ogni Dado Speranza.' }
  }
  return { rolls: { gm: gm ?? rollDie(12, rng), watchers: watcherIds.map((id) => ({ id, name: pcs.find((p) => p.id === id)!.name, sides: dice[id].sides, value: dice[id].value ?? rollDie(dice[id].sides, rng) })) } }
}

/** La sostituzione è una scelta successiva ai dadi; risultati fuori tabella richiedono un esito concordato. */
export function settleUmbraRolls(rolls: UmbraRolls, replace: boolean, agreed?: number): { outcome?: UmbraOutcome; problem?: string } {
  if (!Number.isSafeInteger(rolls.gm) || rolls.gm < 1 || rolls.gm > 12 || rolls.watchers.some((w) => ![12, 20].includes(w.sides) || !Number.isSafeInteger(w.value) || w.value < 1 || w.value > w.sides)) return { problem: 'Dadi dell’Oscurità non validi.' }
  if (replace && !rolls.watchers.length) return { problem: 'Nessuna sentinella ha scelto Veglia.' }
  const raw = replace ? Math.max(...rolls.watchers.map((w) => w.value)) : rolls.gm
  const value = raw > 12 ? agreed : raw
  if (!Number.isSafeInteger(value) || value! < 1 || value! > 12) return { problem: 'Il risultato supera la tabella d12: concorda con il GM quale esito applicare, oppure conserva il dado del GM.' }
  const fear = value! <= 2 ? 0 : value! <= 5 ? 2 : value! <= 9 ? 1 : 0
  const text = value! <= 2 ? 'Un avversario scelto dal GM dà inizio al conflitto: descrivilo al tavolo' : value! <= 5 ? 'Una presenza terrificante segue il gruppo: +2 Paure' : value! <= 9 ? 'L’oscurità si intensifica: +1 Paura' : value! <= 11 ? 'Riposo indisturbato: nessun effetto aggiuntivo' : 'Presagio di speranza: +1 Speranza a ogni PG del gruppo'
  return { outcome: { fear, hope: value === 12, note: `Oscurità in Agguato: GM ${rolls.gm}${rolls.watchers.length ? `; Veglia ${rolls.watchers.map((w) => `${w.name} d${w.sides}=${w.value}`).join(', ')}` : ''}; ${replace ? `sostituito con ${raw}` : 'conservato il dado del GM'}${raw > 12 ? `; esito concordato ${value}` : ''}. ${text}.` } }
}
