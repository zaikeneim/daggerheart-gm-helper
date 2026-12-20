/**
 * Cambi automatici d'atmosfera (tutti spenti finché il GM non li accende): scena dell'avventura,
 * inizio e fine dello scontro, Paura alta, riposo, schermo nero. La decisione è una funzione pura
 * (`atmosphereCue`); `startAtmosphereDirector` la applica al motore quando lo stato cambia.
 */
import type { State } from '../store/core.ts'
import { useStore } from '../store/useStore.ts'
import { atmosphereOf, encounterLinkKey, sceneLinkKey } from './atmosphere.ts'
import { playEffect, playMood, setTension, stopAll, toggleMute, useAudio } from './engine.ts'

type Snapshot = Pick<State, 'campaign' | 'combat' | 'fear' | 'playerScreen' | 'encounters'>

export type Cue =
  | { type: 'play'; moodId: string; remember?: boolean }
  /** Torna all'atmosfera di prima (fine scontro, fine riposo); null = silenzio */
  | { type: 'restore' }
  | { type: 'tension'; on: boolean; trackId: string | null }
  | { type: 'blackout'; on: boolean }

/** Scene correnti delle avventure, per accorgersi di quale è cambiata */
function currentScenes(s: Snapshot): Map<string, string | null> {
  return new Map((s.campaign.adventures ?? []).map((a) => [a.adventureId, a.currentSceneId]))
}

/** Atmosfera dello scontro: quella collegata allo scontro preparato con lo stesso nome, o quella scelta */
export function combatMood(s: Snapshot): string | null {
  const a = atmosphereOf(s.campaign)
  const plan = s.combat && s.encounters.find((e) => e.name === s.combat!.name)
  const linked = plan ? a.links[encounterLinkKey(plan.id)] : undefined
  return linked ?? a.auto.combatId
}

/** Che cosa fare dopo un cambio di stato; vuoto se nulla riguarda l'atmosfera */
export function atmosphereCue(s: Snapshot, prev: Snapshot): Cue[] {
  const a = atmosphereOf(s.campaign)
  const cues: Cue[] = []
  const exists = (id: string | null | undefined): id is string => !!id && a.moods.some((m) => m.id === id)

  if (a.auto.scene) {
    const before = currentScenes(prev)
    for (const [adventureId, sceneId] of currentScenes(s)) {
      if (!sceneId || before.get(adventureId) === sceneId) continue
      const moodId = a.links[sceneLinkKey(adventureId, sceneId)]
      if (exists(moodId)) cues.push({ type: 'play', moodId })
    }
  }

  if (a.auto.combat) {
    if (!prev.combat && s.combat) {
      const moodId = combatMood(s)
      if (exists(moodId)) cues.push({ type: 'play', moodId, remember: true })
    } else if (prev.combat && !s.combat) cues.push({ type: 'restore' })
  }

  if (a.auto.fear && a.auto.tensionTrackId) {
    const high = (f: number) => f >= a.auto.fearThreshold
    if (high(s.fear) !== high(prev.fear)) cues.push({ type: 'tension', on: high(s.fear), trackId: a.auto.tensionTrackId })
  } else if (prev.campaign.atmosphere?.auto.fear && !a.auto.fear) cues.push({ type: 'tension', on: false, trackId: null })

  if (a.auto.blackout && s.playerScreen.blackout !== prev.playerScreen.blackout) cues.push({ type: 'blackout', on: s.playerScreen.blackout })

  return cues
}

/** Atmosfera da riprendere dopo scontro o riposo */
let resumeMood: string | null | undefined
/** Il silenzio l'ha messo lo schermo nero (e solo allora lo toglie) */
let mutedByBlackout = false

export async function applyCue(cue: Cue): Promise<void> {
  const audio = useAudio.getState()
  switch (cue.type) {
    case 'play':
      if (cue.remember && resumeMood === undefined) resumeMood = audio.moodId
      if (audio.moodId !== cue.moodId) await playMood(cue.moodId)
      break
    case 'restore': {
      const back = resumeMood
      resumeMood = undefined
      if (back === undefined) return
      if (back) await playMood(back)
      else stopAll(2)
      break
    }
    case 'tension':
      // lo strato di tensione accompagna un'atmosfera: da solo non parte
      await setTension(cue.on && !!audio.moodId, cue.trackId)
      break
    case 'blackout':
      if (cue.on && !audio.muted && audio.moodId) {
        mutedByBlackout = true
        toggleMute()
      } else if (!cue.on && mutedByBlackout) {
        mutedByBlackout = false
        if (useAudio.getState().muted) toggleMute()
      }
      break
  }
}

/** Riposo aperto o chiuso dalla barra: atmosfera del riposo, poi si torna a quella di prima */
export function atmosphereRest(open: boolean): void {
  const a = atmosphereOf(useStore.getState().campaign)
  if (!a.auto.rest || !a.auto.restId || !a.moods.some((m) => m.id === a.auto.restId)) return
  void applyCue(open ? { type: 'play', moodId: a.auto.restId, remember: true } : { type: 'restore' })
}

/** Ultima volta che è suonato l'effetto della mossa di morte (una finestra che si riapre non lo raddoppia) */
let lastDeathMove = 0

/** Un PG affronta la mossa di morte: l'effetto scelto, sopra la musica in corso */
export function atmosphereDeathMove(now = Date.now()): void {
  const s = useStore.getState()
  const { auto } = atmosphereOf(s.campaign)
  const id = auto.deathMoveTrackId
  if (!auto.deathMove || !id || !s.audioTracks.some((t) => t.id === id) || now - lastDeathMove < 1500) return
  lastDeathMove = now
  void playEffect(id).catch(() => undefined)
}

/** Strato di tensione allineato alla Paura quando parte un'atmosfera */
function syncTension(): void {
  const s = useStore.getState()
  const a = atmosphereOf(s.campaign)
  if (!a.auto.fear || !a.auto.tensionTrackId) return
  void setTension(s.fear >= a.auto.fearThreshold && !!useAudio.getState().moodId, a.auto.tensionTrackId)
}

/** Avvia il regista; restituisce la funzione per fermarlo */
export function startAtmosphereDirector(): () => void {
  const offStore = useStore.subscribe((s, prev) => {
    if (s.campaign === prev.campaign && s.combat === prev.combat && s.fear === prev.fear && s.playerScreen === prev.playerScreen) return
    for (const cue of atmosphereCue(s, prev)) void applyCue(cue)
  })
  const offAudio = useAudio.subscribe((s, prev) => {
    if (s.moodId !== prev.moodId) syncTension()
  })
  return () => {
    offStore()
    offAudio()
  }
}
