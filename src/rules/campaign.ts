import type { Campaign, CampaignTracker, Countdown, Faction, FrameSectionKey, RandomTable, RandomTableEntry, SessionZero } from '../types.ts'
import { DOOM_TIERS, ENDURANCE_START } from './hopeFear.ts'

export const FRAME_SECTIONS: { key: FrameSectionKey; label: string }[] = [
  { key: 'pitch', label: 'Presentazione' },
  { key: 'overview', label: 'Panoramica' },
  { key: 'communities', label: 'Comunità' },
  { key: 'ancestries', label: 'Discendenze' },
  { key: 'classes', label: 'Classi' },
  { key: 'playerPrinciples', label: 'Principi dei giocatori' },
  { key: 'gmPrinciples', label: 'Principi del GM' },
  { key: 'distinctions', label: 'Elementi distintivi' },
  { key: 'incitingIncident', label: 'Evento scatenante' },
  { key: 'mechanics', label: 'Meccaniche di campagna' },
]

/** Titoli "### …" di una sezione del frame (es. i principi del GM) */
export function sectionTitles(text: string | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .filter((l) => l.startsWith('### '))
    .map((l) => l.slice(4))
}

export const TONE_OPTIONS = [
  'Avventuroso', 'Accogliente', 'Drammatico', 'Divertente', 'Scanzonato', 'Crudo', 'Intimo',
  'Leggero', 'Politico', 'Romantico', 'Spaventoso', 'Stravagante', 'Epico', 'Cupo',
]

export const SAFETY_TOOLS = [
  { key: 'lines-veils', label: 'Linee e veli', hint: 'Linee: contenuti che non compaiono mai. Veli: contenuti che restano fuori scena.' },
  { key: 'x-card', label: 'X-card', hint: 'Chiunque può toccarla per togliere un contenuto dalla scena, senza spiegazioni.' },
  { key: 'open-door', label: 'Porta aperta', hint: 'Chiunque può prendersi una pausa o lasciare la sessione senza giustificarsi.' },
  { key: 'check-in', label: 'Check-in', hint: 'Il GM chiede ogni tanto come sta andando, soprattutto dopo scene intense.' },
  { key: 'stars-wishes', label: 'Stelle e desideri', hint: 'A fine sessione: cosa è piaciuto e cosa si vorrebbe vedere.' },
]

/** Domande generiche per la sessione zero (in aggiunta a quelle del frame) */
export const GENERIC_SESSION_ZERO = [
  'Che tipo di storia vogliamo raccontare: eroica, cupa, comica, intima?',
  'Quanto spazio vogliamo dare a combattimento, esplorazione e dialoghi?',
  'Quanto deve essere letale la campagna? La morte di un PG va bene?',
  'Vogliamo conflitti tra i PG? Fino a che punto?',
  'Ci sono temi che vogliamo esplorare a fondo?',
  'Quanto spesso giochiamo, per quanto tempo, e come gestiamo le assenze?',
]

export function emptySessionZero(): SessionZero {
  return { concept: '', aim: '', tones: [], subject: '', lines: [], veils: [], tools: ['lines-veils', 'x-card'], answers: {}, notes: '' }
}

export function emptyCampaign(): Campaign {
  return {
    name: 'La mia campagna',
    frame: null,
    sessionZero: emptySessionZero(),
    mapKey: null,
    pins: [],
    trackers: [],
    factions: [],
    relations: {},
    tables: [],
    notes: '',
    history: [],
  }
}

export function relationKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

export const RELATION_LABELS: Record<number, string> = {
  [-3]: 'Nemesi',
  [-2]: 'Nemici',
  [-1]: 'Ostili',
  0: 'Neutrali',
  1: 'Amichevoli',
  2: 'Alleati',
  3: 'Alleati stretti',
}

export function rollOnTable(table: RandomTable, rng: () => number = Math.random): { roll: number; entry?: RandomTableEntry } {
  const roll = Math.floor(rng() * table.die) + 1
  return { roll, entry: table.entries.find((e) => roll >= e.from && roll <= e.to) }
}

/**
 * Tabelle scritte a righe: "1-2: testo", "12: testo [+1 Speranza]", "3–5: testo [+2 Paura]".
 * Tra parentesi quadre gli effetti da applicare in automatico.
 */
export function parseTableEntries(text: string): RandomTableEntry[] {
  const entries: RandomTableEntry[] = []
  for (const raw of text.split('\n')) {
    const m = raw.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?\s*[:.)]\s*(.+)$/)
    if (!m) continue
    let body = m[3]
    const entry: RandomTableEntry = { from: parseInt(m[1], 10), to: parseInt(m[2] ?? m[1], 10), text: '' }
    const fear = body.match(/\[\s*\+?(\d+)\s*Paura\s*\]/i)
    const hope = body.match(/\[\s*\+?(\d+)\s*Speranza[^\]]*\]/i)
    if (fear) entry.fear = parseInt(fear[1], 10)
    if (hope) entry.hopeEach = parseInt(hope[1], 10)
    body = body.replace(/\[[^\]]*\]/g, '').trim()
    entry.text = body
    entries.push(entry)
  }
  return entries
}

export function formatTableEntries(entries: RandomTableEntry[]): string {
  return entries
    .map((e) => {
      const range = e.from === e.to ? `${e.from}` : `${e.from}-${e.to}`
      const effects = [e.fear ? `[+${e.fear} Paura]` : '', e.hopeEach ? `[+${e.hopeEach} Speranza a ogni PG]` : ''].filter(Boolean).join(' ')
      return `${range}: ${e.text}${effects ? ` ${effects}` : ''}`
    })
    .join('\n')
}

export function trackerValue(t: CampaignTracker, delta: number): number {
  const next = t.value + delta
  return Math.max(t.min, t.max === null ? next : Math.min(t.max, next))
}

/** Segnalini per PG all'inizio di una nuova sessione: azzerati (ed eventualmente convertiti in Paura) */
export function resetPcTokens(trackers: CampaignTracker[]): { trackers: CampaignTracker[]; fearGain: number } {
  let fearGain = 0
  const next = trackers.map((t) => {
    if (!t.perPc || t.sessionReset === 'none') return t
    if (t.sessionReset === 'clearToFear') fearGain += Object.values(t.pcValues).reduce((a, b) => a + b, 0)
    return { ...t, pcValues: {} }
  })
  return { trackers: next, fearGain }
}

// --- Preset per i frame del manuale -------------------------------------------

export interface FramePreset {
  description: string
  trackers: Omit<CampaignTracker, 'id'>[]
  factions: Omit<Faction, 'id'>[]
  tables: Omit<RandomTable, 'id'>[]
  countdowns: Omit<Countdown, 'id' | 'triggeredTimes'>[]
}

const tracker = (over: Partial<CampaignTracker> & { name: string }): Omit<CampaignTracker, 'id'> => ({
  perPc: false,
  value: 0,
  pcValues: {},
  min: 0,
  max: null,
  sessionReset: 'none',
  note: '',
  ...over,
})

const countdown = (name: string, start: number, trigger: string): Omit<Countdown, 'id' | 'triggeredTimes'> => ({
  name,
  start,
  current: start,
  mode: 'standard',
  kind: 'normal',
  longTerm: false,
  trigger,
  beats: {},
})

const NATIONS = ['Armada', 'Hilltop', 'Jesthaen', 'Polaris', 'Voldaen']

/**
 * Strumenti pronti per le meccaniche dei frame del manuale base. Riportano solo
 * la struttura (nomi, contatori, tabelle): i dettagli restano nel testo del frame.
 */
export const FRAME_PRESETS: Record<string, FramePreset> = {
  'the-witherwild': {
    description: 'Gettoni Avvizzimento per ogni PG: tra una sessione e l’altra si azzerano e il GM guadagna altrettanta Paura.',
    trackers: [
      tracker({
        name: 'Gettoni Avvizzimento',
        perPc: true,
        sessionReset: 'clearToFear',
        note: 'Danno Grave da un avversario o ambiente Avvizzito: +1 gettone, poi il PG tira il dado Paura: se ≤ gettoni, cicatrice e azzera.',
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  'five-banners-burning': {
    description: 'Le cinque nazioni con le loro relazioni (−3…+3) e un conto alla rovescia di obiettivo maggiore (10 passi) per ognuna.',
    trackers: [],
    factions: NATIONS.map((name) => ({ name, note: '' })),
    tables: [],
    countdowns: NATIONS.map((n) => countdown(`${n}: obiettivo maggiore`, 10, `${n} raggiunge il suo obiettivo maggiore`)),
  },
  'the-age-of-umbra': {
    description: "Tabella dell'Oscurità in agguato (d12) da tirare dopo i riposi lontano da una Pira Sacra.",
    trackers: [],
    factions: [],
    tables: [
      {
        name: 'Oscurità in agguato',
        die: 12,
        afterRest: true,
        note: 'Dopo un riposo lontano da una Pira Sacra. Con Veglia un PG può sostituire il tiro con il suo Dado Speranza; fra più sentinelle vale il risultato più alto.',
        entries: [
          { from: 1, to: 2, text: 'Qualcosa di mostruoso li trova nel buio: un avversario a scelta del GM attacca.' },
          { from: 3, to: 5, text: 'Qualcosa di terrificante si aggira vicino.', fear: 2 },
          { from: 6, to: 9, text: "L'oscurità si fa più opprimente.", fear: 1 },
          { from: 10, to: 11, text: 'Il riposo passa indisturbato.' },
          { from: 12, to: 12, text: 'Un presagio di speranza.', hopeEach: 1 },
        ],
      },
    ],
    countdowns: [],
  },
  'colossus-of-the-drylands': {
    description: "Il Potere di Kudamat (0–100) e l'Indicatore di Accumulo: imposta il numero di caselle come nel manuale.",
    trackers: [
      tracker({ name: 'Potere di Kudamat', max: 100, note: 'A 100 (o con tutti i colossi abbattuti) Kudamat emerge.' }),
      tracker({
        name: 'Indicatore di Accumulo',
        value: 1,
        min: 1,
        note: 'Riposo breve in caccia: +1; lungo: +2. Colosso abbattuto o indicatore pieno: tira 1d12 per casella, somma il più alto al Potere e riparti da 1.',
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  motherboard: {
    description: 'Tracciato di Corruzione facoltativo per i compagni resti dei ranger (imposta il massimo dal manuale).',
    trackers: [tracker({ name: 'Corruzione del compagno', perPc: true, note: "A inizio riposo il ranger tira il dado Paura: con 1 segna Corruzione." })],
    factions: [],
    tables: [],
    countdowns: [],
  },

  // --- Hope & Fear ------------------------------------------------------------------
  'reign-of-the-weredragon': {
    description: "Le cinque rivelazioni dell'Astromante e la riserva di Speranza dell'alleato potente. Le maledizioni si segnano sulla scheda dei PG.",
    trackers: [
      tracker({
        name: "Rivelazioni dell'Astromante",
        max: 5,
        note: 'Segreto, alleato potente, due chiavi della vittoria e luogo dello scontro finale. Con tutte e quattro le prime in mano, nel luogo dello scontro Forlorne arriva da sola e perde due delle sue caratteristiche passive.',
      }),
      tracker({
        name: "Speranza dell'alleato",
        value: 3,
        max: 3,
        note: "Torna a 3 all'inizio di ogni scena con Forlorne; un PG entro Lontana dall'alleato può spenderla come propria. Inutilizzabile se l'alleato è privo di sensi o morto.",
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  'dark-heart-of-andaluria': {
    description: 'La Caccia in cinque fasi e gli indizi liminali da rivelare durante la sessione.',
    trackers: [
      tracker({ name: 'Fase della Caccia', max: 5, note: '1 Arrivo · 2 Indagine · 3 Escalation · 4 Scontro · 5 Epilogo.' }),
      tracker({
        name: 'Indizi liminali rivelati',
        max: 6,
        note: 'Prepara 4–6 indizi senza legarli a un luogo; rivelali dove i PG cercano, adattandoli. Una volta detti diventano fatti.',
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  'journey-to-horizon': {
    description: 'Tracciato della Rovina in quattro ranghi (effetti automatici a 5 caselle) e Resistenza in viaggio per ogni PG.',
    trackers: [
      ...DOOM_TIERS.map((d) =>
        tracker({ name: `Rovina ${d.tier} — ${d.name}`, rule: d.rule, note: `A fine sessione segna una casella del rango del gruppo o inferiore. ${d.effect}` }),
      ),
      tracker({
        name: 'Resistenza in viaggio',
        perPc: true,
        max: ENDURANCE_START,
        rule: 'endurance',
        note: 'Regola facoltativa: a fine riposo ogni PG riparte da 6. In ogni esagono selvaggio tira il dado Speranza: ≤ Resistenza segna 1 Stress, altrimenti −1. A zero è Vulnerabile fino al riposo.',
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
}

/** I frame importati dall'edizione italiana usano gli stessi strumenti */
const PRESET_ALIASES: Record<string, string> = {
  'la-selva-avvizzente': 'the-witherwild',
  'cinque-stendardi-in-fiamme': 'five-banners-burning',
  'l-era-di-umbra': 'the-age-of-umbra',
  'il-colosso-delle-terre-aride': 'colossus-of-the-drylands',
  'la-scheda-madre': 'motherboard',
  'il-regno-del-drago-mannaro': 'reign-of-the-weredragon',
  'il-cuore-oscuro-di-andaluria': 'dark-heart-of-andaluria',
  'il-cammino-verso-l-orizzonte': 'journey-to-horizon',
}

export function presetFor(frameId: string | undefined | null): FramePreset | undefined {
  if (!frameId) return undefined
  // anche i frame dei supplementi ("imp~hope-fear~frame-…")
  const key = frameId.replace(/^imp(?:-|~[^~]+~)frame-/, '')
  return FRAME_PRESETS[PRESET_ALIASES[key] ?? key]
}
