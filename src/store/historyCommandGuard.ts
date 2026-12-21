import { PERSIST_KEY, useStore } from './useStore.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { t } from '../i18n/i18n.ts'

const sections = {
  storico: { reopen: t('lo storico'), location: t('allo storico') },
  calendario: { reopen: t('il calendario'), location: t('al calendario') },
  agenda: { reopen: t('la data del prossimo incontro'), location: t('all’agenda') },
  sessione: { reopen: t('la sessione'), location: t('alla sessione') },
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
    ? t('Campagna, sessione o schermo giocatori modificati. Riapri la data del prossimo incontro prima di salvare.')
    : t('Campagna o schermo giocatori modificati. Riapri {reopen} prima di salvare: nessuna modifica applicata.', { reopen: context.reopen })
  const unavailable = t('Salvataggio non leggibile: nessuna modifica {location} applicata.', { location: context.location })
  if (historyCommandStamp(section) !== expected) return changed
  try {
    const saved = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'campaign', 'playerScreen', 'session'])
    // Al primo avvio lo storico può essere la prima scrittura: nessun salvataggio esiste ancora.
    if (!saved && !Object.keys(localStorage).some((key) => key === PERSIST_KEY || key.startsWith(`${PERSIST_KEY}:`))) return null
    if (!saved) return unavailable
    if (stamp(saved as StoredState, section) !== expected) return changed
  } catch { return unavailable }
  return null
}
