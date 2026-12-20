import { describe, expect, it } from 'vitest'
import type { AudioTrack } from '../types.ts'
import {
  atmosphereOf,
  audioTagVocabulary,
  guessKind,
  guessTags,
  isAudioFile,
  layerGain,
  moodAmbients,
  moodMusic,
  moodProblem,
  musicLoops,
  newMood,
  nextMusic,
  normalizeTag,
  safeLink,
  suggestTags,
  trackName,
} from './atmosphere.ts'

const track = (id: string, kind: AudioTrack['kind'], tags: string[] = [], extra: Partial<AudioTrack> = {}): AudioTrack => ({
  id,
  name: id,
  kind,
  tags,
  volume: 1,
  loop: false,
  size: 100,
  mime: 'audio/ogg',
  blobKey: `audio:${id}`,
  addedAt: 0,
  ...extra,
})

const tracks = [track('a', 'music', ['taverna']), track('b', 'music', ['taverna']), track('c', 'music', ['scontro']), track('rain', 'ambient', ['notte'], { loop: true })]

describe('atmosfera: riconoscere i file', () => {
  it('audio dal tipo o dall’estensione', () => {
    expect(isAudioFile('pioggia.OGG')).toBe(true)
    expect(isAudioFile('x.bin', 'audio/mpeg')).toBe(true)
    expect(isAudioFile('mappa.png', 'image/png')).toBe(false)
  })

  it('tipo dal nome e dalla durata', () => {
    expect(guessKind('Pioggia_sul_tetto.mp3')).toBe('ambient')
    expect(guessKind('sfx-porta-che-cigola.wav')).toBe('effect')
    expect(guessKind('Tema principale.mp3', 7)).toBe('effect')
    expect(guessKind('Tema principale.mp3', 200)).toBe('music')
  })

  it('etichette e nome leggibile', () => {
    expect(guessTags('tavern_night_loop.ogg')).toContain('taverna')
    expect(guessTags('Boss Battle.mp3')).toEqual(expect.arrayContaining(['scontro', 'boss']))
    expect(trackName('canto_del_bosco.mp3')).toBe('Canto del bosco')
  })
})

describe('atmosfera: scaletta e strati', () => {
  it('per etichetta finché il GM non sceglie i brani', () => {
    const mood = newMood('m', 'Taverna', 'taverna')
    expect(moodMusic(mood, tracks).map((t) => t.id)).toEqual(['a', 'b'])
    expect(moodMusic({ ...mood, musicIds: ['c'] }, tracks).map((t) => t.id)).toEqual(['c'])
  })

  it('il brano successivo non ripete l’ultimo; uno solo si ripete', () => {
    const mood = newMood('m', 'Taverna', 'taverna')
    expect(nextMusic(mood, tracks, 'a', () => 0)?.id).toBe('b')
    expect(nextMusic(mood, tracks, 'b', () => 0.99)?.id).toBe('a')
    const single = { ...mood, musicIds: ['c'] }
    expect(nextMusic(single, tracks, 'c')?.id).toBe('c')
    expect(musicLoops(single, tracks, tracks[2])).toBe(true)
    expect(musicLoops(mood, tracks, tracks[0])).toBe(false)
  })

  it('volumi: generale × strato × traccia, zero in silenzio', () => {
    expect(layerGain(0.5, false, 0.8, 0.5)).toBeCloseTo(0.2)
    expect(layerGain(1, true, 1, 1)).toBe(0)
    expect(layerGain(2, false, -1, 1)).toBe(0)
  })

  it('ambienti al massimo tre, solo quelli in biblioteca; problemi spiegati', () => {
    const mood = { ...newMood('m', 'Notte'), ambients: [{ trackId: 'rain', volume: 0.5 }, { trackId: 'sparito', volume: 1 }] }
    expect(moodAmbients(mood, tracks).map((a) => a.track.id)).toEqual(['rain'])
    expect(moodProblem(mood, tracks, new Set())).toBeNull()
    expect(moodProblem(mood, tracks, new Set(['audio:rain']))).toContain('rain')
    expect(moodProblem(newMood('x', 'Vuota', 'lutto'), tracks, new Set())).toContain('lutto')
  })

  it('dati vecchi senza atmosfera e collegamenti sicuri', () => {
    expect(atmosphereOf({}).auto.combat).toBe(false)
    expect(atmosphereOf({ atmosphere: { moods: [], links: {}, auto: { scene: true } as never } }).auto).toMatchObject({ scene: true, fearThreshold: 8 })
    expect(safeLink('https://tabletopaudio.com/')).toBe('https://tabletopaudio.com/')
    expect(safeLink('javascript:alert(1)')).toBeNull()
    expect(safeLink('non un link')).toBeNull()
  })
})

describe('etichette della biblioteca', () => {
  it('l’elenco unisce le proposte dell’app e le etichette create, con quante tracce le usano', () => {
    const voc = audioTagVocabulary([track('a', 'music', ['taverna', 'canti di nave']), track('b', 'ambient', ['canti di nave'])])
    expect(voc.find((t) => t.tag === 'canti di nave')).toEqual({ tag: 'canti di nave', count: 2 })
    expect(voc.find((t) => t.tag === 'taverna')?.count).toBe(1)
    // le proposte restano anche senza tracce
    expect(voc.find((t) => t.tag === 'notte')).toEqual({ tag: 'notte', count: 0 })
    expect(normalizeTag('  Notte   Fonda ')).toBe('notte fonda')
  })

  it('suggerisce prima ciò che inizia come il testo, senza accenti né quelle già scelte', () => {
    const voc = ['bosco', 'città', 'notte', 'notte fonda', 'tensione']
    expect(suggestTags(voc, 'not')).toEqual(['notte', 'notte fonda'])
    expect(suggestTags(voc, 'CITTA')).toEqual(['città'])
    expect(suggestTags(voc, 'on', ['tensione'])).toEqual(['notte fonda'])
    expect(suggestTags(voc, '', ['bosco'], 2)).toEqual(['città', 'notte'])
  })
})

