import { navigate } from '../router.ts'

/** Schede della vista Campagna e il loro nome nell'indirizzo (`#/campagna/avventura`) */
export type CampaignTab = 'frame' | 'adventure' | 'sessionZero' | 'history' | 'calendar' | 'map' | 'locations' | 'npcs' | 'tools'

export const CAMPAIGN_TAB_SLUG: Record<CampaignTab, string> = {
  frame: 'modello',
  adventure: 'avventura',
  sessionZero: 'sessione-zero',
  history: 'storico',
  calendar: 'calendario',
  map: 'mappa',
  locations: 'luoghi',
  npcs: 'png',
  tools: 'strumenti',
}

/** Apre la vista Campagna sulla scheda indicata (es. «Apri l'avventura» dalla vista Sessione) */
export function openCampaignTab(tab: CampaignTab): void {
  navigate({ view: 'campaign', tab: CAMPAIGN_TAB_SLUG[tab] })
}
