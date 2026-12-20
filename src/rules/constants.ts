import { appLang, t } from '../i18n/i18n.ts'
import type { AdversaryType, BuiltinClassId, ClassId, Condition, CountdownKind, DomainCardType, EnvironmentType, Tier, TraitKey } from '../types.ts'

export interface ClassInfo {
  id: ClassId
  name: string
  nameEn: string
  domains: [string, string]
  evasion: number
  hp: number
  hopeFeature: string
  subclasses: string[]
  /** Espansione da cui proviene (assente: manuale base) */
  expansion?: 'hope-fear'
  /** Classe della casa, scritta dal GM (vedi `src/rules/classes.ts`) */
  custom?: true
}

/** Valori iniziali per classe (manuale base, cap. 1 "Classe"); nomi dell'edizione italiana */
export const CLASSES: Record<BuiltinClassId, ClassInfo> = {
  bard: { id: 'bard', name: 'Bardo', nameEn: 'Bard', domains: ['Grace', 'Codex'], evasion: 10, hp: 5, hopeFeature: 'Sceneggiata', subclasses: ['Trovatore', 'Oratore'] },
  druid: { id: 'druid', name: 'Druido', nameEn: 'Druid', domains: ['Sage', 'Arcana'], evasion: 10, hp: 6, hopeFeature: 'Evoluzione', subclasses: ['Custode degli Elementi', 'Custode del Rinnovamento'] },
  guardian: { id: 'guardian', name: 'Guardiano', nameEn: 'Guardian', domains: ['Valor', 'Blade'], evasion: 9, hp: 7, hopeFeature: 'Baluardo in Prima Linea', subclasses: ['Valoroso', 'Vendicatore'] },
  ranger: { id: 'ranger', name: 'Ranger', nameEn: 'Ranger', domains: ['Bone', 'Sage'], evasion: 12, hp: 6, hopeFeature: 'Tienili a Bada', subclasses: ['Ferale', 'Apripista'] },
  rogue: { id: 'rogue', name: 'Fuorilegge', nameEn: 'Rogue', domains: ['Midnight', 'Grace'], evasion: 12, hp: 6, hopeFeature: 'Schivata del Fuorilegge', subclasses: ['Ombra Notturna', 'Ladro'] },
  seraph: { id: 'seraph', name: 'Consacrato', nameEn: 'Seraph', domains: ['Splendor', 'Valor'], evasion: 9, hp: 7, hopeFeature: 'Proteggere la Vita', subclasses: ['Emissario Divino', 'Sentinella Alata'] },
  sorcerer: { id: 'sorcerer', name: 'Stregone', nameEn: 'Sorcerer', domains: ['Arcana', 'Midnight'], evasion: 10, hp: 6, hopeFeature: 'Magia Volatile', subclasses: ['Potere Elementale', 'Potere Primordiale'] },
  warrior: { id: 'warrior', name: 'Guerriero', nameEn: 'Warrior', domains: ['Blade', 'Bone'], evasion: 11, hp: 6, hopeFeature: 'Nessuna Tregua', subclasses: ['Chiamata del Coraggio', 'Chiamata dello Sterminatore'] },
  wizard: { id: 'wizard', name: 'Mago', nameEn: 'Wizard', domains: ['Codex', 'Splendor'], evasion: 11, hp: 5, hopeFeature: 'Non Questa Volta', subclasses: ['Scuola della Conoscenza', 'Scuola della Guerra'] },
  // Hope & Fear, edizione italiana; gli alias storici sono in hopeFearNames.ts.
  assassin: { id: 'assassin', name: 'Assassino', nameEn: 'Assassin', domains: ['Blade', 'Midnight'], evasion: 12, hp: 5, hopeFeature: 'Determinazione Letale', subclasses: ['Gilda dei Carnefici', 'Gilda degli Avvelenatori'], expansion: 'hope-fear' },
  brawler: { id: 'brawler', name: 'Lottatore', nameEn: 'Brawler', domains: ['Valor', 'Bone'], evasion: 10, hp: 6, hopeFeature: 'Pronto alla Lotta', subclasses: ['Juggernaut', 'Artista Marziale'], expansion: 'hope-fear' },
  warlock: { id: 'warlock', name: 'Warlock', nameEn: 'Warlock', domains: ['Dread', 'Grace'], evasion: 11, hp: 5, hopeFeature: 'Dono del Patrono', subclasses: ["Patto dell'Infinito", "Patto dell'Ira"], expansion: 'hope-fear' },
  witch: { id: 'witch', name: 'Strega', nameEn: 'Witch', domains: ['Sage', 'Dread'], evasion: 10, hp: 6, hopeFeature: 'Fascino della Strega', subclasses: ['Strega Liminale', 'Strega Lunare'], expansion: 'hope-fear' },
}

export const CLASS_IDS = Object.keys(CLASSES) as BuiltinClassId[]

/** Nomi inglesi delle sottoclassi (schede create con le versioni precedenti dell'app) */
export const SUBCLASS_EN_TO_IT: Record<string, string> = {
  Troubadour: 'Trovatore',
  Wordsmith: 'Oratore',
  'Warden of the Elements': 'Custode degli Elementi',
  'Warden of Renewal': 'Custode del Rinnovamento',
  Stalwart: 'Valoroso',
  Vengeance: 'Vendicatore',
  Beastbound: 'Ferale',
  Wayfinder: 'Apripista',
  Nightwalker: 'Ombra Notturna',
  Syndicate: 'Ladro',
  'Divine Wielder': 'Emissario Divino',
  'Winged Sentinel': 'Sentinella Alata',
  'Elemental Origin': 'Potere Elementale',
  'Primal Origin': 'Potere Primordiale',
  'Call of the Brave': 'Chiamata del Coraggio',
  'Call of the Slayer': 'Chiamata dello Sterminatore',
  'School of Knowledge': 'Scuola della Conoscenza',
  'School of War': 'Scuola della Guerra',
  'Executioners Guild': 'Gilda dei Carnefici',
  'Poisoners Guild': 'Gilda degli Avvelenatori',
  Juggernaut: 'Juggernaut',
  'Martial Artist': 'Artista Marziale',
  'Pact of the Endless': "Patto dell'Infinito",
  'Pact of the Wrathful': "Patto dell'Ira",
  Hedge: 'Strega Liminale',
  Moon: 'Strega Lunare',
}

/** Origini dell'edizione italiana, con il nome inglese */
export const ANCESTRY_NAMES: [string, string][] = [
  ['Clank', 'Clank'], ['Drakona', 'Drakona'], ['Nano', 'Dwarf'], ['Elfo', 'Elf'], ['Fatato', 'Faerie'], ['Fauno', 'Faun'],
  ['Firbolg', 'Firbolg'], ['Fungril', 'Fungril'], ['Galapa', 'Galapa'], ['Gigante', 'Giant'], ['Goblin', 'Goblin'], ['Halfling', 'Halfling'],
  ['Umano', 'Human'], ['Infernis', 'Infernis'], ['Katàri', 'Katari'], ['Orco', 'Orc'], ['Ribbet', 'Ribbet'], ['Simiah', 'Simiah'],
  // Hope & Fear
  ['Aetheris', 'Aetheris'], ['Stirpe della Terra', 'Earthkin'], ['Stirpe della Brace', 'Emberkin'], ['Stirpe del Cielo', 'Skykin'],
  ['Stirpe della Marea', 'Tidekin'], ['Gnomo', 'Gnome'],
]

/** Comunità dell'edizione italiana, con il nome inglese */
export const COMMUNITY_NAMES: [string, string][] = [
  ['Privilegiata', 'Highborne'], ['Erudita', 'Loreborne'], ['Austera', 'Orderborne'], ['Montanara', 'Ridgeborne'], ['Marittima', 'Seaborne'],
  ['Bassifondi', 'Slyborne'], ['Sotterranea', 'Underborne'], ['Nomade', 'Wanderborne'], ['Forestale', 'Wildborne'],
  // Hope & Fear
  ['Desertica', 'Duneborne'], ['Affrancata', 'Freeborne'], ['Artica', 'Frostborne'], ['Rustica', 'Hearthborne'], ['Esule', 'Reborne'],
  ['Marziale', 'Warborne'],
]

export const ANCESTRIES = ANCESTRY_NAMES.map(([it]) => it)
export const COMMUNITIES = COMMUNITY_NAMES.map(([it]) => it)

/** Opzioni introdotte da Hope & Fear: il GM può nasconderle nelle impostazioni */
export const HOPE_FEAR_OPTIONS = new Set([
  'Aetheris', 'Stirpe della Terra', 'Stirpe della Brace', 'Stirpe del Cielo', 'Stirpe della Marea', 'Gnomo',
  'Desertica', 'Affrancata', 'Artica', 'Rustica', 'Esule', 'Marziale',
])

export const TRAITS: { key: TraitKey; name: string; nameEn: string; verbs: string }[] = [
  { key: 'agility', name: 'Agilità', nameEn: 'Agility', verbs: 'scattare, saltare, manovrare' },
  { key: 'strength', name: 'Forza', nameEn: 'Strength', verbs: 'sollevare, sfondare, lottare' },
  { key: 'finesse', name: 'Astuzia', nameEn: 'Finesse', verbs: 'controllare, nascondersi, armeggiare' },
  { key: 'instinct', name: 'Istinto', nameEn: 'Instinct', verbs: 'percepire, intuire, orientarsi' },
  { key: 'presence', name: 'Presenza', nameEn: 'Presence', verbs: 'affascinare, esibirsi, ingannare' },
  { key: 'knowledge', name: 'Conoscenza', nameEn: 'Knowledge', verbs: 'ricordare, analizzare, comprendere' },
]

export const TRAIT_NAME: Record<TraitKey, string> = Object.fromEntries(TRAITS.map((t) => [t.key, t.name])) as Record<TraitKey, string>

/** Modificatori iniziali da distribuire tra i tratti */
export const STARTING_TRAIT_ARRAY = [2, 1, 1, 0, 0, -1]

export const CONDITIONS: { key: Condition; name: string; hint: string }[] = [
  { key: 'hidden', name: 'Nascosto', hint: 'I tiri contro di lui hanno svantaggio. Finisce se viene visto o attacca.' },
  { key: 'restrained', name: 'Trattenuto', hint: 'Non può muoversi, ma può agire dalla sua posizione.' },
  { key: 'vulnerable', name: 'Vulnerabile', hint: 'Tutti i tiri che lo bersagliano hanno vantaggio.' },
]

export const RANGES = [
  { name: 'Mischia', en: 'Melee', hint: 'a portata di mano (circa 1 m)', grid: 'a contatto' },
  { name: 'Prossima', en: 'Very Close', hint: '1,5–3 m', grid: 'una carta da gioco (5–8 cm)' },
  { name: 'Ravvicinata', en: 'Close', hint: '3–9 m', grid: 'una penna (12–15 cm)' },
  { name: 'Lontana', en: 'Far', hint: '9–30 m', grid: 'lato lungo di un foglio (27–30 cm)' },
  { name: 'Remota', en: 'Very Far', hint: '30–90 m', grid: 'oltre Lontana, dentro la scena' },
]

export const RANGE_IT: Record<string, string> = Object.fromEntries(RANGES.map((r) => [r.en, r.name]))

export const DIFFICULTY_LADDER = [
  { value: 5, label: 'Molto facile' },
  { value: 10, label: 'Facile' },
  { value: 15, label: 'Media' },
  { value: 20, label: 'Difficile' },
  { value: 25, label: 'Molto difficile' },
  { value: 30, label: 'Quasi impossibile' },
]

export const MAX_FEAR = 12
export const MAX_HOPE = 6
export const BASE_STRESS = 6
export const START_HOPE = 2

export function tierOfLevel(level: number): Tier {
  if (level <= 1) return 1
  if (level <= 4) return 2
  if (level <= 7) return 3
  return 4
}

export const ADVERSARY_TYPES: { type: AdversaryType; name: string; cost: number; hint: string }[] = [
  { type: 'Bruiser', name: 'Bruto', cost: 4, hint: 'Resistente, colpi potenti' },
  { type: 'Horde', name: 'Orda', cost: 2, hint: 'Gruppo che agisce come unità; danno dimezzato a metà PF' },
  { type: 'Leader', name: 'Condottiero', cost: 3, hint: 'Comanda, evoca e potenzia gli alleati' },
  { type: 'Minion', name: 'Seguace', cost: 1, hint: 'Cade al primo danno; costo per gruppo pari al n. di PG' },
  { type: 'Ranged', name: 'Tiratore', cost: 2, hint: 'Fragile da vicino, letale a distanza' },
  { type: 'Skulk', name: 'Sicario', cost: 2, hint: 'Imboscate, mobilità, colpi su bersagli isolati' },
  { type: 'Social', name: 'Controparte', cost: 1, hint: 'Sfida da superare parlando' },
  { type: 'Solo', name: 'Solitario', cost: 5, hint: 'Sfida per l\'intero gruppo' },
  { type: 'Standard', name: 'Avversario Base', cost: 2, hint: 'Truppa tipica della sua fazione' },
  { type: 'Support', name: 'Supporto', cost: 1, hint: 'Potenzia alleati, ostacola i PG' },
]

export const ADVERSARY_TYPE_INFO = Object.fromEntries(ADVERSARY_TYPES.map((t) => [t.type, t])) as Record<
  AdversaryType,
  (typeof ADVERSARY_TYPES)[number]
>

export const ENVIRONMENT_TYPE_NAME: Record<EnvironmentType, string> = {
  Exploration: 'Esplorazione',
  Social: 'Contesto Sociale',
  Traversal: 'Attraversamento',
  Event: 'Evento',
}

/** Statistiche improvvisate per rango (cap. 4 "Improvising Adversaries") */
export const IMPROVISED_STATS: Record<Tier, { atk: number; damageLow: string; damageHigh: string; difficulty: number; major: number; severe: number }> = {
  1: { atk: 1, damageLow: '1d6+2', damageHigh: '1d12+4', difficulty: 11, major: 7, severe: 12 },
  2: { atk: 2, damageLow: '2d6+3', damageHigh: '2d12+4', difficulty: 14, major: 10, severe: 20 },
  3: { atk: 3, damageLow: '3d8+3', damageHigh: '3d12+5', difficulty: 17, major: 20, severe: 32 },
  4: { atk: 4, damageLow: '4d8+10', damageHigh: '4d12+15', difficulty: 20, major: 25, severe: 45 },
}

/** Quanta Paura spendere per tipo di scena (cap. 3) */
export const FEAR_BY_SCENE = [
  { scene: t('Incidentale'), range: '0–1', examples: t('chiacchiere tra PG, raccogliere informazioni, fare acquisti, riposo') },
  { scene: t('Minore'), range: '1–3', examples: t('viaggio, piccola scaramuccia che introduce una minaccia') },
  { scene: t('Normale'), range: '2–4', examples: t('battaglia con un obiettivo, viaggio pericoloso, negoziato teso') },
  { scene: t('Maggiore'), range: '4–8', examples: t('battaglia con Solitario o Condottiero, svolta personale di un PG') },
  { scene: t('Climax'), range: '6–12', examples: t('scontro col cattivo dell\'arco, grande set piece') },
]

export type RollOutcome = 'crit' | 'successHope' | 'successFear' | 'failHope' | 'failFear'

export const OUTCOME_LABEL: Record<RollOutcome, string> = {
  crit: 'Successo critico',
  successHope: 'Successo con Speranza',
  successFear: 'Successo con Paura',
  failHope: 'Fallimento con Speranza',
  failFear: 'Fallimento con Paura',
}

export const OUTCOME_SHORT: Record<RollOutcome, string> = {
  crit: 'Sì, e anche di più',
  successHope: 'Sì, e…',
  successFear: 'Sì, ma…',
  failHope: 'No, ma…',
  failFear: 'No, e…',
}

/** Avanzamento dei countdown dinamici in base all'esito del tiro (cap. 3 "Countdowns") */
export const DYNAMIC_ADVANCE: Record<Exclude<CountdownKind, 'normal'>, Record<RollOutcome, number>> = {
  progress: { failFear: 0, failHope: 0, successFear: 1, successHope: 2, crit: 3 },
  consequence: { failFear: 3, failHope: 2, successFear: 1, successHope: 0, crit: 0 },
}

export const DOMAINS = ['Arcana', 'Blade', 'Bone', 'Codex', 'Grace', 'Midnight', 'Sage', 'Splendor', 'Valor', 'Dread']

/** Nomi dei domini nell'edizione italiana (le carte restano salvate con la chiave inglese) */
export const DOMAIN_IT: Record<string, string> = {
  Arcana: 'Arcano',
  Blade: 'Lame',
  Bone: 'Ossa',
  Codex: 'Codice',
  Grace: 'Grazia',
  Midnight: 'Mezzanotte',
  Sage: 'Saggezza',
  Splendor: 'Splendore',
  Valor: 'Valore',
  // Hope & Fear (traduzione dell'app)
  Dread: 'Terrore',
}

/** Nome del dominio nella lingua dell'app: in inglese la chiave stessa */
export function domainLabel(d: string): string {
  return appLang() === 'en' ? d : DOMAIN_IT[d] ?? d
}

export const CARD_TYPE_IT: Record<DomainCardType, string> = { Spell: 'Incantesimo', Ability: 'Abilità', Grimoire: 'Grimorio' }
