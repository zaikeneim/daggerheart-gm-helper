/** Diario, note, impostazioni, schermo giocatori, promemoria del backup e nuova sessione */
import { resetPcTokens } from '../../rules/campaign.ts'
import { hasDoomTrack } from '../../rules/hopeFear.ts'
import { afterRoll } from '../../rules/rollRequest.ts'
import { refreshesOn } from '../../rules/equipment.ts'
import { applyPcEvent } from '../../rules/effects.ts'
import { endSceneExpansion } from '../../rules/hopeFear.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { resetAdversaryScene } from '../../rules/adversaryPools.ts'
import { endWeredragonScene } from '../../rules/weredragon.ts'
import { uid, LOG_LIMIT, type State, type StoreSet, type StoreGet } from '../core.ts'

export const sessionSlice = (set: StoreSet, get: StoreGet): Pick<State, 'markBackupDone' | 'snoozeBackupReminder' | 'setPlayerScreen' | 'setLastRoll' | 'addLog' | 'clearLog' | 'setNotes' | 'setSettings' | 'newSession' | 'resetSpotlight' | 'endScene'> => ({
  markBackupDone: () => set({ lastBackupAt: Date.now(), backupReminderSnoozedUntil: null }),
  snoozeBackupReminder: (days) => set({ backupReminderSnoozedUntil: Date.now() + days * 24 * 60 * 60 * 1000 }),
  setPlayerScreen: (patch) => set((s) => ({ playerScreen: { ...s.playerScreen, ...patch, ...((patch.image && patch.image !== 'map') || patch.blackout || patch.rollRequest || patch.deathMove ? { mapPointer: null } : {}) } })),
  setLastRoll: (roll) =>
    set((s) => {
      const lastRoll = roll ? { ...roll, ts: Date.now() } : null
      // la richiesta di tiro sullo schermo giocatori si chiude quando arriva il tiro atteso
      const request = roll ? afterRoll(s.playerScreen.rollRequest, roll.who, pcsInPlay(s.pcs, s.campaign).filter((pc) => !pc.dead).map((pc) => pc.name)) : s.playerScreen.rollRequest
      return request === s.playerScreen.rollRequest ? { lastRoll } : { lastRoll, playerScreen: { ...s.playerScreen, rollRequest: request } }
    }),

  addLog: (kind, text, data) =>
    set((s) => ({ log: [{ id: uid('log'), ts: Date.now(), kind, text, ...(data ? { data } : {}) }, ...s.log].slice(0, LOG_LIMIT) })),
  clearLog: () => set({ log: [] }),

  setNotes: (notes) => set({ notes }),
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  newSession: () => {
    // le capacità "una volta per sessione" tornano disponibili; i segnalini di campagna si azzerano
    const { trackers, fearGain } = resetPcTokens(get().campaign.trackers)
    set((s) => ({
      session: s.session + 1,
      pcs: s.pcs.map((p) => { const next = applyPcEvent(p, 'session'); return { ...next, spotlight: 0, domainCards: next.domainCards.map((d) => !d.usage && d.exhausted && refreshesOn(d.card.text, 'session') ? { ...d, exhausted: false } : d) } }),
      campaign: { ...s.campaign, trackers, nextSessionDate: undefined },
    }))
    if (fearGain) get().changeFear(fearGain, 'segnalini di campagna convertiti')
    get().addLog('note', `— Inizio sessione ${get().session} —`)
    if (hasDoomTrack(get().campaign.trackers)) get().addLog('note', 'Tracciato della Rovina: segna la casella della sessione conclusa (rango del gruppo o inferiore)')
  },
  resetSpotlight: () => set((s) => ({ pcs: s.pcs.map((p) => ({ ...p, spotlight: 0 })) })),
  endScene: () => set((s) => {
    const ids = new Set(pcsInPlay(s.pcs, s.campaign).map((p) => p.id))
    return { campaign: endWeredragonScene(s.campaign), pcs: s.pcs.map((p) => ids.has(p.id) ? { ...applyPcEvent(endSceneExpansion(p), 'scene'), spotlight: 0 } : p), ...(s.combat ? { combat: resetAdversaryScene(s.combat) } : {}) }
  }),
})
