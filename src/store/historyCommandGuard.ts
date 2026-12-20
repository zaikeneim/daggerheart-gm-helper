import { PERSIST_KEY, useStore } from './useStore.ts'
import { readPersistedRaw } from './layeredStorage.ts'

const sections = {
  storico: { reopen: 'lo storico', location: 'allo storico' },
  calendario: { reopen: 'il calendario', location: 'al calendario' },
  agenda: { reopen: 'la data del prossimo incontro', location: 'all’agenda' },
  sessione: { reopen: 'la sessione', location: 'alla sessione' },
}
type Section = keyof typeof sections
type StoredState = Pick<ReturnType<typeof useStore.getState>, 'activeCampaignId' | 'campaign' | 'playerScreen' | 'session'>

const stamp = (state: StoredState, section: Section) => JSON.stringify([
  state.activeCampaignId, state.campaign, state.playerScreen, ...(section === 'agenda' || section === 'sessione' ? [state.session] : []),
])
export const historyCommandStamp = (section: Section = 'storico') => stamp(useStore.getState(), section)

/** Lo storico riscrive la campagna: non deve sovrascrivere modifiche di un’altra finestra. */
export function historyCommandProblem(expected: string, section: Section = 'storico'): string | null {
  const context = sections[section]
  const changed = section === 'agenda'
    ? 'Campagna, sessione o schermo giocatori modificati. Riapri la data del prossimo incontro prima di salvare.'
    : `Campagna o schermo giocatori modificati. Riapri ${context.reopen} prima di salvare: nessuna modifica applicata.`
  const unavailable = `Salvataggio non leggibile: nessuna modifica ${context.location} applicata.`
  if (historyCommandStamp(section) !== expected) return changed
  try {
    const saved = JSON.parse(readPersistedRaw(PERSIST_KEY))
    // Al primo avvio lo storico può essere la prima scrittura: nessun salvataggio esiste ancora.
    if (!saved.state && !Object.keys(localStorage).some((key) => key === PERSIST_KEY || key.startsWith(`${PERSIST_KEY}:`))) return null
    if (!saved.state) return unavailable
    if (stamp(saved.state, section) !== expected) return changed
  } catch { return unavailable }
  return null
}
