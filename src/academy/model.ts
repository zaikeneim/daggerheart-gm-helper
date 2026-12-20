export type Audience = 'tutti' | 'giocatori' | 'gm'
export type Level = 'base' | 'intermedio' | 'avanzato'
export type Kind = 'inizio' | 'principio' | 'fondamentale' | 'avanzata' | 'opzionale' | 'giocatore' | 'gm' | 'esempio' | 'glossario'
export type Status = 'bozza' | 'generato' | 'in-revisione' | 'validato' | 'pubblicato' | 'obsoleto' | 'in-conflitto' | 'archiviato'
export type Nature = 'regola' | 'principio ufficiale' | 'suggerimento didattico' | 'esempio originale' | 'opzionale ufficiale' | 'supplemento' | 'playtest' | 'interpretazione' | 'house rule'
export type SourceKind = 'srd' | 'manuale' | 'quickstart' | 'supplemento' | 'errata' | 'faq' | 'playtest' | 'personale'

export interface Source {
  id: string
  title: string
  author: string
  publisher: string
  system: string
  edition: string
  language: string
  version: string
  kind: SourceKind
  published?: string
  imported?: string
  hash: string
  license?: string
  validated: boolean
  url?: string
}

export interface SourceRef {
  source: string
  /** Sezione nel documento importato o pagina fisica nel PDF ufficiale. */
  locator: string
  section: string
  printed?: string
  hash?: string
}

export interface Entry {
  id: string
  title: string
  summary: string
  body: string
  kind: Kind
  nature: Nature
  audience: Audience
  level: Level
  refs: SourceRef[]
  terms?: string[]
  steps?: string[]
  example?: string
  caution?: string
  when?: string
  avoid?: string
  prerequisites?: string[]
  related?: string[]
  /** Solo visibilità locale. I materiali di presentazione sono un insieme distinto. */
  gmOnly?: boolean
}

export interface Revision {
  entry: Entry
  version: number
  date: string
  status: Status
}

export interface SourceUnit {
  locator: string
  heading: string
  text: string
  page?: number
  printed?: string
}

export interface SourceVersion extends Source {
  format: 'pdf' | 'md' | 'txt' | 'html' | 'json' | 'docx'
  parts: number
  warning?: string
}

export interface Study {
  started: string[]
  done: string[]
  bookmarks: string[]
  recent: string[]
  attempts: Record<string, { passed: boolean | null; date: string; count: number }>
}

export interface HouseChange {
  title: string
  text: string
  date: string
  active: boolean
}

export const INSIGHT_TYPES = ['Errore verificato', 'Possibile errore', 'Informazione insufficiente', 'House rule', 'Scelta deliberata del GM', 'Interpretazione alternativa', 'Suggerimento narrativo'] as const
export interface Insight {
  id: string
  session: string
  type: typeof INSIGHT_TYPES[number]
  evidence: string
  lesson: string
  date: string
}

export interface CampaignRuleset {
  optional: string[]
  house: Record<string, HouseChange[]>
  insights: Insight[]
}

export interface AcademyState {
  schema: 1
  study: Study
  campaigns: Record<string, CampaignRuleset>
  sources: SourceVersion[]
  contents: Revision[]
}

export const KINDS: Record<Kind, string> = {
  inizio: 'Come si gioca', principio: 'Regole d’oro', fondamentale: 'Regole fondamentali',
  avanzata: 'Regole avanzate', opzionale: 'Regole opzionali', giocatore: 'Accademia del giocatore',
  gm: 'Accademia del GM', esempio: 'Esempi e situazioni', glossario: 'Glossario',
}
export const SOURCE_KINDS: Record<SourceKind, string> = {
  srd: 'SRD', manuale: 'Manuale', quickstart: 'Quickstart', supplemento: 'Supplemento',
  errata: 'Errata', faq: 'FAQ', playtest: 'Playtest', personale: 'Documento personale',
}
export const AUDIENCES: Record<Audience, string> = { tutti: 'Tutti', giocatori: 'Giocatori', gm: 'Game Master' }
export const LEVELS: Record<Level, string> = { base: 'Introduttivo', intermedio: 'Intermedio', avanzato: 'Avanzato' }
