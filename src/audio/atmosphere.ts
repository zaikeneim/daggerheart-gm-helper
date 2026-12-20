/**
 * Regole pure dell'Atmosfera: etichette, tipo di una traccia dal nome, atmosfere di esempio,
 * scelta del prossimo brano e piano degli strati da suonare. Nessun audio qui: lo suona `engine.ts`.
 */
import type { Atmosphere, AtmosphereAuto, AudioKind, AudioTrack, CampaignAtmosphere } from '../types.ts'

export const AUDIO_KIND_LABEL: Record<AudioKind, string> = { music: 'Musica', ambient: 'Ambiente', effect: 'Effetto' }

/** Etichette suggerite; il GM può scriverne altre */
export const AUDIO_TAGS = ['esplorazione', 'viaggio', 'taverna', 'città', 'bosco', 'rovine', 'mistero', 'tensione', 'scontro', 'boss', 'riposo', 'festa', 'lutto', 'vittoria', 'mare', 'notte'] as const

/** Biblioteca oltre questa dimensione: avviso, nessun blocco */
export const AUDIO_WARN_BYTES = 500 * 1024 * 1024

export const MAX_AMBIENTS = 3
export const PAD_SIZE = 12
/** Dissolvenza tra un brano e l'altro, in secondi */
export const DEFAULT_FADE = 3

export const AUDIO_EXT = new Set(['mp3', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'wav', 'flac', 'webm'])

export function isAudioFile(name: string, type = ''): boolean {
  return type.startsWith('audio/') || AUDIO_EXT.has(name.toLowerCase().split('.').pop() ?? '')
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

const AMBIENT_WORDS = /\b(ambien\w*|pioggia|rain|vento|wind|fuoco|fire|crowd|folla|forest|bosco|foresta|mare|sea|ocean|onde|waves|river|fiume|cave|grotta|night|notte|storm|tempesta|loop)\b/
const EFFECT_WORDS = /\b(sfx|fx|effett\w*|door|porta|thunder|tuono|roar|ruggito|bell|campana|sword|spada|hit|colpo|scream|urlo|explosion|esplosione|knock)\b/

/** Tipo proposto per un file appena caricato: dal nome, poi dalla durata */
export function guessKind(name: string, duration?: number): AudioKind {
  const n = fold(name).replace(/[_\-.]+/g, ' ')
  if (EFFECT_WORDS.test(n)) return 'effect'
  if (AMBIENT_WORDS.test(n)) return 'ambient'
  if (duration !== undefined && duration > 0 && duration < 15) return 'effect'
  return 'music'
}

/** Etichette proposte dal nome del file */
export function guessTags(name: string): string[] {
  const n = fold(name)
  return AUDIO_TAGS.filter((t) => n.includes(fold(t)) || (t === 'scontro' && /battle|combat|fight/.test(n)) || (t === 'taverna' && /tavern|inn\b/.test(n)) || (t === 'boss' && /boss/.test(n)))
}

/** Etichetta pulita: minuscole, spazi singoli («  Notte  Fonda » → «notte fonda») */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Etichette disponibili: le proposte dell'app più quelle create dal GM sulle tracce, con quante
 * tracce le usano. Un'etichetta nuova su una traccia è subito selezionabile ovunque.
 */
export function audioTagVocabulary(tracks: AudioTrack[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>(AUDIO_TAGS.map((t) => [t, 0]))
  for (const t of tracks) for (const tag of t.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => a.tag.localeCompare(b.tag, 'it'))
}

/** Suggerimenti per ciò che si sta scrivendo: prima le etichette che iniziano così, poi le altre che lo contengono */
export function suggestTags(vocabulary: string[], typed: string, exclude: string[] = [], limit = 8): string[] {
  const q = fold(normalizeTag(typed))
  const free = vocabulary.filter((t) => !exclude.includes(t))
  if (!q) return free.slice(0, limit)
  const starts = free.filter((t) => fold(t).startsWith(q))
  const contains = free.filter((t) => !starts.includes(t) && fold(t).includes(q))
  return [...starts, ...contains].slice(0, limit)
}

/** Nome leggibile dal nome del file */
export function trackName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim()
  return base ? base[0].toUpperCase() + base.slice(1) : 'Traccia'
}

export function defaultAuto(): AtmosphereAuto {
  return { scene: false, combat: false, combatId: null, fear: false, fearThreshold: 8, tensionTrackId: null, rest: false, restId: null, blackout: false, deathMove: false, deathMoveTrackId: null }
}

export function emptyAtmosphere(): CampaignAtmosphere {
  return { moods: [], links: {}, auto: defaultAuto() }
}

/** Atmosfera della campagna, anche nei dati salvati prima che esistesse */
export function atmosphereOf(campaign: { atmosphere?: CampaignAtmosphere }): CampaignAtmosphere {
  const a = campaign.atmosphere
  return a ? { moods: a.moods ?? [], links: a.links ?? {}, auto: { ...defaultAuto(), ...a.auto } } : emptyAtmosphere()
}

export function newMood(id: string, name: string, musicTag?: string): Atmosphere {
  return { id, name, musicIds: [], ...(musicTag ? { musicTag } : {}), musicVolume: 0.8, ambients: [], links: [] }
}

/** Atmosfere di esempio: suonano i brani con quell'etichetta, finché il GM non sceglie i suoi */
export const MOOD_TEMPLATES: { name: string; tag: string }[] = [
  { name: 'Taverna di notte', tag: 'taverna' },
  { name: 'Bosco inquieto', tag: 'bosco' },
  { name: 'Viaggio', tag: 'viaggio' },
  { name: 'Città in festa', tag: 'festa' },
  { name: 'Rovine', tag: 'rovine' },
  { name: 'Mistero', tag: 'mistero' },
  { name: 'Scontro', tag: 'scontro' },
  { name: 'Boss', tag: 'boss' },
  { name: 'Riposo al fuoco', tag: 'riposo' },
]

/** Brani che l'atmosfera può suonare: quelli scelti, o tutta la musica con l'etichetta */
export function moodMusic(mood: Atmosphere, tracks: AudioTrack[]): AudioTrack[] {
  if (mood.musicIds.length) return mood.musicIds.map((id) => tracks.find((t) => t.id === id)).filter((t): t is AudioTrack => !!t)
  if (!mood.musicTag) return []
  return tracks.filter((t) => t.kind === 'music' && t.tags.includes(mood.musicTag!))
}

/** Prossimo brano a caso, diverso da quello appena suonato quando ce n'è più d'uno */
export function nextMusic(mood: Atmosphere, tracks: AudioTrack[], lastId: string | null, random: () => number = Math.random): AudioTrack | null {
  const pool = moodMusic(mood, tracks)
  if (!pool.length) return null
  const choices = pool.length > 1 ? pool.filter((t) => t.id !== lastId) : pool
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))]
}

/** Un brano si ripete da solo se è l'unico della scaletta (o se il GM l'ha chiesto) */
export function musicLoops(mood: Atmosphere, tracks: AudioTrack[], track: AudioTrack): boolean {
  return track.loop || moodMusic(mood, tracks).length <= 1
}

/** Volume effettivo di uno strato: generale × strato × traccia, 0 se in silenzio */
export function layerGain(master: number, muted: boolean, layer: number, track: number): number {
  if (muted) return 0
  return clamp01(master) * clamp01(layer) * clamp01(track)
}

export const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)

/** Ambienti dell'atmosfera ancora presenti in biblioteca */
export function moodAmbients(mood: Atmosphere, tracks: AudioTrack[]): { track: AudioTrack; volume: number }[] {
  return mood.ambients
    .slice(0, MAX_AMBIENTS)
    .map((a) => ({ track: tracks.find((t) => t.id === a.trackId), volume: a.volume }))
    .filter((a): a is { track: AudioTrack; volume: number } => !!a.track)
}

/** Che cosa manca per suonare l'atmosfera (per un avviso chiaro) */
export function moodProblem(mood: Atmosphere, tracks: AudioTrack[], missing: Set<string>): string | null {
  const music = moodMusic(mood, tracks)
  const ambients = moodAmbients(mood, tracks)
  if (!music.length && !ambients.length) return mood.musicTag ? `Nessun brano con l'etichetta «${mood.musicTag}».` : 'Nessun brano né ambiente scelto.'
  const lost = [...music, ...ambients.map((a) => a.track)].filter((t) => missing.has(t.blobKey))
  if (lost.length) return `File da ricaricare: ${lost.map((t) => t.name).join(', ')}.`
  return null
}

export function librarySize(tracks: AudioTrack[]): number {
  return tracks.reduce((sum, t) => sum + (t.size || 0), 0)
}

/** Chiave dei collegamenti per una scena d'avventura */
export const sceneLinkKey = (adventureId: string, sceneId: string) => `scene:${adventureId}:${sceneId}`
export const encounterLinkKey = (encounterId: string) => `encounter:${encounterId}`
/** Segnaposto della mappa: l'atmosfera si avvia dal segnaposto, con un clic del GM */
export const pinLinkKey = (pinId: string) => `pin:${pinId}`

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return ''
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024).toLocaleString('it-IT')} KB` : `${(bytes / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`
}

/** Solo indirizzi web: niente `javascript:` o file locali tra i collegamenti */
export function safeLink(url: string): string | null {
  try {
    const u = new URL(url.trim())
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null
  } catch {
    return null
  }
}
