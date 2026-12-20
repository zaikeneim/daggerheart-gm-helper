import type { Campaign, CampaignAdventure, PC } from '../types.ts'

/**
 * Gruppo dell'avventura: ogni avventura della campagna può avere i suoi PG partecipanti.
 * Al tavolo (sessione, dadi, riposi, scontro, schermo giocatori) contano quelli dell'avventura
 * attiva; senza elenco, o senza avventura attiva, giocano tutti i PG della campagna.
 */

export function activeAdventure(campaign: Pick<Campaign, 'adventures'>): CampaignAdventure | undefined {
  return campaign.adventures?.find((a) => a.status === 'active')
}

/** PG dell'avventura (solo quelli che esistono ancora); null = tutti */
export function adventurePcIds(link: CampaignAdventure | undefined, pcs: PC[]): string[] | null {
  if (!link?.pcIds) return null
  return link.pcIds.filter((id) => pcs.some((p) => p.id === id))
}

export function pcsInPlay(pcs: PC[], campaign: Pick<Campaign, 'adventures'>): PC[] {
  const ids = adventurePcIds(activeAdventure(campaign), pcs)
  return pcs.filter((p) => p.permanentDeparture === undefined && (!ids || ids.includes(p.id)))
}

/** Mette o toglie un PG dal gruppo dell'avventura (la prima scelta parte da «tutti») */
export function togglePcInAdventure(link: CampaignAdventure, pcId: string, allPcIds: string[]): CampaignAdventure {
  const current = link.pcIds ?? allPcIds
  const next = current.includes(pcId) ? current.filter((id) => id !== pcId) : [...current, pcId]
  // tutti dentro: torna «tutti», così anche i PG nuovi entrano da soli
  return { ...link, pcIds: allPcIds.every((id) => next.includes(id)) ? undefined : next }
}

/** PG nuovi nella campagna: entrano nell'avventura attiva se questa ha un gruppo proprio */
export function withNewPcs(campaign: Campaign, pcIds: string[]): Campaign {
  const link = activeAdventure(campaign)
  if (!link?.pcIds || pcIds.length === 0) return campaign
  return {
    ...campaign,
    adventures: (campaign.adventures ?? []).map((a) => (a === link ? { ...a, pcIds: [...new Set([...(a.pcIds ?? []), ...pcIds])] } : a)),
  }
}

/**
 * PG appena entrati nella campagna per una certa avventura: ne formano il gruppo (se la campagna
 * aveva già altri PG) o vi si aggiungono, e non entrano nei gruppi delle altre avventure.
 */
export function assignToAdventure(campaign: Campaign, adventureId: string, ids: string[], hadPcs: boolean): Campaign {
  if (ids.length === 0) return campaign
  return {
    ...campaign,
    adventures: (campaign.adventures ?? []).map((a) => {
      if (a.adventureId === adventureId) {
        if (a.pcIds) return { ...a, pcIds: [...new Set([...a.pcIds, ...ids])] }
        return hadPcs ? { ...a, pcIds: [...ids] } : a
      }
      return a.pcIds ? { ...a, pcIds: a.pcIds.filter((id) => !ids.includes(id)) } : a
    }),
  }
}
