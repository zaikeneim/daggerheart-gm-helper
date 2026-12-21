import type { Campaign, CampaignTracker, Countdown, Faction, FrameSectionKey, RandomTable, RandomTableEntry, SessionZero } from '../types.ts'
import { DOOM_TIERS, ENDURANCE_START } from './hopeFear.ts'
import { t } from '../i18n/i18n.ts'

export const FRAME_SECTIONS: { key: FrameSectionKey; label: string }[] = [
  { key: 'pitch', label: t('Presentazione') },
  { key: 'overview', label: t('Panoramica') },
  { key: 'communities', label: t('Comunità') },
  { key: 'ancestries', label: t('Discendenze') },
  { key: 'classes', label: t('Classi') },
  { key: 'playerPrinciples', label: t('Principi dei giocatori') },
  { key: 'gmPrinciples', label: t('Principi del GM') },
  { key: 'distinctions', label: t('Elementi distintivi') },
  { key: 'incitingIncident', label: t('Evento scatenante') },
  { key: 'mechanics', label: t('Meccaniche di campagna') },
]

/** Titoli "### …" di una sezione del frame (es. i principi del GM) */
export function sectionTitles(text: string | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .filter((l) => l.startsWith('### '))
    .map((l) => l.slice(4))
}

export const TONE_OPTIONS = [
  t('Avventuroso'), t('Accogliente'), t('Drammatico'), t('Divertente'), t('Scanzonato'), t('Crudo'), t('Intimo'),
  t('Leggero'), t('Politico'), t('Romantico'), t('Spaventoso'), t('Stravagante'), t('Epico'), t('Cupo'),
]

export const SAFETY_TOOLS = [
  { key: 'lines-veils', label: t('Linee e veli'), hint: t('Linee: contenuti che non compaiono mai. Veli: contenuti che restano fuori scena.') },
  { key: 'x-card', label: 'X-card', hint: t('Chiunque può toccarla per togliere un contenuto dalla scena, senza spiegazioni.') },
  { key: 'open-door', label: t('Porta aperta'), hint: t('Chiunque può prendersi una pausa o lasciare la sessione senza giustificarsi.') },
  { key: 'check-in', label: 'Check-in', hint: t('Il GM chiede ogni tanto come sta andando, soprattutto dopo scene intense.') },
  { key: 'stars-wishes', label: t('Stelle e desideri'), hint: t('A fine sessione: cosa è piaciuto e cosa si vorrebbe vedere.') },
]

/** Domande generiche per la sessione zero (in aggiunta a quelle del frame) */
export const GENERIC_SESSION_ZERO = [
  t('Che tipo di storia vogliamo raccontare: eroica, cupa, comica, intima?'),
  t('Quanto spazio vogliamo dare a combattimento, esplorazione e dialoghi?'),
  t('Quanto deve essere letale la campagna? La morte di un PG va bene?'),
  t('Vogliamo conflitti tra i PG? Fino a che punto?'),
  t('Ci sono temi che vogliamo esplorare a fondo?'),
  t('Quanto spesso giochiamo, per quanto tempo, e come gestiamo le assenze?'),
]

export function emptySessionZero(): SessionZero {
  return { concept: '', aim: '', tones: [], subject: '', lines: [], veils: [], tools: ['lines-veils', 'x-card'], answers: {}, notes: '' }
}

export function emptyCampaign(): Campaign {
  return {
    name: t('La mia campagna'),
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
  [-3]: t('Nemesi'),
  [-2]: t('Nemici'),
  [-1]: t('Ostili'),
  0: t('Neutrali'),
  1: t('Amichevoli'),
  2: t('Alleati'),
  3: t('Alleati stretti'),
}

export function rollOnTable(table: RandomTable, rng: () => number = Math.random): { roll: number; entry?: RandomTableEntry } {
  const roll = Math.floor(rng() * table.die) + 1
  return { roll, entry: table.entries.find((e) => roll >= e.from && roll <= e.to) }
}

/**
 * Tabelle scritte a righe: "1-2: testo", "12: testo [+1 Speranza]", "3–5: testo [+2 Paura]" (anche [+1 Hope], [+2 Fear]).
 * Tra parentesi quadre gli effetti da applicare in automatico.
 */
export function parseTableEntries(text: string): RandomTableEntry[] {
  const entries: RandomTableEntry[] = []
  for (const raw of text.split('\n')) {
    const m = raw.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?\s*[:.)]\s*(.+)$/)
    if (!m) continue
    let body = m[3]
    const entry: RandomTableEntry = { from: parseInt(m[1], 10), to: parseInt(m[2] ?? m[1], 10), text: '' }
    const fear = body.match(/\[\s*\+?(\d+)\s*(?:Paura|Fear)\s*\]/i)
    const hope = body.match(/\[\s*\+?(\d+)\s*(?:Speranza|Hope)[^\]]*\]/i)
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
      const effects = [e.fear ? t('[+{fear} Paura]', { fear: e.fear }) : '', e.hopeEach ? t('[+{hopeEach} Speranza a ogni PG]', { hopeEach: e.hopeEach }) : ''].filter(Boolean).join(' ')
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
    description: t('Gettoni Avvizzimento per ogni PG: tra una sessione e l’altra si azzerano e il GM guadagna altrettanta Paura.'),
    trackers: [
      tracker({
        name: t('Gettoni Avvizzimento'),
        perPc: true,
        sessionReset: 'clearToFear',
        note: t('Danno Grave da un avversario o ambiente Avvizzito: +1 gettone, poi il PG tira il dado Paura: se ≤ gettoni, cicatrice e azzera.'),
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  'five-banners-burning': {
    description: t('Le cinque nazioni con le loro relazioni (−3…+3) e un conto alla rovescia di obiettivo maggiore (10 passi) per ognuna.'),
    trackers: [],
    factions: NATIONS.map((name) => ({ name, note: '' })),
    tables: [],
    countdowns: NATIONS.map((n) => countdown(t('{n}: obiettivo maggiore', { n }), 10, t('{n} raggiunge il suo obiettivo maggiore', { n }))),
  },
  'the-age-of-umbra': {
    description: t('Tabella dell\'Oscurità in agguato (d12) da tirare dopo i riposi lontano da una Pira Sacra.'),
    trackers: [],
    factions: [],
    tables: [
      {
        name: t('Oscurità in agguato'),
        die: 12,
        afterRest: true,
        note: t('Dopo un riposo lontano da una Pira Sacra. Con Veglia un PG può sostituire il tiro con il suo Dado Speranza; fra più sentinelle vale il risultato più alto.'),
        entries: [
          { from: 1, to: 2, text: t('Qualcosa di mostruoso li trova nel buio: un avversario a scelta del GM attacca.') },
          { from: 3, to: 5, text: t('Qualcosa di terrificante si aggira vicino.'), fear: 2 },
          { from: 6, to: 9, text: t('L\'oscurità si fa più opprimente.'), fear: 1 },
          { from: 10, to: 11, text: t('Il riposo passa indisturbato.') },
          { from: 12, to: 12, text: t('Un presagio di speranza.'), hopeEach: 1 },
        ],
      },
    ],
    countdowns: [],
  },
  'colossus-of-the-drylands': {
    description: t('Il Potere di Kudamat (0–100) e l\'Indicatore di Accumulo: imposta il numero di caselle come nel manuale.'),
    trackers: [
      tracker({ name: t('Potere di Kudamat'), max: 100, note: t('A 100 (o con tutti i colossi abbattuti) Kudamat emerge.') }),
      tracker({
        name: t('Indicatore di Accumulo'),
        value: 1,
        min: 1,
        note: t('Riposo breve in caccia: +1; lungo: +2. Colosso abbattuto o indicatore pieno: tira 1d12 per casella, somma il più alto al Potere e riparti da 1.'),
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  motherboard: {
    description: t('Tracciato di Corruzione facoltativo per i compagni resti dei ranger (imposta il massimo dal manuale).'),
    trackers: [tracker({ name: t('Corruzione del compagno'), perPc: true, note: t('A inizio riposo il ranger tira il dado Paura: con 1 segna Corruzione.') })],
    factions: [],
    tables: [],
    countdowns: [],
  },

  // --- Hope & Fear ------------------------------------------------------------------
  'reign-of-the-weredragon': {
    description: t('Le cinque rivelazioni dell\'Astromante e la riserva di Speranza dell\'alleato potente. Le maledizioni si segnano sulla scheda dei PG.'),
    trackers: [
      tracker({
        name: t('Rivelazioni dell\'Astromante'),
        max: 5,
        note: t('Segreto, alleato potente, due chiavi della vittoria e luogo dello scontro finale. Con tutte e quattro le prime in mano, nel luogo dello scontro Forlorne arriva da sola e perde due delle sue caratteristiche passive.'),
      }),
      tracker({
        name: t('Speranza dell\'alleato'),
        value: 3,
        max: 3,
        note: t('Torna a 3 all\'inizio di ogni scena con Forlorne; un PG entro Lontana dall\'alleato può spenderla come propria. Inutilizzabile se l\'alleato è privo di sensi o morto.'),
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  'dark-heart-of-andaluria': {
    description: t('La Caccia in cinque fasi e gli indizi liminali da rivelare durante la sessione.'),
    trackers: [
      tracker({ name: t('Fase della Caccia'), max: 5, note: t('1 Arrivo · 2 Indagine · 3 Escalation · 4 Scontro · 5 Epilogo.') }),
      tracker({
        name: t('Indizi liminali rivelati'),
        max: 6,
        note: t('Prepara 4–6 indizi senza legarli a un luogo; rivelali dove i PG cercano, adattandoli. Una volta detti diventano fatti.'),
      }),
    ],
    factions: [],
    tables: [],
    countdowns: [],
  },
  'journey-to-horizon': {
    description: t('Tracciato della Rovina in quattro ranghi (effetti automatici a 5 caselle) e Resistenza in viaggio per ogni PG.'),
    trackers: [
      ...DOOM_TIERS.map((d) =>
        tracker({ name: t('Rovina {tier} — {name}', { tier: d.tier, name: d.name }), rule: d.rule, note: t('A fine sessione segna una casella del rango del gruppo o inferiore. {effect}', { effect: d.effect }) }),
      ),
      tracker({
        name: t('Resistenza in viaggio'),
        perPc: true,
        max: ENDURANCE_START,
        rule: 'endurance',
        note: t('Regola facoltativa: a fine riposo ogni PG riparte da 6. In ogni esagono selvaggio tira il dado Speranza: ≤ Resistenza segna 1 Stress, altrimenti −1. A zero è Vulnerabile fino al riposo.'),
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
