import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type State, useStore } from '../store/useStore.ts'
import type { AudioTrack, CampaignAtmosphere } from '../types.ts'
import { defaultAuto, encounterLinkKey, newMood, sceneLinkKey } from './atmosphere.ts'

const engine = vi.hoisted(() => ({
  state: { moodId: null as string | null, muted: false },
  playMood: vi.fn(),
  stopAll: vi.fn(),
  setTension: vi.fn(),
  toggleMute: vi.fn(),
  playEffect: vi.fn(),
}))
vi.mock('./engine.ts', () => ({
  playMood: async (id: string) => {
    engine.playMood(id)
    engine.state.moodId = id
  },
  stopAll: (fade?: number) => {
    engine.stopAll(fade)
    engine.state.moodId = null
  },
  setTension: async (on: boolean, id: string | null) => engine.setTension(on, id),
  toggleMute: () => {
    engine.toggleMute()
    engine.state.muted = !engine.state.muted
  },
  playEffect: async (id: string) => engine.playEffect(id),
  useAudio: { getState: () => engine.state, subscribe: () => () => undefined },
}))

const { applyCue, atmosphereCue, atmosphereDeathMove } = await import('./director.ts')

const atmosphere = (auto: Partial<CampaignAtmosphere['auto']>, links: Record<string, string> = {}): CampaignAtmosphere => ({
  moods: [newMood('taverna', 'Taverna'), newMood('scontro', 'Scontro'), newMood('boss', 'Boss'), newMood('riposo', 'Riposo')],
  links,
  auto: { ...defaultAuto(), ...auto },
})

function snap(patch: { atmosphere?: CampaignAtmosphere; scene?: string | null; combat?: string | null; fear?: number; blackout?: boolean }) {
  const s = useStore.getState()
  return {
    campaign: {
      ...s.campaign,
      atmosphere: patch.atmosphere,
      adventures: [{ adventureId: 'avv', title: 'Avv', status: 'active' as const, currentSceneId: patch.scene ?? null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: true }],
    },
    combat: patch.combat ? { id: 'c', name: patch.combat, adversaries: [], environment: null, startedAt: 0 } : null,
    fear: patch.fear ?? 0,
    playerScreen: { ...s.playerScreen, blackout: patch.blackout ?? false },
    encounters: [{ id: 'plan-boss', name: 'Il drago' } as State['encounters'][number]],
  }
}

beforeEach(() => {
  useStore.getState().resetAll()
  vi.clearAllMocks()
  engine.state.moodId = null
  engine.state.muted = false
})

describe('cambi automatici d’atmosfera', () => {
  it('spenti di default: nessun cambio, qualunque cosa succeda', () => {
    const a = atmosphere({}, { [sceneLinkKey('avv', 's2')]: 'taverna' })
    expect(atmosphereCue(snap({ atmosphere: a, scene: 's2', combat: 'X', fear: 12, blackout: true }), snap({ atmosphere: a }))).toEqual([])
  })

  it('scena collegata: parte quando si passa alla scena, non se resta la stessa', () => {
    const a = atmosphere({ scene: true }, { [sceneLinkKey('avv', 's2')]: 'taverna' })
    expect(atmosphereCue(snap({ atmosphere: a, scene: 's2' }), snap({ atmosphere: a, scene: 's1' }))).toEqual([{ type: 'play', moodId: 'taverna' }])
    expect(atmosphereCue(snap({ atmosphere: a, scene: 's2' }), snap({ atmosphere: a, scene: 's2' }))).toEqual([])
    expect(atmosphereCue(snap({ atmosphere: a, scene: 's3' }), snap({ atmosphere: a, scene: 's2' }))).toEqual([])
  })

  it('scontro: quello preparato collegato vince sull’atmosfera generale; alla fine si torna indietro', () => {
    const a = atmosphere({ combat: true, combatId: 'scontro' }, { [encounterLinkKey('plan-boss')]: 'boss' })
    expect(atmosphereCue(snap({ atmosphere: a, combat: 'Il drago' }), snap({ atmosphere: a }))).toEqual([{ type: 'play', moodId: 'boss', remember: true }])
    expect(atmosphereCue(snap({ atmosphere: a, combat: 'Banditi' }), snap({ atmosphere: a }))).toEqual([{ type: 'play', moodId: 'scontro', remember: true }])
    expect(atmosphereCue(snap({ atmosphere: a }), snap({ atmosphere: a, combat: 'Banditi' }))).toEqual([{ type: 'restore' }])
  })

  it('Paura alta: lo strato di tensione entra ed esce passando la soglia', () => {
    const a = atmosphere({ fear: true, fearThreshold: 8, tensionTrackId: 'battito' })
    expect(atmosphereCue(snap({ atmosphere: a, fear: 8 }), snap({ atmosphere: a, fear: 7 }))).toEqual([{ type: 'tension', on: true, trackId: 'battito' }])
    expect(atmosphereCue(snap({ atmosphere: a, fear: 9 }), snap({ atmosphere: a, fear: 8 }))).toEqual([])
    expect(atmosphereCue(snap({ atmosphere: a, fear: 5 }), snap({ atmosphere: a, fear: 8 }))).toEqual([{ type: 'tension', on: false, trackId: 'battito' }])
  })

  it('torna all’atmosfera di prima, o al silenzio se non suonava nulla', async () => {
    engine.state.moodId = 'taverna'
    await applyCue({ type: 'play', moodId: 'scontro', remember: true })
    await applyCue({ type: 'restore' })
    expect(engine.playMood.mock.calls.map((c) => c[0])).toEqual(['scontro', 'taverna'])

    engine.state.moodId = null
    await applyCue({ type: 'play', moodId: 'scontro', remember: true })
    await applyCue({ type: 'restore' })
    expect(engine.stopAll).toHaveBeenCalledTimes(1)
    // un secondo «torna indietro» senza nulla da ricordare non fa niente
    await applyCue({ type: 'restore' })
    expect(engine.stopAll).toHaveBeenCalledTimes(1)
  })

  it('schermo nero: silenzio, e lo toglie solo se l’aveva messo lui', async () => {
    engine.state.moodId = 'taverna'
    await applyCue({ type: 'blackout', on: true })
    expect(engine.state.muted).toBe(true)
    await applyCue({ type: 'blackout', on: false })
    expect(engine.state.muted).toBe(false)

    engine.state.muted = true
    await applyCue({ type: 'blackout', on: true })
    await applyCue({ type: 'blackout', on: false })
    expect(engine.state.muted).toBe(true)
  })

  it('la tensione non parte senza un’atmosfera in corso', async () => {
    await applyCue({ type: 'tension', on: true, trackId: 'battito' })
    expect(engine.setTension).toHaveBeenCalledWith(false, 'battito')
  })

  it('mossa di morte: l’effetto scelto, solo se acceso e se la traccia c’è ancora', () => {
    const track: AudioTrack = { id: 'campana', name: 'Campana', kind: 'effect', tags: [], volume: 1, loop: false, size: 1, mime: 'audio/ogg', blobKey: 'audio:campana', addedAt: 0 }
    const set = (auto: Partial<CampaignAtmosphere['auto']>, tracks = [track]) => useStore.setState((s) => ({ audioTracks: tracks, campaign: { ...s.campaign, atmosphere: atmosphere(auto) } }))
    set({ deathMove: false, deathMoveTrackId: 'campana' })
    atmosphereDeathMove()
    set({ deathMove: true, deathMoveTrackId: 'campana' }, [])
    atmosphereDeathMove()
    expect(engine.playEffect).not.toHaveBeenCalled()
    set({ deathMove: true, deathMoveTrackId: 'campana' })
    atmosphereDeathMove(10_000)
    // la stessa finestra montata due volte di seguito non lo ripete
    atmosphereDeathMove(10_500)
    expect(engine.playEffect).toHaveBeenCalledTimes(1)
    expect(engine.playEffect).toHaveBeenCalledWith('campana')
    // eliminata la traccia, l'automatismo non la cita più
    useStore.getState().removeAudioTrack('campana')
    expect(useStore.getState().campaign.atmosphere?.auto.deathMoveTrackId).toBeNull()
  })
})
