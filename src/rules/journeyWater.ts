import { rollDie, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export type JourneyWaterMode = 'river-downstream' | 'river-upstream' | 'ocean'
export interface JourneyWaterRequest {
  mode: JourneyWaterMode
  /** Terreno originale dell’esagono: determina anche i giorni di base. */
  terrain: number
  confirmed: boolean
  boatConfirmed: boolean
  navigableConfirmed: boolean
  shipConfirmed: boolean
  weatherValue?: number
}
export interface JourneyWaterDraft {
  mode: JourneyWaterMode
  terrain: number
  days: number
  weather?: number
  note: string
}
export interface JourneyWaterResult { draft?: JourneyWaterDraft; problem?: string }

/** HF p. 183: una traversata di esagono, senza costi, incontro o aggiornamento del calendario. */
export function prepareJourneyWater(request: JourneyWaterRequest, rng: Rng = Math.random): JourneyWaterResult {
  if (!request || typeof request !== 'object' || Array.isArray(request) || !['river-downstream', 'river-upstream', 'ocean'].includes(request.mode)) return { problem: t('Modalità di viaggio via acqua non valida.') }
  if (!Number.isSafeInteger(request.terrain) || request.terrain < 1 || request.terrain > 4) return { problem: t('Il terreno di base deve essere un intero da 1 a 4.') }
  if ([request.confirmed, request.boatConfirmed, request.navigableConfirmed, request.shipConfirmed].some((value) => typeof value !== 'boolean')) return { problem: t('Le conferme del viaggio devono essere esplicite e valide.') }
  if (request.confirmed !== true) return { problem: t('Conferma l’ingresso nel nuovo esagono prima di preparare la traversata.') }
  if (request.mode !== 'ocean') {
    if (request.boatConfirmed !== true || request.navigableConfirmed !== true) return { problem: t('Il GM deve confermare un corso d’acqua navigabile e un passaggio in barca.') }
    if (request.weatherValue !== undefined) return { problem: t('Il d4 meteorologico riguarda soltanto gli esagoni oceanici.') }
    const downstream = request.mode === 'river-downstream'
    const terrain = request.terrain - Number(downstream), days = downstream ? terrain : request.terrain + 1
    return { draft: { mode: request.mode, terrain, days, note: t('Cammino · fiume {downstream}: terreno {terrain}, {days} giorni.{days2}', { downstream: downstream ? t('seguendo la corrente') : t('risalendo la corrente'), terrain, days, days2: days === 0 ? t(' La riduzione porta terreno e durata a zero; navigabilità confermata dal GM.') : '' }) } }
  }
  if (request.shipConfirmed !== true) return { problem: t('Conferma un passaggio su una nave prima della traversata oceanica.') }
  if (request.weatherValue !== undefined && (!Number.isSafeInteger(request.weatherValue) || request.weatherValue < 1 || request.weatherValue > 4)) return { problem: t('Il d4 meteorologico deve essere un intero da 1 a 4.') }
  let weather = request.weatherValue
  if (weather === undefined) {
    if (typeof rng !== 'function') return { problem: t('Generatore del dado meteorologico non valido.') }
    let sample: number
    try { sample = rng() } catch { return { problem: t('Il dado meteorologico non è disponibile: nessuna traversata preparata.') } }
    if (typeof sample !== 'number' || !Number.isFinite(sample) || sample < 0 || sample >= 1) return { problem: t('Risultato del generatore meteorologico non valido.') }
    weather = rollDie(4, () => sample)
  }
  return { draft: { mode: request.mode, terrain: request.terrain, days: weather, weather, note: t('Cammino · oceano: d4 meteorologico {weather}, {weather2} giorni per l’esagono; terreno di base {terrain}.', { weather, weather2: weather, terrain: request.terrain }) } }
}
