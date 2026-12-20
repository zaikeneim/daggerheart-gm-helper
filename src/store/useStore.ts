import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaultPlayerScreen, initialData, PERSIST_KEY, type State, STORE_VERSION } from './core.ts'
import { createLayeredStorage } from './layeredStorage.ts'
import { setCustomClasses } from '../rules/classes.ts'
import { migrateState } from './migrations.ts'
import { sessionSlice } from './slices/session.ts'
import { pcsSlice } from './slices/pcs.ts'
import { fearSlice } from './slices/fear.ts'
import { librarySlice } from './slices/library.ts'
import { campaignSlice } from './slices/campaign.ts'
import { adventuresSlice } from './slices/adventures.ts'
import { combatSlice } from './slices/combat.ts'
import { countdownsSlice } from './slices/countdowns.ts'
import { backupSlice } from './slices/backup.ts'
import { audioSlice } from './slices/audio.ts'
import { withColossusState } from './colossusState.ts'

// L'API resta quella di sempre: chi importa da useStore.ts trova tipi e utilità qui
export * from './core.ts'
export { migrateState } from './migrations.ts'

/** Lo store dell'app: stato iniziale più le azioni, divise per argomento in `slices/` */
export const useStore = create<State>()(
  withColossusState(persist(
    (set, get) => ({
      ...initialData,
      playerScreen: defaultPlayerScreen(),
      lastRoll: null,
      lastBackupAt: null,
      backupReminderSnoozedUntil: null,
      ...sessionSlice(set, get),
      ...pcsSlice(set, get),
      ...fearSlice(set, get),
      ...librarySlice(set, get),
      ...campaignSlice(set, get),
      ...adventuresSlice(set, get),
      ...combatSlice(set, get),
      ...countdownsSlice(set, get),
      ...backupSlice(set, get),
      ...audioSlice(set, get),
    }),
    {
      name: PERSIST_KEY,
      version: STORE_VERSION,
      // un campo per chiave, riscritto solo quando cambia; senza localStorage (test in Node) persist resta spento
      storage: createLayeredStorage<Partial<State>>(() => localStorage),
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as Partial<State>,
      migrate: (persisted, version) => migrateState(persisted as Record<string, unknown>, version) as unknown as State,
    },
  )),
)

// le regole sono funzioni pure: il registro delle classi della casa segue lo store
setCustomClasses(useStore.getState().customClasses)
useStore.subscribe((s, prev) => {
  if (s.customClasses !== prev.customClasses) setCustomClasses(s.customClasses)
})
