import type { Campaign } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { MAX_FEAR } from './constants.ts'
import { rollDie, type Rng } from './dice.ts'
import { prepareJourneyWater, type JourneyWaterDraft, type JourneyWaterRequest, type JourneyWaterResult } from './journeyWater.ts'
import { t } from '../i18n/i18n.ts'

export interface JourneyEncounterDraft { terrain: number; sides: 4 | 6 | 8; dice: number[]; water?: JourneyWaterDraft }
export interface JourneyEncounterRequest { terrain: number; sides: 4 | 6 | 8; values?: number[]; confirmed: boolean; water?: JourneyWaterRequest }
export interface JourneyEncounterConfirmation { confirmed: boolean; force: boolean; forceConfirmed: boolean }

export const journeyEncountersAvailable = (campaign: Campaign): boolean => presetFor(campaign.frame?.id) === FRAME_PRESETS['journey-to-horizon']

function encounterDiceProblem(terrain: number, sides: number, values?: number[]): string | null {
  if (!Number.isInteger(terrain) || terrain < 0 || terrain > 4 || ![4, 6, 8].includes(sides)) return t('Terreno o dado incontro non valido.')
  if (values !== undefined && (!Array.isArray(values) || values.length !== terrain || values.some((n) => !Number.isInteger(n) || n < 1 || n > sides))) return t('Inserisci esattamente {terrain} risultati interi tra 1 e {sides}.', { terrain, sides })
  return null
}

/** Ricostruisce i fatti della traversata senza ritirare il meteo o fidarsi della nota salvata. */
function checkedWaterDraft(terrain: number, water: JourneyWaterDraft): JourneyWaterResult {
  const problem = t('Ricevuta del viaggio via acqua non coerente: riapri la traversata.')
  if (!water || typeof water !== 'object' || Array.isArray(water) || !['river-downstream', 'river-upstream', 'ocean'].includes(water.mode)
    || water.terrain !== terrain || water.mode === 'ocean' && water.weather === undefined) return { problem }
  const prepared = prepareJourneyWater({
    mode: water.mode, terrain: terrain + Number(water.mode === 'river-downstream'),
    confirmed: true, boatConfirmed: true, navigableConfirmed: true, shipConfirmed: true,
    ...(water.weather !== undefined ? { weatherValue: water.weather } : {}),
  }, () => { throw new Error(t('Il meteo della traversata deve essere già risolto.')) })
  if (!prepared.draft) return { problem: prepared.problem ?? problem }
  if (prepared.draft.terrain !== terrain || prepared.draft.days !== water.days || prepared.draft.weather !== water.weather) return { problem }
  return prepared
}

/** Un controllo per il nuovo esagono, senza premi di Dualità né scelta automatica dell'incontro. */
export function prepareJourneyEncounter(request: JourneyEncounterRequest, rng: Rng = Math.random): { draft?: JourneyEncounterDraft; problem?: string } {
  if (!request.confirmed) return { problem: t('Conferma l’ingresso in un nuovo esagono, non ancora risolto.') }
  const problem = encounterDiceProblem(request.terrain, request.sides, request.values)
  if (problem) return { problem }
  let water: JourneyWaterDraft | undefined
  if (request.water !== undefined) {
    if (!request.water || typeof request.water !== 'object' || Array.isArray(request.water)) return { problem: t('Presupposti del viaggio via acqua non validi.') }
    if (request.terrain !== request.water.terrain - Number(request.water.mode === 'river-downstream')) return { problem: t('Il terreno incontri deve corrispondere al terreno effettivo della traversata.') }
    const prepared = prepareJourneyWater(request.water, rng)
    if (!prepared.draft) return { problem: prepared.problem }
    water = prepared.draft
  }
  return { draft: { terrain: request.terrain, sides: request.sides, dice: request.values ? [...request.values] : Array.from({ length: request.terrain }, () => rollDie(request.sides, rng)), ...(water ? { water } : {}) } }
}

/** La Paura forza soltanto un controllo senza 1; costo e registrazione restano una sola risoluzione. */
export function settleJourneyEncounter(draft: JourneyEncounterDraft, fear: number, request: JourneyEncounterConfirmation): { fear?: number; encounter?: boolean; note?: string; problem?: string } {
  const problem = encounterDiceProblem(draft.terrain, draft.sides, draft.dice)
  if (problem) return { problem }
  const water = draft.water !== undefined ? checkedWaterDraft(draft.terrain, draft.water) : undefined
  if (water?.problem) return { problem: water.problem }
  if (!request.confirmed) return { problem: t('Conferma l’esito prima di registrarlo.') }
  if (!Number.isInteger(fear) || fear < 0 || fear > MAX_FEAR) return { problem: t('Riserva di Paura non valida: nessun costo applicato.') }
  const rolledEncounter = draft.dice.includes(1)
  if (request.force && (rolledEncounter || !request.forceConfirmed || fear < 1)) return { problem: rolledEncounter ? t('L’incontro è già scattato: non spendere Paura.') : !request.forceConfirmed ? t('Conferma separatamente la spesa di 1 Paura.') : t('Serve 1 Paura per avviare comunque l’incontro.') }
  const encounter = rolledEncounter || request.force
  return { fear: fear - (request.force ? 1 : 0), encounter, note: t('Viaggio · incontro: {terrain}d{sides} [{v}] · {rolledEncounter}. {draft}', { terrain: draft.terrain, sides: draft.sides, v: draft.dice.join(', '), rolledEncounter: rolledEncounter ? t('incontro, almeno un 1') : request.force ? t('incontro deciso dal GM, spesa 1 Paura') : t('nessun incontro'), draft: water?.draft ? water.draft.note : t('Cammino · terra: {terrain} giorni per l’esagono.', { terrain: draft.terrain }) }) }
}
