/**
 * Spunti di narrazione già scritti, pronti da leggere al tavolo (nessuna AI).
 * Tutti i testi sono originali; i termini di gioco seguono l'edizione italiana.
 */
import { COMPLICATION_IDEAS, FEAR_IDEAS, OUTCOME_IDEAS } from './table.ts'
import { COMMUNITY_IDEAS, NPC_IDEAS, PLACE_IDEAS, RUMOR_IDEAS, SENSE_IDEAS, WEATHER_IDEAS } from './world.ts'
import {
  BATTLEFIELD_IDEAS,
  CLUE_IDEAS,
  DILEMMA_IDEAS,
  ENCOUNTER_IDEAS,
  ENDING_IDEAS,
  ENEMY_LINE_IDEAS,
  HOOK_IDEAS,
  ITEM_IDEAS,
  QUESTION_IDEAS,
  REST_IDEAS,
} from './story.ts'

export type IdeaCategory =
  | 'esiti'
  | 'paura'
  | 'complicazioni'
  | 'png'
  | 'luoghi'
  | 'sensi'
  | 'voci'
  | 'agganci'
  | 'incontri'
  | 'riposo'
  | 'domande'
  | 'indizi'
  | 'oggetti'
  | 'battute'
  | 'scontro'
  | 'dilemmi'
  | 'finali'
  | 'meteo'
  | 'nomi'
  | 'comunita'

export interface Idea {
  id: string
  category: IdeaCategory
  /** etichetta breve facoltativa (es. l'esito del tiro) */
  tag?: string
  text: string
}

export const IDEA_CATEGORIES: { key: IdeaCategory; label: string }[] = [
  { key: 'esiti', label: 'Esiti dei tiri' },
  { key: 'paura', label: 'Mosse di Paura' },
  { key: 'complicazioni', label: 'Complicazioni' },
  { key: 'png', label: 'PNG pronti' },
  { key: 'luoghi', label: 'Luoghi da descrivere' },
  { key: 'sensi', label: 'Dettagli sensoriali' },
  { key: 'voci', label: 'Voci e dicerie' },
  { key: 'agganci', label: 'Agganci d’avventura' },
  { key: 'incontri', label: 'Incontri lungo la strada' },
  { key: 'riposo', label: 'Eventi durante il riposo' },
  { key: 'domande', label: 'Domande ai giocatori' },
  { key: 'indizi', label: 'Indizi e segreti' },
  { key: 'oggetti', label: 'Oggetti curiosi' },
  { key: 'battute', label: 'Battute degli avversari' },
  { key: 'scontro', label: 'Elementi del campo di battaglia' },
  { key: 'dilemmi', label: 'Dilemmi' },
  { key: 'finali', label: 'Finali di sessione' },
  { key: 'meteo', label: 'Meteo e atmosfera' },
  { key: 'nomi', label: 'Nomi di locande e luoghi' },
  { key: 'comunita', label: 'Città e comunità' },
]

const OUTCOME_TAGS: Record<keyof typeof OUTCOME_IDEAS, string> = {
  crit: 'Successo critico',
  successHope: 'Successo con Speranza',
  successFear: 'Successo con Paura',
  failHope: 'Fallimento con Speranza',
  failFear: 'Fallimento con Paura',
}

const INN_NAMES = [
  'Il Cinghiale Distratto',
  'La Lanterna Storta',
  'Il Gufo che Ride',
  'La Pentola d’Oro',
  'Il Riposo del Viandante',
  'La Botte Senza Fondo',
  'Il Drago Addormentato',
  'La Corona Ammaccata',
  'Il Ponte dei Sospiri',
  'La Volpe e il Grappolo',
  'Il Fuoco di Brace',
  'La Sirena Stonata',
  'Il Barile Fortunato',
  'La Stella del Mattino',
  'Il Corvo Bianco',
  'La Locanda dell’Ultimo Miglio',
  'Il Boccale Rovesciato',
  'La Rosa dei Venti',
  'Il Cavallo Zoppo',
  'La Taverna delle Tre Lune',
  'Il Mulino Cantante',
  'La Chiave Perduta',
  'L’Orso Goloso',
  'La Candela Infinita',
  'Il Nido della Gazza',
  'La Spada Arrugginita',
  'Il Mantello Rattoppato',
  'La Brocca Felice',
  'Il Trifoglio Verde',
  'La Quercia Cava',
]

const PLACE_NAMES = [
  'Valfredda, borgo di montagna',
  'Porto Salmastro, città di pescatori',
  'Rocca Spinosa, fortezza di confine',
  'Acquachiara, villaggio sul lago',
  'Pietranera, città mineraria',
  'Selvascura, foresta antica',
  'Campo dei Corvi, pianura battuta dal vento',
  'Fossombra, gola profonda',
  'Lucerna, città dei fari',
  'Colle delle Campane, monastero',
  'Mezzaluna, oasi nel deserto',
  'Torrebruma, castello nella nebbia',
  'Sette Ponti, città sui canali',
  'Grigiolago, palude',
  'Vetta del Falco, passo di montagna',
  'Borgoruota, villaggio di carrettieri',
  'Salicaria, villaggio di erboristi',
  'Ventaspra, scogliera',
  'Ferrovivo, città delle fucine',
  'Ombrasecca, rovine nel deserto',
  'Fiordaliso, città dei giardini',
  'Gelocupo, villaggio tra i ghiacci',
  'Cardopino, bosco di pini',
  'Tramonte, valle tra due catene',
  'Sorgentina, villaggio di pastori',
  'Brunalba, porto commerciale',
  'Malapiana, terre desolate',
  'Isola delle Gazze, scoglio abitato',
  'Faggeta Muta, bosco silenzioso',
  'Rivavecchia, capitale decaduta',
]

let cache: Idea[] | null = null

/** Tutti gli spunti, in ordine di categoria. */
export function allIdeas(): Idea[] {
  if (cache) return cache
  const out: Idea[] = []
  const add = (category: IdeaCategory, texts: string[], tag?: string, key: string = category) =>
    texts.forEach((text, i) => out.push({ id: `${key}-${i + 1}`, category, text, ...(tag ? { tag } : {}) }))
  for (const k of Object.keys(OUTCOME_IDEAS) as (keyof typeof OUTCOME_IDEAS)[]) add('esiti', OUTCOME_IDEAS[k], OUTCOME_TAGS[k], `esiti-${k}`)
  add('paura', FEAR_IDEAS)
  add('complicazioni', COMPLICATION_IDEAS)
  add('png', NPC_IDEAS)
  add('luoghi', PLACE_IDEAS)
  add('sensi', SENSE_IDEAS)
  add('voci', RUMOR_IDEAS)
  add('agganci', HOOK_IDEAS)
  add('incontri', ENCOUNTER_IDEAS)
  add('riposo', REST_IDEAS)
  add('domande', QUESTION_IDEAS)
  add('indizi', CLUE_IDEAS)
  add('oggetti', ITEM_IDEAS)
  add('battute', ENEMY_LINE_IDEAS)
  add('scontro', BATTLEFIELD_IDEAS)
  add('dilemmi', DILEMMA_IDEAS)
  add('finali', ENDING_IDEAS)
  add('meteo', WEATHER_IDEAS)
  add('nomi', INN_NAMES, 'Locanda', 'nomi-locanda')
  add('nomi', PLACE_NAMES, 'Luogo', 'nomi-luogo')
  add('comunita', COMMUNITY_IDEAS)
  cache = out
  return out
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** Cerca per parole (senza accenti) e, se data, per categoria. */
export function searchIdeas(query: string, category: IdeaCategory | '' = ''): Idea[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return allIdeas().filter((idea) => (!category || idea.category === category) && words.every((w) => fold(`${idea.tag ?? ''} ${idea.text}`).includes(w)))
}

/** Testo da copiare o da aggiungere alle note. */
export function ideaText(idea: Idea): string {
  return idea.tag && idea.category === 'esiti' ? `${idea.tag}: ${idea.text}` : idea.text
}
