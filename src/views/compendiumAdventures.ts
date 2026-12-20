import type { CampaignAdventure } from '../types.ts'

type Kind = 'adversaryIds' | 'environmentIds'

/** Avventure della campagna che hanno almeno un avversario (o ambiente) nel compendio */
export function adventuresUsing(adventures: CampaignAdventure[] | undefined, kind: Kind): CampaignAdventure[] {
  return (adventures ?? []).filter((a) => a[kind].length > 0)
}

/** Titoli delle avventure che usano ciascun elemento, per l'etichetta nell'elenco del compendio */
export function adventureTitlesById(adventures: CampaignAdventure[] | undefined, kind: Kind): Map<string, string[]> {
  const titles = new Map<string, string[]>()
  for (const a of adventures ?? []) for (const id of new Set(a[kind])) titles.set(id, [...(titles.get(id) ?? []), a.title])
  return titles
}

/** Filtro per avventura: stringa vuota tiene tutto, altrimenti solo gli elementi collegati a quell'avventura */
export function inAdventure(adventures: CampaignAdventure[] | undefined, kind: Kind, adventureId: string, id: string): boolean {
  if (!adventureId) return true
  return (adventures ?? []).some((a) => a.adventureId === adventureId && a[kind].includes(id))
}
