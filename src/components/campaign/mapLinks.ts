import { create } from 'zustand'

/**
 * Passaggio fra Luoghi e Mappa nella stessa sessione dell'app (non salvato): il segnaposto da
 * posizionare con il prossimo clic sulla mappa, e il luogo da aprire arrivando dalla mappa.
 */
export const useMapLinks = create<{
  placing: { label: string; note: string } | null
  openLocationId: string | null
}>(() => ({ placing: null, openLocationId: null }))
