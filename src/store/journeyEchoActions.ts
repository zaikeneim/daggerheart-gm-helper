import { initializeJourneyEchoes, prepareJourneyEcho, type JourneyEchoRequest, type JourneyEchoResult } from '../rules/journeyEchoes.ts'
import { journeyEncountersAvailable } from '../rules/journeyEncounters.ts'
import { pcsInPlay } from '../rules/party.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { LOG_LIMIT, PERSIST_KEY, uid, useStore } from './useStore.ts'
import { withRestUndo } from './undo.ts'
import { t } from '../i18n/i18n.ts'

export function journeyEchoStamp(): string {
  const state = useStore.getState()
  return JSON.stringify({ table: rollCommandStamp(), catalogs: JSON.stringify([state.domainCards, state.customClasses]) })
}

function journeyEchoProblem(expected: string): string | null {
  const changed = t('Tavolo o compendio modificato in un’altra finestra. Riapri gli Echi: nessun avanzamento applicato.')
  if (typeof expected !== 'string' || journeyEchoStamp() !== expected) return changed
  try {
    const { table, catalogs } = JSON.parse(expected)
    const saved = readPersistedFields(PERSIST_KEY, ['domainCards', 'customClasses'])
    if (typeof table !== 'string' || typeof catalogs !== 'string' || !saved || JSON.stringify([saved.domainCards, saved.customClasses]) !== catalogs) return changed
    return rollCommandProblem(table)
  } catch { return t('Salvataggio non leggibile: nessun avanzamento applicato.') }
}

/** La storia pregressa viene dichiarata, senza ricostruire o applicare avanzamenti. */
export function initializeJourneyEchoesCommand(expected: string, names: string[], confirmed: boolean): string | null {
  const stale = journeyEchoProblem(expected)
  if (stale) return stale
  const state = useStore.getState()
  if (!journeyEncountersAvailable(state.campaign)) return t('Gli Echi richiedono il modello Cammino verso l’Orizzonte.')
  if (state.campaign.journeyEchoes !== undefined) return t('La storia degli Echi è già inizializzata: non sovrascriverla.')
  if (confirmed !== true) return t('Conferma esplicitamente gli Echi già posseduti dal gruppo.')
  let result: JourneyEchoResult
  try {
    const groupIds = pcsInPlay(state.pcs, state.campaign).map((pc) => pc.id)
    result = initializeJourneyEchoes(state.pcs, groupIds, names, () => uid('echo-state'))
  } catch { return t('Dati del gruppo non validi: nessun Eco registrato.') }
  if (!result.state) return result.problem ?? t('Storia degli Echi non registrata.')
  withRestUndo(() => useStore.setState({ campaign: { ...state.campaign, journeyEchoes: result.state! },
    log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: t('Echi già posseduti registrati dal GM: {v}. Nessun avanzamento applicato.', { v: result.state!.echoes.map((echo) => echo.name).join('; ') }) }, ...state.log].slice(0, LOG_LIMIT),
  }), useStore, ['journeyEchoes'], t('Storia degli Echi'))
  return null
}

/** Un’unica conferma pubblica la nuova Eco e tutti gli avanzamenti già validati. */
export function applyJourneyEchoCommand(expected: string, request: JourneyEchoRequest): string | null {
  const stale = journeyEchoProblem(expected)
  if (stale) return stale
  const state = useStore.getState()
  if (!journeyEncountersAvailable(state.campaign)) return t('Gli Echi richiedono il modello Cammino verso l’Orizzonte.')
  if (state.campaign.journeyEchoes === undefined) return t('Registra e conferma prima gli Echi già posseduti dal gruppo.')
  let result: JourneyEchoResult
  try {
    const groupIds = pcsInPlay(state.pcs, state.campaign).map((pc) => pc.id)
    result = prepareJourneyEcho(state.campaign.journeyEchoes, state.pcs, groupIds, state.domainCards, request, () => uid('echo-state'))
  } catch { return t('Dati degli Echi o del gruppo non validi: nessun avanzamento applicato.') }
  if (!result.state || !result.pcs) return result.problem ?? t('Eco e avanzamenti non applicati.')
  withRestUndo(() => useStore.setState({ pcs: result.pcs!, campaign: { ...state.campaign, journeyEchoes: result.state! },
    log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: result.notes!.join(' ') }, ...state.log].slice(0, LOG_LIMIT),
  }), useStore, ['journeyEchoes'], t('Eco dell’Anima'))
  return null
}
