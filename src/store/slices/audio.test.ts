import { beforeEach, describe, expect, it } from 'vitest'
import { atmosphereOf, newMood } from '../../audio/atmosphere.ts'
import { isBackupableKey, referencedBlobKeys } from '../../storage/blobRefs.ts'
import { categorize, findOrphans } from '../../storage/storageInfo.ts'
import type { AudioTrack } from '../../types.ts'
import { useStore } from '../useStore.ts'

const track = (id: string, kind: AudioTrack['kind'] = 'music'): AudioTrack => ({
  id,
  name: id,
  kind,
  tags: [],
  volume: 1,
  loop: false,
  size: 10,
  mime: 'audio/ogg',
  blobKey: `audio:${id}`,
  addedAt: 0,
})

beforeEach(() => useStore.getState().resetAll())

describe('atmosfera nello store', () => {
  it('togliere una traccia la toglie anche dalle atmosfere e dallo strato di tensione', () => {
    const s = useStore.getState()
    s.addAudioTracks([track('tema'), track('pioggia', 'ambient')])
    s.saveMood({ ...newMood('m1', 'Taverna'), musicIds: ['tema'], ambients: [{ trackId: 'pioggia', volume: 0.5 }] })
    s.setAtmosphereAuto({ fear: true, tensionTrackId: 'pioggia' })
    useStore.getState().removeAudioTrack('pioggia')
    const a = atmosphereOf(useStore.getState().campaign)
    expect(useStore.getState().audioTracks.map((t) => t.id)).toEqual(['tema'])
    expect(a.moods[0]).toMatchObject({ musicIds: ['tema'], ambients: [] })
    expect(a.auto).toMatchObject({ fear: true, tensionTrackId: null })
  })

  it('togliere un’atmosfera toglie collegamenti e scelte automatiche che la usavano', () => {
    const s = useStore.getState()
    s.saveMood(newMood('m1', 'Scontro'))
    s.saveMood(newMood('m2', 'Riposo'))
    s.setAtmosphereLink('scene:avv:s1', 'm1')
    s.setAtmosphereLink('encounter:e1', 'm2')
    s.setAtmosphereAuto({ combat: true, combatId: 'm1', restId: 'm2' })
    useStore.getState().removeMood('m1')
    const a = atmosphereOf(useStore.getState().campaign)
    expect(a.moods.map((m) => m.id)).toEqual(['m2'])
    expect(a.links).toEqual({ 'encounter:e1': 'm2' })
    expect(a.auto).toMatchObject({ combat: true, combatId: null, restId: 'm2' })
    useStore.getState().setAtmosphereLink('encounter:e1', null)
    expect(atmosphereOf(useStore.getState().campaign).links).toEqual({})
  })

  it('le atmosfere sono della campagna, la biblioteca resta dopo un ripristino', () => {
    const s = useStore.getState()
    s.addAudioTracks([track('locale')])
    s.saveMood(newMood('m1', 'Bosco'))
    const backup = { ...useStore.getState().exportBackup(), audioTracks: [track('dal-backup')] }
    expect(backup.campaign.atmosphere?.moods).toHaveLength(1)
    useStore.getState().importBackup(backup)
    expect(useStore.getState().audioTracks.map((t) => t.id).sort()).toEqual(['dal-backup', 'locale'])
    expect(atmosphereOf(useStore.getState().campaign).moods.map((m) => m.name)).toEqual(['Bosco'])
  })

  it('i file audio sono in uso finché la traccia esiste, e non entrano nel backup completo', () => {
    const state = useStore.getState()
    const refs = referencedBlobKeys({ ...state, audioTracks: [track('tema')] })
    expect(refs.has('audio:tema')).toBe(true)
    expect(categorize('audio:tema')).toBe('audio')
    expect(findOrphans(['audio:tema', 'audio:vecchio'], refs)).toEqual(['audio:vecchio'])
    expect(isBackupableKey('audio:tema')).toBe(false)
  })
})
