import { useState } from 'react'
import { useStore } from '../../../store/useStore.ts'
import type { SavedResolution } from '../actions/types.ts'
import { rollCommandProblem, rollCommandStamp } from '../../../store/rollCommandGuard.ts'
import { useSaveStatus } from '../../../store/safeStorage.ts'
import { t } from '../../../i18n/i18n.ts'

export function useFreeRollReceipt(onReceipt?: (receipt: SavedResolution) => void) {
  const [origin] = useState(() => ({ campaignId: useStore.getState().activeCampaignId, combatId: useStore.getState().combat?.id }))
  return {
    validate: () => {
      const state = useStore.getState()
      if (state.activeCampaignId !== origin.campaignId || state.combat?.id !== origin.combatId) return t('Campagna o scontro cambiati. Conserva il risultato e avvia una nuova azione nel contesto attuale.')
      return rollCommandProblem(rollCommandStamp())
    },
    record: (total: number, outcome: string, formula?: string) => {
      if (!useSaveStatus.getState().failed) onReceipt?.({
        resolutionKind: 'free-roll', eventId: crypto.randomUUID(), ...origin,
        total, outcome, formula, melee: false, hit: false, special: false, applied: false,
      })
    },
  }
}
