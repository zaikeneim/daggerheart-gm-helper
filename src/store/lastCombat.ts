import { create } from 'zustand'
import type { CombatSummary } from '../rules/combatSummary.ts'

/** Riepilogo dell'ultimo scontro terminato, per stamparlo dopo: resta finché la pagina è aperta */
export const useLastCombat = create<{ summary: CombatSummary | null }>(() => ({ summary: null }))
