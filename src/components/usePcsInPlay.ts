import { useShallow } from 'zustand/react/shallow'
import { pcsInPlay } from '../rules/party.ts'
import { useStore } from '../store/useStore.ts'
import type { PC } from '../types.ts'

/** PG al tavolo: quelli dell'avventura attiva, o tutti se l'avventura non ha un gruppo proprio */
export function usePcsInPlay(): PC[] {
  return useStore(useShallow((s) => pcsInPlay(s.pcs, s.campaign)))
}
