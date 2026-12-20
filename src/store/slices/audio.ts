/** Atmosfera: biblioteca audio (condivisa tra le campagne) e atmosfere salvate (per campagna) */
import { atmosphereOf } from '../../audio/atmosphere.ts'
import type { CampaignAtmosphere } from '../../types.ts'
import { type State, type StoreSet, type StoreGet } from '../core.ts'

type AudioActions = 'addAudioTracks' | 'updateAudioTrack' | 'removeAudioTrack' | 'saveMood' | 'removeMood' | 'setAtmosphereLink' | 'setAtmosphereAuto'

export const audioSlice = (set: StoreSet, _get: StoreGet): Pick<State, AudioActions> => {
  const patchAtmosphere = (fn: (a: CampaignAtmosphere) => CampaignAtmosphere) =>
    set((s) => ({ campaign: { ...s.campaign, atmosphere: fn(atmosphereOf(s.campaign)) } }))
  return {
    addAudioTracks: (tracks) => set((s) => ({ audioTracks: [...s.audioTracks.filter((t) => !tracks.some((x) => x.id === t.id)), ...tracks] })),
    updateAudioTrack: (id, patch) => set((s) => ({ audioTracks: s.audioTracks.map((t) => (t.id === id ? { ...t, ...patch, id } : t)) })),
    removeAudioTrack: (id) =>
      set((s) => {
        const a = atmosphereOf(s.campaign)
        return {
          audioTracks: s.audioTracks.filter((t) => t.id !== id),
          // le atmosfere della campagna attiva non la citano più; nelle altre resta un riferimento ignorato
          campaign: {
            ...s.campaign,
            atmosphere: {
              ...a,
              moods: a.moods.map((m) => ({ ...m, musicIds: m.musicIds.filter((x) => x !== id), ambients: m.ambients.filter((x) => x.trackId !== id) })),
              auto: {
                ...a.auto,
                tensionTrackId: a.auto.tensionTrackId === id ? null : a.auto.tensionTrackId,
                deathMoveTrackId: a.auto.deathMoveTrackId === id ? null : a.auto.deathMoveTrackId,
              },
            },
          },
        }
      }),
    saveMood: (mood) => patchAtmosphere((a) => ({ ...a, moods: a.moods.some((m) => m.id === mood.id) ? a.moods.map((m) => (m.id === mood.id ? mood : m)) : [...a.moods, mood] })),
    removeMood: (id) =>
      patchAtmosphere((a) => ({
        ...a,
        moods: a.moods.filter((m) => m.id !== id),
        links: Object.fromEntries(Object.entries(a.links).filter(([, v]) => v !== id)),
        auto: { ...a.auto, combatId: a.auto.combatId === id ? null : a.auto.combatId, restId: a.auto.restId === id ? null : a.auto.restId },
      })),
    setAtmosphereLink: (key, moodId) =>
      patchAtmosphere((a) => {
        const links = { ...a.links }
        if (moodId) links[key] = moodId
        else delete links[key]
        return { ...a, links }
      }),
    setAtmosphereAuto: (patch) => patchAtmosphere((a) => ({ ...a, auto: { ...a.auto, ...patch } })),
  }
}
