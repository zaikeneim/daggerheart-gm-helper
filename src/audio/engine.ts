/**
 * Motore dell'Atmosfera: un canale musica con dissolvenza incrociata, fino a tre ambienti in loop,
 * effetti una tantum e un ascolto di prova. Suona solo sul dispositivo del GM.
 *
 * Con la Web Audio API ogni strato passa per un GainNode (dissolvenze precise, volume anche su iPad);
 * senza, si regola `volume` dell'elemento a piccoli passi. I file arrivano da IndexedDB come Blob.
 */
import { create } from 'zustand'
import { notify } from '../components/ui/dialogStore.ts'
import { getBlob } from '../storage/blobStore.ts'
import { useStore } from '../store/useStore.ts'
import type { Atmosphere, AudioTrack } from '../types.ts'
import { atmosphereOf, clamp01, DEFAULT_FADE, layerGain, moodAmbients, musicLoops, nextMusic } from './atmosphere.ts'

export interface AudioStatus {
  moodId: string | null
  musicId: string | null
  ambientIds: string[]
  /** Strato di tensione (Paura alta) attivo */
  tension: boolean
  previewId: string | null
  paused: boolean
  master: number
  muted: boolean
  /** Avviso da mostrare (file mancante, browser che blocca l'audio) */
  message: string | null
}

const MASTER_KEY = 'daggerheart-gm-helper:audio-master'

function storedMaster(): number {
  try {
    const v = Number(localStorage.getItem(MASTER_KEY))
    return localStorage.getItem(MASTER_KEY) !== null && Number.isFinite(v) ? clamp01(v) : 0.8
  } catch {
    return 0.8
  }
}

export const useAudio = create<AudioStatus>(() => ({
  moodId: null,
  musicId: null,
  ambientIds: [],
  tension: false,
  previewId: null,
  paused: false,
  master: storedMaster(),
  muted: false,
  message: null,
}))

const status = () => useAudio.getState()
const setStatus = (patch: Partial<AudioStatus>) => useAudio.setState(patch)

/** Un problema dell'audio si vede in ogni scheda, non solo accanto al mixer */
function report(message: string): void {
  setStatus({ message })
  notify(message, { kind: 'warning', duration: 8000 })
}

/** Il motivo di un errore del browser, per l'avviso */
const reason = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e))

/** Comando avviato da un clic (`void playMood(…)`): un errore diventa un avviso invece di sparire nella console */
function guarded<A extends unknown[]>(fn: (...args: A) => Promise<void>): (...args: A) => Promise<void> {
  return async (...args) => {
    try {
      await fn(...args)
    } catch (e) {
      report(`L’audio non è partito (${reason(e)}).`)
    }
  }
}

// --- Elementi audio e grafo ---------------------------------------------------

/** Sostituibile nei test */
let createElement: () => HTMLAudioElement = () => new Audio()
export function setAudioElementFactory(factory: () => HTMLAudioElement): void {
  createElement = factory
}

let ctx: AudioContext | null = null
let ctxFailed = false

function context(): AudioContext | null {
  if (ctx || ctxFailed) return ctx
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext
  if (!Ctor) {
    ctxFailed = true
    return null
  }
  try {
    ctx = new Ctor()
  } catch {
    ctxFailed = true
  }
  return ctx
}

/**
 * Riattiva il contesto audio durante il clic, senza aspettarlo all'infinito: in alcuni Firefox la
 * promessa di `resume()` resta in sospeso. Se il contesto non riparte, gli strati suonano senza mixer.
 */
async function wake(): Promise<void> {
  const c = context()
  if (!c || c.state === 'running') return
  await Promise.race([c.resume().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 400))])
}

/** Uno strato in riproduzione: elemento, URL del Blob e (se c'è) il suo GainNode */
class Layer {
  readonly el: HTMLAudioElement
  private gain: GainNode | null = null
  private level = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private stopped = false
  readonly track: AudioTrack
  private readonly url: string

  constructor(track: AudioTrack, url: string, loop: boolean) {
    this.track = track
    this.url = url
    this.el = createElement()
    this.el.src = url
    this.el.loop = loop
    this.el.preload = 'auto'
    // con il contesto fermo l'audio passato dal mixer resterebbe muto: meglio il volume dell'elemento
    const c = context()
    if (c && c.state === 'running') {
      try {
        const source = c.createMediaElementSource(this.el)
        this.gain = c.createGain()
        this.gain.gain.value = 0
        source.connect(this.gain).connect(c.destination)
      } catch {
        this.gain = null
      }
    }
    if (!this.gain) this.el.volume = 0
  }

  /** null se parte, altrimenti l'errore del browser */
  async start(): Promise<unknown> {
    try {
      await Promise.resolve(this.el.play())
      return null
    } catch (e) {
      return e ?? new Error('play')
    }
  }

  /** Porta il volume a `target` in `seconds` */
  fadeTo(target: number, seconds: number): void {
    target = clamp01(target)
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const c = ctx
    if (this.gain && c) {
      const g = this.gain.gain
      g.cancelScheduledValues(c.currentTime)
      g.setValueAtTime(g.value, c.currentTime)
      if (seconds > 0) g.linearRampToValueAtTime(target, c.currentTime + seconds)
      else g.setValueAtTime(target, c.currentTime)
      this.level = target
      return
    }
    const from = this.level
    if (seconds <= 0) {
      this.level = target
      this.el.volume = target
      return
    }
    const steps = Math.max(1, Math.round((seconds * 1000) / 50))
    let i = 0
    this.timer = setInterval(() => {
      i += 1
      this.level = from + ((target - from) * i) / steps
      this.el.volume = clamp01(this.level)
      if (i >= steps && this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
    }, 50)
  }

  stop(seconds: number): void {
    if (this.stopped) return
    this.stopped = true
    this.fadeTo(0, seconds)
    setTimeout(() => {
      this.el.pause()
      this.el.removeAttribute('src')
      URL.revokeObjectURL(this.url)
    }, seconds * 1000 + 50)
  }
}

let music: Layer | null = null
const ambients = new Map<string, Layer>()
let tensionLayer: Layer | null = null
let preview: Layer | null = null
const effects = new Set<Layer>()

// --- Dati dallo store -----------------------------------------------------------

const tracks = () => useStore.getState().audioTracks
const atmosphere = () => atmosphereOf(useStore.getState().campaign)
const moodById = (id: string | null) => (id ? atmosphere().moods.find((m) => m.id === id) ?? null : null)
const gain = (layer: number, track: AudioTrack) => layerGain(status().master, status().muted, layer, track.volume)

async function makeLayer(track: AudioTrack, loop: boolean): Promise<Layer | null> {
  let blob: Blob | undefined
  try {
    blob = await getBlob(track.blobKey)
  } catch (e) {
    report(`Non riesco a leggere i file salvati nel browser (${reason(e)}).`)
    return null
  }
  if (!blob) {
    report(`File mancante: «${track.name}». Ricaricalo nella biblioteca.`)
    return null
  }
  const layer = new Layer(track, URL.createObjectURL(blob), loop)
  // un file che il browser non sa decodificare
  layer.el.addEventListener('error', () => {
    if (layer.el.getAttribute('src')) report(`Il browser non riesce a leggere «${track.name}»: prova a convertirlo in MP3 o OGG.`)
  })
  return layer
}

async function startLayer(layer: Layer, level: number, fade: number): Promise<void> {
  const error = await layer.start()
  if (error) {
    const name = (error as { name?: string }).name
    report(
      name === 'NotAllowedError'
        ? 'Il browser blocca l’audio di questo sito: nella barra degli indirizzi consenti audio e video (in Firefox: icona a sinistra dell’indirizzo), poi riprova.'
        : name === 'NotSupportedError'
          ? `Il browser non riesce a leggere «${layer.track.name}»: prova a convertirlo in MP3 o OGG.`
          : `L’audio non è partito (${reason(error)}).`,
    )
  }
  layer.fadeTo(level, fade)
}

// --- Musica: scaletta con dissolvenza incrociata --------------------------------

let musicSeq = 0

async function playMusic(mood: Atmosphere, fade: number): Promise<void> {
  const seq = ++musicSeq
  const next = nextMusic(mood, tracks(), status().musicId)
  const old = music
  if (!next) {
    music = null
    old?.stop(fade)
    setStatus({ musicId: null })
    return
  }
  const layer = await makeLayer(next, musicLoops(mood, tracks(), next))
  if (seq !== musicSeq) {
    layer?.stop(0)
    return
  }
  old?.stop(fade)
  music = layer
  setStatus({ musicId: layer ? next.id : null })
  if (!layer) return
  // a fine brano si passa al successivo, con la stessa dissolvenza
  let handed = false
  const handOver = () => {
    if (handed || music !== layer || layer.el.loop) return
    const left = layer.el.duration - layer.el.currentTime
    if (Number.isFinite(left) && left <= fade) {
      handed = true
      const current = moodById(status().moodId)
      if (current) void playMusic(current, fade)
    }
  }
  layer.el.addEventListener('timeupdate', handOver)
  layer.el.addEventListener('ended', () => {
    handed = false
    handOver()
  })
  await startLayer(layer, gain(mood.musicVolume, next), fade)
}

// --- Comandi --------------------------------------------------------------------

/** Avvia un'atmosfera: la musica cambia con la dissolvenza, gli ambienti restano se sono gli stessi */
export const playMood = guarded(async (moodId: string, fade: number = DEFAULT_FADE): Promise<void> => {
  const mood = moodById(moodId)
  if (!mood) return
  await wake()
  setStatus({ moodId, paused: false, message: null })
  updateMediaSession(mood.name)

  const wanted = moodAmbients(mood, tracks())
  for (const [id, layer] of ambients) {
    if (!wanted.some((w) => w.track.id === id)) {
      layer.stop(fade)
      ambients.delete(id)
    }
  }
  for (const w of wanted) {
    const existing = ambients.get(w.track.id)
    if (existing) existing.fadeTo(gain(w.volume, w.track), fade)
    else {
      const layer = await makeLayer(w.track, true)
      if (!layer || status().moodId !== moodId) {
        layer?.stop(0)
        continue
      }
      ambients.set(w.track.id, layer)
      await startLayer(layer, gain(w.volume, w.track), fade)
    }
  }
  setStatus({ ambientIds: [...ambients.keys()] })
  await playMusic(mood, fade)
})

/** Brano successivo della scaletta */
export function skipMusic(): void {
  const mood = moodById(status().moodId)
  if (mood) void playMusic(mood, DEFAULT_FADE)
}

/** Ferma tutto con una breve dissolvenza */
export function stopAll(fade = 1): void {
  musicSeq += 1
  music?.stop(fade)
  music = null
  ambients.forEach((l) => l.stop(fade))
  ambients.clear()
  tensionLayer?.stop(fade)
  tensionLayer = null
  setStatus({ moodId: null, musicId: null, ambientIds: [], tension: false, paused: false })
  updateMediaSession(null)
}

/** Pausa e ripresa di tutto (musica, ambienti, effetti) */
export async function togglePause(): Promise<void> {
  const paused = !status().paused
  // gli elementi sempre (uno strato può suonare senza mixer), il contesto se c'è, senza aspettarlo all'infinito
  for (const l of [music, tensionLayer, ...ambients.values()]) if (l) void (paused ? l.el.pause() : l.start())
  const c = ctx
  if (c) await Promise.race([(paused ? c.suspend() : c.resume()).catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 400))])
  setStatus({ paused })
  if (typeof navigator !== 'undefined' && navigator.mediaSession) navigator.mediaSession.playbackState = paused ? 'paused' : 'playing'
}

export function setMaster(value: number): void {
  setStatus({ master: clamp01(value) })
  try {
    localStorage.setItem(MASTER_KEY, String(clamp01(value)))
  } catch {
    // preferenza facoltativa
  }
  refreshLevels(0.2)
}

/** Silenzio con dissolvenza di un secondo; di nuovo per riprendere */
export function toggleMute(): void {
  setStatus({ muted: !status().muted })
  refreshLevels(1)
}

/** Riallinea i volumi a store e mixer (modifiche in corsa, volume generale, silenzio) */
export function refreshLevels(fade = 0.3): void {
  const mood = moodById(status().moodId)
  if (music && mood) music.fadeTo(gain(mood.musicVolume, freshTrack(music.track)), fade)
  if (mood)
    for (const w of moodAmbients(mood, tracks())) {
      ambients.get(w.track.id)?.fadeTo(gain(w.volume, w.track), fade)
    }
  if (tensionLayer) tensionLayer.fadeTo(gain(1, freshTrack(tensionLayer.track)), fade)
  if (preview) preview.fadeTo(layerGain(status().master, false, 1, freshTrack(preview.track).volume), fade)
}

const freshTrack = (t: AudioTrack) => tracks().find((x) => x.id === t.id) ?? t

/** Effetto una tantum, sovrapponibile */
export const playEffect = guarded(async (trackId: string): Promise<void> => {
  const track = tracks().find((t) => t.id === trackId)
  if (!track) return
  await wake()
  const layer = await makeLayer(track, false)
  if (!layer) return
  effects.add(layer)
  layer.el.addEventListener('ended', () => {
    effects.delete(layer)
    layer.stop(0)
  })
  await startLayer(layer, gain(1, track), 0)
})

/** Ascolto di prova di una traccia (di nuovo per fermarlo) */
export const togglePreview = guarded(async (trackId: string): Promise<void> => {
  const same = status().previewId === trackId
  preview?.stop(0.3)
  preview = null
  setStatus({ previewId: null })
  if (same) return
  const track = tracks().find((t) => t.id === trackId)
  if (!track) return
  await wake()
  const layer = await makeLayer(track, false)
  if (!layer) return
  preview = layer
  setStatus({ previewId: trackId })
  layer.el.addEventListener('ended', () => {
    if (preview === layer) {
      preview = null
      setStatus({ previewId: null })
    }
  })
  await startLayer(layer, layerGain(status().master, false, 1, track.volume), 0.2)
})

/** Strato di tensione sopra l'atmosfera (Paura alta) */
export const setTension = guarded(async (on: boolean, trackId: string | null): Promise<void> => {
  if (!on || !trackId) {
    tensionLayer?.stop(DEFAULT_FADE)
    tensionLayer = null
    setStatus({ tension: false })
    return
  }
  if (tensionLayer?.track.id === trackId) return
  tensionLayer?.stop(DEFAULT_FADE)
  const track = tracks().find((t) => t.id === trackId)
  if (!track) return
  const layer = await makeLayer(track, true)
  if (!layer) return
  tensionLayer = layer
  setStatus({ tension: true })
  await startLayer(layer, gain(1, track), DEFAULT_FADE)
})

export function clearMessage(): void {
  setStatus({ message: null })
}

// --- Controlli di sistema (tastiera multimediale, cuffie) -------------------------

let sessionReady = false

function updateMediaSession(title: string | null): void {
  if (typeof navigator === 'undefined' || !navigator.mediaSession || typeof MediaMetadata === 'undefined') return
  const ms = navigator.mediaSession
  if (!sessionReady) {
    sessionReady = true
    const safe = (action: MediaSessionAction, handler: () => void) => {
      try {
        ms.setActionHandler(action, handler)
      } catch {
        // azione non supportata
      }
    }
    safe('play', () => status().paused && void togglePause())
    safe('pause', () => !status().paused && void togglePause())
    safe('stop', () => stopAll())
    safe('nexttrack', skipMusic)
  }
  ms.metadata = title ? new MediaMetadata({ title, artist: 'Cuore della Tavola' }) : null
  ms.playbackState = title ? 'playing' : 'none'
}

// le modifiche alla biblioteca e alle atmosfere si sentono subito; un'atmosfera cancellata si ferma
useStore.subscribe((s, prev) => {
  if (s.audioTracks === prev.audioTracks && s.campaign.atmosphere === prev.campaign.atmosphere) return
  if (status().moodId && !moodById(status().moodId)) stopAll()
  else refreshLevels()
})
