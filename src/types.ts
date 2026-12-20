export type TraitKey = 'agility' | 'strength' | 'finesse' | 'instinct' | 'presence' | 'knowledge'

export type Condition = 'hidden' | 'restrained' | 'vulnerable'

/** Classi del manuale base e di Hope & Fear */
export type BuiltinClassId =
  | 'bard'
  | 'druid'
  | 'guardian'
  | 'ranger'
  | 'rogue'
  | 'seraph'
  | 'sorcerer'
  | 'warrior'
  | 'wizard'
  // Hope & Fear
  | 'assassin'
  | 'brawler'
  | 'warlock'
  | 'witch'

/** Classe ufficiale o «della casa» (`custom-…`, definita dal GM nel Compendio) */
export type CustomClassId = `custom-${string}`
export type ClassId = BuiltinClassId | CustomClassId

export type Tier = 1 | 2 | 3 | 4

export type RangeBand = 'Melee' | 'Very Close' | 'Close' | 'Far' | 'Very Far'

export interface Experience {
  name: string
  bonus: number
}

export type DomainCardType = 'Spell' | 'Ability' | 'Grimoire'

export interface DomainCard {
  id: string
  name: string
  domain: string
  level: number
  type: DomainCardType
  recallCost: number
  text: string
  source: DataSource
  /** Immagine della carta nell'archivio locale (carte homebrew lette da un PDF); resta in questo browser */
  image?: string
}

/** Carta dominio posseduta da un PG */
export interface PcDomainCard {
  id: string
  card: DomainCard
  inLoadout: boolean
  /** Ritirata dal gioco: resta registrata per impedirne richiamo e nuova acquisizione. */
  permanentVault?: boolean
  /** Usata (limite "una volta per riposo/sessione") */
  exhausted: boolean
  tokens: number
  /** Parametri confermati dal GM; non inferiti automaticamente dal testo. */
  usage?: CardUsageRule
  /** Automatismo verificato scelto dal GM; assente nelle schede precedenti. */
  mechanic?: 'dread-unnatural-flesh' | 'dread-cruel-strike' | 'dread-voice-of-terror' | 'dread-shared-trauma' | 'dread-terrify' | 'dread-chains' | import('./rules/dreadCatalog.ts').DreadAdvancedMechanic
}
export interface CardUsageRule {
  max: number
  used: number
  refresh: PcResource['refresh']
  hopeCost: number
  stressCost: number
  armorCost: number
}
export interface PendingDomainChoice {
  id: string
  level: number
  maxLevel: number
  domains: { name: string; maxLevel: number }[]
}

export type WeaponCategory = 'primary' | 'secondary'

export interface Weapon {
  id: string
  name: string
  category: WeaponCategory
  tier: Tier
  /** Nome del tratto in inglese come nel manuale (Agility, …) o "Spellcast" */
  trait: string
  range: string
  /** Dado arma senza Competenza, es. "d8+3" */
  damage: string
  /** 'phy', 'mag' o 'phy/mag' */
  damageType: string
  burden: 1 | 2
  feature: string
  source: DataSource
  /** Equipaggiamento proprio di un modello di campagna (es. Dark Heart of Andaluria) */
  frame?: string
  /** Adesione esplicita a Vincolato: la base danni esclude il bonus di livello dell'Ikonis. */
  boundDamage?: boolean
}

export interface Armor {
  id: string
  name: string
  tier: Tier
  baseMajor: number
  baseSevere: number
  baseScore: number
  feature: string
  source: DataSource
  /** Equipaggiamento proprio di un modello di campagna (es. Dark Heart of Andaluria) */
  frame?: string
}

export type LootKind = 'item' | 'consumable'

export interface LootEntry {
  id: string
  kind: LootKind
  /** Valore del tiro sulla tabella (somma di d12) */
  roll: number
  name: string
  text: string
  source: DataSource
}

export interface InventoryItem {
  id: string
  kind: LootKind
  name: string
  text: string
  quantity: number
}

/** Oro astratto: 10 manciate = 1 sacco, 10 sacchi = 1 forziere */
export interface Gold {
  handfuls: number
  bags: number
  chests: number
  /** Regola opzionale delle monete d'oro: 10 monete = 1 manciata */
  coins?: number
}

export interface BackgroundAnswer {
  id: string
  classId: ClassId
  question: string
  answer: string
  /** Assente nelle prime schede: domanda di classe. */
  kind?: 'class' | 'background' | 'bond'
  /** Destinatario del Legame; il nome resta come riserva se il PG viene eliminato. */
  targetId?: string
  targetName?: string
  /** Assente nei vecchi dati: domanda rivolta fra giocatori. */
  voice?: 'players' | 'character'
  /** Una domanda predefinita rimossa resta esclusa dopo un nuovo caricamento del manuale. */
  omitted?: boolean
  /** Distingue un testo svuotato dal giocatore da un testo omesso nell'export. */
  edited?: boolean
  /** Domanda letta dal manuale importato; il testo si omette nelle copie condivisibili. */
  source?: 'import'
}

export interface PC {
  id: string
  name: string
  /** Uscita definitiva dal gruppo: la scheda resta nell’archivio del GM. */
  permanentDeparture?: import('./rules/umbraDeparture.ts').UmbraDepartureRecord
  /** Corpo originale reclamato dalla Selva al momento della morte. */
  witheringBody?: import('./rules/witheringBody.ts').WitheringBodyRecord
  /** Limite della dotazione dopo il risveglio concordato del Rianimato; assente = ordinario. */
  reanimatedLoadoutMax?: number
  /** Nube temporanea: la visibilità è confermata dal GM per gli avversari indicati. */
  shadowCloud?: { rollId: string; active: boolean; combatId: string | null; blockedEnemyIds: string[] }
  /** Ritratto locale del GM; mai mostrato automaticamente ai giocatori. */
  portraitKey?: string | null
  pronouns: string
  player: string
  classId: ClassId
  subclass: string
  /** Nuovi PG: bonus core calcolati. Assente/manual: conserva i correttivi dei PG preesistenti. */
  coreRules?: 'automatic' | 'manual'
  /** Effetti con fonte e durata; le condizioni in `conditions` restano annotazioni manuali. */
  effects?: PcEffect[]
  resources?: PcResource[]
  /** Effetti delle carte core con fonte e bersagli; assente nelle schede precedenti. */
  coreCards?: import('./rules/coreCardActions.ts').CoreCardState
  /** Ricevute degli ultimi eventi di equipaggiamento, per evitare costi duplicati. */
  equipmentEventIds?: string[]
  /** Dadi individuali e stato dei privilegi core, senza testo del manuale. */
  classState?: PcClassState
  ancestry: string
  community: string
  level: number
  traits: Record<TraitKey, number>
  spellcastTrait: TraitKey | ''
  /** Bonus permanenti oltre all'Evasione base della classe */
  evasionBonus: number
  hpMax: number
  hpMarked: number
  stressMax: number
  stressMarked: number
  hope: number
  /** Ogni cicatrice cancella uno slot Speranza */
  scars: number
  /** null = senza armatura (soglie = livello / 2 × livello, punteggio 0) */
  armor: Armor | null
  armorMarked: number
  /** Armature conservate fuori dallo zaino, con le proprie caselle segnate. */
  storedArmors?: { armor: Armor; marked: number }[]
  proficiency: number
  primaryWeapon: Weapon | null
  secondaryWeapon: Weapon | null
  /** Massimo due armi nello zaino */
  inventoryWeapons: Weapon[]
  items: InventoryItem[]
  gold: Gold
  /** Oro custodito fuori dal carico; assente nelle schede precedenti, senza redistribuzione automatica. */
  storedGold?: Gold
  domainCards: PcDomainCard[]
  pendingDomainChoices?: PendingDomainChoice[]
  /** Dominio aggiuntivo ottenuto multiclassando (carte fino a metà livello) */
  multiclassDomain: string
  /** Seconda classe e relativa carta base. Assente nelle vecchie schede: non dedurre una sottoclasse. */
  multiclass?: { classId: ClassId; subclass: string; spellcastTrait: TraitKey | ''; originalSpellcastTrait?: TraitKey | '' }
  experiences: Experience[]
  conditions: Condition[]
  /** Agganci narrativi dal background: usati dai generatori di spunti */
  hooks: string
  notes: string
  /** Domande e risposte conservate per classe, anche dopo un cambio di classe. */
  background?: BackgroundAnswer[]
  spotlight: number
  unconscious: boolean
  dead: boolean
  /** Trasformazione e risorse di classe di Hope & Fear (assente nei PG che non le usano) */
  hf?: Partial<PcExpansion>
  /** Equipaggiamento lasciato a terra dalla maledizione del Dracoide, senza recupero implicito alla cura. */
  curseEquipment?: import('./rules/weredragonCurses.ts').DroppedEquipment
  /** Druido: Forma Bestiale in corso (assente o null = forma normale) */
  beastform?: ActiveBeastform | null
  /** Ranger Ferale: il compagno animale (assente finché non lo si crea) */
  companion?: Companion
  /**
   * Origine e comunità con i privilegi scelti (assente nei PG creati prima: valgono i nomi in
   * `ancestry` e `community`, che restano il nome mostrato del retaggio e della comunità)
   */
  heritage?: PcHeritage
  /** Avanzamenti scelti salendo di livello (assente nei PG creati prima) */
  advancements?: Advancement[]
  /** Stadio della sottoclasse scritto a mano (PG senza storico degli avanzamenti); assente = dagli avanzamenti */
  subclassStage?: SubclassStageId
  /** Tratti aumentati e marcati: non si aumentano di nuovo fino ai livelli 5 e 8 */
  markedTraits?: TraitKey[]
  /** Disabilità, ausili e adattamenti concordati (manuale pp. 82–86) */
  accessibility?: PcAccessibility
}

export type PcEvent = 'scene' | 'shortRest' | 'longRest' | 'session' | 'action' | 'attack' | 'hit' | 'rollFear'
export interface PcClassState {
  /** Risultati degli incantesimi Terrore già pagati, da risolvere senza nuovi tiri. */
  dreadSpells?: import('./rules/dreadSpells.ts').DreadSpellState
  /** Lacci guidati e lancio di dinamite già pagato, conservati fino alla risoluzione. */
  frontier?: import('./rules/frontierTools.ts').FrontierState
  /** Cartucce: costi, tiro e danno comuni conservati prima dell’applicazione ai bersagli. */
  shotgun?: import('./rules/shotgunAction.ts').ShotgunState
  channel?: { element: 'fire' | 'earth' | 'water' | 'air'; aura?: boolean; allies?: string[] } | null
  flying?: boolean
  vanished?: boolean
  infused?: boolean
  rangerFocus?: { targetId: string; label: string } | null
  focusDamageId?: string
  slayerDice?: number
  slayerRewardId?: string
  mysterySign?: number
  mysterySignChange?: boolean
  mysteryRewardId?: string
  cloaked?: boolean
  rallyDice?: { id: string; fromId: string; sides: 6 | 8 | 10 }[]
  prayerDice?: { id: string; value: number }[]
  unstoppable?: { value: number; sides: 4 | 6; lastHitId?: string } | null
  companionFollowUp?: boolean
  companionSuccessId?: string
  companionBond?: { id: string; used: boolean; rolls?: number[] } | null
}
export type EffectExpiry = 'manual' | PcEvent
export interface EffectModifiers {
  proficiency: number
  evasion: number
  armorScore: number
  major: number
  severe: number
  attack: number
  damage: number
  traits: Partial<Record<TraitKey, number>>
}
export interface PcEffect {
  id: string
  name: string
  source: string
  /** Identità della carta posseduta che ha generato l'effetto; non la voce di compendio. */
  cardId?: string
  expires: EffectExpiry
  conditions: Condition[]
  modifiers?: Partial<EffectModifiers>
  /** Mosse aggiuntive nel prossimo interludio (la fonte determina la scadenza). */
  restMoves?: number
}
export interface PcResource {
  id: string
  name: string
  source: string
  current: number
  max: number
  refresh: 'manual' | 'scene' | 'rest' | 'longRest' | 'session'
}
export interface PcCosts {
  hope?: number
  stress?: number
  armor?: number
  resources?: Record<string, number>
}
export interface PcAbilityUse {
  name: string
  costs: PcCosts
  effects?: PcEffect[]
  /** I costi sono del PG che agisce; gli effetti possono essere di un alleato. */
  targetId?: string
}

export type AccessNeed = 'sight' | 'hearing' | 'speech' | 'mobility'

export interface PcAccessibility {
  /** Capacità che differiscono: guidano i suggerimenti sulle carte */
  needs: AccessNeed[]
  /** Come percepisce il mondo (es. "udito ed ecolocazione") */
  perceive: string
  /** Ausili e strumenti di accessibilità */
  aids: string
  /** Adattamenti di regole concordati con il GM */
  adaptations: string
  /** Aspetto personalizzato degli effetti (linee e veli) */
  visuals: string
}

export type AdvancementId = 'traits' | 'hp' | 'stress' | 'experiences' | 'domainCard' | 'evasion' | 'subclass' | 'proficiency' | 'multiclass'

/** Stadio della sottoclasse: privilegio base, specializzazione, maestria */
export type SubclassStageId = 'foundation' | 'specialization' | 'mastery'

export interface Advancement {
  /** Sezione di rango in cui è segnata la casella */
  tier: 2 | 3 | 4
  id: AdvancementId
  /** Livello raggiunto quando è stato scelto */
  level: number
  traits?: TraitKey[]
  experiences?: number[]
  note?: string
}

/** Privilegio di origine o comunità come scritto sulla scheda */
export interface HeritageFeature {
  name: string
  text: string
  /** Origine o comunità da cui proviene ("Goblin"), vuoto se personalizzato */
  source: string
}

export type AncestryMode = 'standard' | 'mixed' | 'custom'

export interface PcAncestry {
  mode: AncestryMode
  /** Origini che compongono il retaggio (standard: una; mista: due o più; personalizzata: nessuna) */
  ancestries: string[]
  /** Origine mista: provenienza del primo e del secondo privilegio scelto. */
  firstFrom: string
  secondFrom: string
  /** Indici nelle carte di provenienza: 0 superiore, 1 inferiore. Assente nelle vecchie schede: [0, 1]. */
  featureIndices?: [0 | 1, 0 | 1]
  /** I due privilegi scelti: anche con più origini nel retaggio restano due */
  features: [HeritageFeature, HeritageFeature]
  /** Aspetto e storia del retaggio: solo narrativi */
  notes: string
}

export type CommunityBasis = 'place' | 'ideal' | 'circumstance'

export interface PcCommunity {
  mode: 'standard' | 'custom'
  /** Comunità personalizzata: nasce da un luogo, un ideale o una circostanza */
  basis: CommunityBasis | ''
  /** Privilegio della comunità principale (l'unica che lo conferisce) */
  feature: HeritageFeature
  /** Altre comunità frequentate: solo nella storia, senza privilegi */
  others: string
  notes: string
}

export interface PcHeritage {
  ancestry: PcAncestry
  community: PcCommunity
}

export type TransformationId = 'demigod' | 'ghost' | 'reanimated' | 'shapeshifter' | 'vampire' | 'werewolf'

export type MartialStanceId =
  | 'favored'
  | 'invigorating'
  | 'quick'
  | 'reliable'
  | 'aggressive'
  | 'anchored'
  | 'defensive'
  | 'otherworldly'
  | 'grappling'
  | 'scary'
  | 'stable'
  | 'vigilant'
  | 'crushing'
  | 'exacting'
  | 'honed'
  | 'isolating'

/** Stato delle meccaniche di Hope & Fear di un PG */
export interface PcExpansion {
  transformation: TransformationId | null
  /** Mutaforma: unica posizione attiva, legata all'origine effettiva; assente = da configurare. */
  shapeshifter?: { ancestry: string; feature: 0 | 1 }
  /** Base dei massimi senza bonus core, conservata anche quando la trasformazione è spenta. */
  coreTrackBase?: { hp: number; stress: number }
  /** Vampiro: segnalini Nutrirsi (0–6) */
  feedTokens: number
  /** Lupo mannaro: in Forma di Lupo */
  wolfForm: boolean
  /** Warlock: nome e sfera d'influenza del patrono */
  patron: string
  sphere: string
  favor: number
  /** Patto dell'Eterno: Manto del Patrono attivo */
  mantle: boolean
  /** Lottatore: facce del dado Combo (4–12) */
  comboDie: number
  /** Artista Marziale */
  focus: number
  stances: MartialStanceId[]
  activeStance: MartialStanceId | null
  /** Strega della Luna: fase lunare (risultato del d6) */
  lunarPhase: number | null
  /** Segnalini sulla carta della sottoclasse (tossine, talismano…) */
  subclassTokens: number
    /** Riserve distinte: assenti nei salvataggi che usavano il solo subclassTokens. */
    toxins?: number
    talismanTokens?: number
    /** PG che possiede il talismano; i gettoni e la ricarica restano della Strega. */
    talismanBearerId?: string | null
  /** Maledizione magica (Reign of the Weredragon) */
  curse: CurseId | null
}

export type CurseId = 'weredrake' | 'petrified'

export type AdversaryType =
  | 'Bruiser'
  | 'Horde'
  | 'Leader'
  | 'Minion'
  | 'Ranged'
  | 'Skulk'
  | 'Social'
  | 'Solo'
  | 'Standard'
  | 'Support'

export type EnvironmentType = 'Exploration' | 'Social' | 'Traversal' | 'Event'

export type FeatureKind = 'Passive' | 'Action' | 'Reaction'

export interface Feature {
  name: string
  kind: FeatureKind
  text: string
  /** Paura da spendere, se la caratteristica lo richiede */
  fearCost?: number
  /** Costo volontario di attivazione, confermato dal GM; non una conseguenza del colpo. */
  stressCost?: number
  /** Domande narrative (ambienti) */
  prompts?: string
}

export type DataSource = 'custom' | 'import'

export interface AdversaryTemplate {
  id: string
  name: string
  portraitKey?: string | null
  tier: Tier
  type: AdversaryType
  description: string
  motives: string
  difficulty: number
  /** null = nessuna soglia (es. Seguaci) */
  major: number | null
  severe: number | null
  hp: number
  stress: number
  atk: number
  /** Modificatore d'attacco a dadi (es. "2d4"), sommato ad atk */
  atkDice?: string
  attackName: string
  range: string
  damage: string
  damageType: string
  experiences: Experience[]
  features: Feature[]
  /** Danno ridotto dell'Orda quando ha segnato metà o più dei PF */
  hordeDamage?: string
  /** Creature rappresentate da ogni PF dell'Orda: "Horde (X/HP)" */
  hordePerHp?: number
  /** Valore X di "Minion (X)" */
  minionThreshold?: number
  /** Override espliciti delle caratteristiche di attivazione. */
  activationLimit?: number
  slow?: boolean
  source: DataSource
  /** Creato o modificato dal tavolo (editor, procedura dalle regole); assente negli avversari dei libri e delle avventure */
  homebrew?: boolean
}

export interface EnvironmentTemplate {
  id: string
  name: string
  tier: Tier
  type: EnvironmentType
  description: string
  impulses: string
  difficulty: number | null
  potentialAdversaries: string
  features: Feature[]
  source: DataSource
}

export interface AdversaryInstance {
  id: string
  label: string
  template: AdversaryTemplate
  hpMarked: number
  stressMarked: number
  conditions: Condition[]
  /** Cause temporanee distinte dalle annotazioni manuali, terminate esplicitamente dal GM. */
  effects?: { id: string; name: string; source: string; conditions: Condition[]; distracted?: boolean }[]
  defeated: boolean
  acted: boolean
  /** Attivazioni nel turno GM; assente nei salvataggi precedenti. */
  activations?: number
  activationOpen?: boolean
  /** Preparazione di Lento, distinta dai segnalini generici. */
  slowReady?: boolean
  /** Un solo innesco di Evoluzione per scena, indipendente dal turno GM. */
  evolutionUsed?: boolean
  /** Forlorne nel luogo dello scontro finale; resta sull’istanza anche cambiando forma. */
  weredragonFinale?: boolean
  /** PG trasformato in Dracoide sotto il controllo del GM; la cura rimuove questa istanza. */
  cursedPcId?: string
  tokens: number
  notes: string
  /** Effetti delle classi di Hope & Fear (Segnato a Morte, Malocchio…) */
  marks?: AdversaryMark[]
}

export type AdversaryMarkKind =
  | 'markedForDeath'
  | 'hexed'
  | 'drained'
  | 'chained'
  | 'attackPoison'
  | 'blighted'
  | 'reactionPoison'
  | 'weakened'

export interface AdversaryMark {
  kind: AdversaryMarkKind
  /** Distingue le Catene guidate dalle correzioni manuali, anche dello stesso PG. */
  source?: 'dread-chains'
  /** PG che ha applicato l'effetto */
  pcId?: string
  /** Rango del PG al momento dell'effetto (penalità del Malocchio, dadi di Segnato a Morte) */
  tier?: number
}

export interface Combat {
  id: string
  name: string
  adversaries: AdversaryInstance[]
  environment: EnvironmentTemplate | null
  startedAt: number
  gmActivations?: number
  spotlightOwnerId?: string | null
  /** Variante di preparazione: +2 fisso ai danni di ciascun avversario. */
  damageBoost?: number
  /** Protezione contro la conferma ripetuta della stessa risoluzione guidata. */
  resolvedEventIds?: string[]
  /** Accumuli HF: gettoni condivisi, privati del GM e svuotati a fine scena. */
  pools?: AdversaryPool[]
  /** Ritmo scelto nelle varianti della tavola (assente = riflettori, regola base) */
  pace?: CombatPace
  /** Teatro della mente: zone e posizioni narrative (assente finché il GM non lo apre) */
  stage?: CombatStage
  /** Colossi configurati esplicitamente nello scontro; assente nelle campagne precedenti. */
  colossi?: import('./rules/colossusCombat.ts').ColossusCombat[]
}

export interface AdversaryPool {
  id: string
  name: string
  value: number
  memberIds: string[]
}

export interface CombatStage {
  /** Zone in fila: la distanza cresce con la differenza di posizione */
  zones: { id: string; name: string; feature: string }[]
  /** id di PG o istanza d'avversario → id della zona */
  where: Record<string, string>
  /** Coppie in mischia */
  engaged: [string, string][]
  /** Distanze assegnate dal GM fra coppie di partecipanti; prevalgono sulle zone. */
  ranges?: Record<string, RangeBand>
  /** Istanze di avversari attualmente in volo. */
  airborne?: string[]
}

export type PaceMode = 'spotlight' | 'tokens' | 'popcorn' | 'alternating' | 'fixed'

export interface CombatPace {
  mode: PaceMode
  round: number
  /** Chi ha già agito nel giro (id dei PG e "gm") */
  acted: string[]
  /** Gettoni azione rimasti per PG */
  tokens: Record<string, number>
  tokensPerPc: number
  /** Ordine fisso: id dei PG e "gm" */
  order: string[]
  current: number
  /** Iniziativa alternata: di chi è la prossima azione */
  nextSide: 'pc' | 'gm'
}

export type BattleAdjustment = 'easier' | 'harder' | 'damageBoost'

export interface EncounterEntry {
  templateId: string
  count: number
}

export interface EncounterPlan {
  id: string
  name: string
  pcCount: number
  partyTier: Tier
  adjustments: BattleAdjustment[]
  entries: EncounterEntry[]
  environmentId: string | null
  notes: string
}

export type CountdownMode = 'standard' | 'loop' | 'increasing' | 'decreasing'
export type CountdownKind = 'normal' | 'progress' | 'consequence'

export interface Countdown {
  /** Conto specifico di licantropia, collegato esplicitamente dal GM al suo personaggio. */
  lycanthropyOwnerId?: string
  id: string
  name: string
  start: number
  current: number
  mode: CountdownMode
  kind: CountdownKind
  /** Avanza al riposo lungo; un interludio usa il proprio innesco dichiarato. */
  longTerm: boolean
  /** Pausa esplicita del GM: non avanza per tiri, riposi o pulsanti. */
  paused?: boolean
  /** Il conto di progresso possiede il collegamento, senza una seconda lista globale. */
  chase?: { name: string; consequenceId: string; resolution?: 'progress' | 'consequence' | 'both' }
  /** Riferimento inverso dal conto di conseguenza, per rilevare rimozioni parziali. */
  chaseOwnerId?: string
  /** Evento quando scatta */
  trigger: string
  /** beats[n] = cosa succede quando il valore arriva a n */
  beats: Record<number, string>
  triggeredTimes: number
}

// --- Campaign frame e campagna ----------------------------------------------

export type FrameSectionKey =
  | 'pitch'
  | 'overview'
  | 'communities'
  | 'ancestries'
  | 'classes'
  | 'playerPrinciples'
  | 'gmPrinciples'
  | 'distinctions'
  | 'incitingIncident'
  | 'mechanics'

export interface CampaignFrame {
  id: string
  name: string
  tagline: string
  designers: string
  /** Da 1 a 4 (pallini nel manuale): quanto è impegnativo da condurre */
  complexity: number
  toneFeel: string[]
  themes: string[]
  touchstones: string[]
  /** Testo delle sezioni; le righe "## Titolo" sono sottotitoli */
  sections: Partial<Record<FrameSectionKey, string>>
  sessionZeroQuestions: string[]
  /** Chiave dell'immagine della mappa nell'archivio locale (IndexedDB) */
  mapKey?: string
  source: DataSource
}

export interface MapPin {
  id: string
  /** Posizione in percentuale dell'immagine */
  x: number
  y: number
  label: string
  note: string
  /** Visibile sullo schermo giocatori; assente (segnaposto creati prima) = visibile */
  revealed?: boolean
}

export interface SessionZero {
  concept: string
  aim: string
  tones: string[]
  subject: string
  lines: string[]
  veils: string[]
  tools: string[]
  /** Risposte alle domande della sessione zero (chiave = testo della domanda) */
  answers: Record<string, string>
  notes: string
}

export interface CampaignTracker {
  id: string
  name: string
  /** Tracciato di campagna (valore unico) o segnalini per ogni PG */
  perPc: boolean
  value: number
  pcValues: Record<string, number>
  min: number
  max: number | null
  /** Cosa succede all'inizio di una nuova sessione (solo segnalini PG) */
  sessionReset: 'none' | 'clear' | 'clearToFear'
  note: string
  /** Regola automatica dei modelli di Hope & Fear (Tracciato della Rovina, Resistenza in viaggio) */
  rule?: TrackerRule
}

export type TrackerRule = 'doom-1' | 'doom-2' | 'doom-3' | 'doom-4' | 'endurance'

export interface Faction {
  id: string
  name: string
  note: string
}

export interface RandomTableEntry {
  from: number
  to: number
  text: string
  /** Effetti automatici opzionali */
  fear?: number
  hopeEach?: number
}

export interface RandomTable {
  id: string
  name: string
  die: number
  entries: RandomTableEntry[]
  /** Proponi il tiro alla fine dei riposi */
  afterRest: boolean
  note: string
}

export interface TranscriptReference {
  source: 'tessitura'
  sourceSessionId: string
  sourceSessionName: string
  importedAt: number
  blobKey: string
  speakerMap: Record<string, string>
}

export interface SessionSnapshotPc {
  id: string
  name: string
  level: number
  hpMarked: number
  hpMax: number
  stressMarked: number
  stressMax: number
  hope: number
  conditions: Condition[]
  dead: boolean
  unconscious: boolean
  gold: Gold
}

export interface SessionSnapshotCountdown {
  id: string
  name: string
  current: number
  start: number
}

export interface SessionSnapshotTracker {
  id: string
  name: string
  value: number
  pcValues: Record<string, number>
}

export interface SessionSnapshot {
  takenAt: number
  fear: number
  pcs: SessionSnapshotPc[]
  countdowns: SessionSnapshotCountdown[]
  trackers: SessionSnapshotTracker[]
  /** Statistiche della sessione (assenti negli snapshot precedenti) */
  stats?: SessionStats
  /** Metadati privati congelati: nessun testo del documento o ripristino implicito. */
  adventures?: (Pick<CampaignAdventure, 'adventureId' | 'title' | 'status' | 'currentSceneId' | 'playedSceneIds'> & {
    currentSceneTitle?: string
    playedSceneTitles?: Record<string, string>
  })[]
  /** Titoli delle scene segnate come giocate nel diario della sessione. */
  playedScenes?: string[]
  /** Metadati salvati dalle prime versioni dello Storico. */
  adventure?: {
    adventureId: string
    title: string
    playedScenes: { id: string; title?: string }[]
    currentScene?: { id: string; title?: string }
  }
}

export interface HistoryAttachment {
  id: string
  name: string
  blobKey: string
  mime: string
  size: number
}

export interface CampaignHistoryEntry {
  id: string
  session: number
  title: string
  playerRecap: string
  gmNotes: string
  createdAt: number
  updatedAt: number
  transcript?: TranscriptReference
  snapshot?: SessionSnapshot
  tags?: string[]
  /** File privati locali, inclusi nel backup completo. */
  attachments?: HistoryAttachment[]
  /** Stelle e desideri raccolti a fine sessione: privati del GM. */
  feedback?: import('./rules/starsWishes.ts').SessionFeedback
}

export interface Campaign {
  /** Data civile del prossimo incontro del gruppo, per il GM. */
  nextSessionDate?: string
  /** Calendario e attività nel tempo del mondo, privati della singola campagna. */
  calendar?: import('./rules/campaignCalendar.ts').CampaignCalendar
  /** Preparazione privata della Caccia e fatti già rivelati, senza testi dei manuali. */
  andaluriaHunt?: import('./rules/andaluriaHunt.ts').AndaluriaHunt
  /** Echi dell’Anima dichiarati dal GM; assenza significa storico non ancora registrato. */
  journeyEchoes?: import('./rules/journeyEchoes.ts').JourneyEchoState
  /** Riserva condivisa dell’alleato e collegamenti espliciti delle Chiavi, privati della campagna. */
  weredragon?: import('./rules/weredragon.ts').WeredragonState
  /** Lettura privata dell’Astromante: dadi conservati e assegnazioni esplicite del GM. */
  revelations?: import('./rules/revelations.ts').RevelationsState
  /** Caselle e sessioni della Traccia del Destino: nessuna migrazione implicita dei vecchi contatori. */
  destiny?: import('./rules/destiny.ts').DestinyState
  /** Disposizione privata per campagna: riferimenti, non copie dei testi. */
  gmDesk?: import('./rules/gmDesk.ts').GmDesk
  /** Preparazioni private riutilizzabili, con riferimenti alle risorse locali. */
  sceneKits?: import('./rules/sceneKits.ts').SceneKit[]
  /** Modulo facoltativo: nessun cambio delle regole di riposo finché non è attivato. */
  feast?: import('./rules/feast.ts').FeastState
  /** Modulo facoltativo de «La Scheda Madre»: quantum, rottami e potenziamenti dell'Ikonis */
  motherboard?: import('./rules/motherboard.ts').MotherboardState
  /** «Il Colosso delle Terre Aride»: fase di caccia o intermezzo e colossi sconfitti (i tracciati sono negli Strumenti) */
  colossus?: import('./rules/colossus.ts').ColossusState
  /** Rituali di Dominio (homebrew 2.0 del tavolo): assenza equivale a modulo disattivato. */
  domainRituals?: import('./rules/rituals.ts').RitualsState
  /** Dati del vecchio modulo Rituali homebrew 1.1, non più usato: conservati finché il GM non li elimina. */
  rituals?: unknown
  /** Creazione del nemico alla sessione zero: domande del GM e partita in corso (assente = mai usata) */
  villainBuilder?: import('./rules/villain.ts').VillainBuilderState
  name: string
  frame: CampaignFrame | null
  sessionZero: SessionZero
  mapKey: string | null
  pins: MapPin[]
  trackers: CampaignTracker[]
  factions: Faction[]
  /** Relazioni tra fazioni da −3 (nemesi) a +3 (alleati stretti); chiave "idA|idB" ordinata */
  relations: Record<string, number>
  tables: RandomTable[]
  notes: string
  history: CampaignHistoryEntry[]
  /** Avventure della campagna (assente nei dati precedenti: vale come lista vuota) */
  adventures?: CampaignAdventure[]
  /** PNG importanti con caratteristiche (assente nei dati precedenti: lista vuota) */
  npcs?: CampaignNpc[]
  /** Atmosfere salvate e collegamenti (assente nei dati precedenti) */
  atmosphere?: CampaignAtmosphere
  /** Luoghi della campagna (assente nei dati precedenti: lista vuota) */
  locations?: CampaignLocation[]
}

/**
 * Luogo della campagna (regione, foresta, città): il testo Markdown è la fonte, sezioni,
 * tabelle, PNG e avversari si ricavano da lì (`rules/locations.ts`).
 */
export interface CampaignLocation {
  id: string
  name: string
  markdown: string
  /** File .md da cui è stato importato */
  fileName?: string
  /** Note del GM, separate dal testo del luogo */
  notes: string
  createdAt: number
}

/** Caratteristica di un PNG importante: innesco ed effetto, con una scelta facoltativa */
export interface NpcFeature {
  id: string
  name: string
  /** Scelta fatta a inizio scontro (es. «un PG protetto»); vuota se non serve */
  choice: string
  trigger: string
  effect: string
  /** Dado d'uso: cala a ogni attivazione (d8 → d6 → d4 → esaurito); null = senza limite */
  dieMax: number | null
  /** Dado attuale; 0 = esaurito fino al riposo lungo del PNG */
  die: number | null
}

/** Risposta data alla sessione zero durante la creazione del nemico */
export interface VillainAnswer {
  question: string
  /** Giocatore che ha risposto (anche quando la domanda gli è stata passata) */
  player: string
  answer: string
  /** Domanda scritta dal GM */
  homebrew: boolean
}

export interface CampaignNpc {
  id: string
  name: string
  /** «nemico»: il cattivo costruito dal gruppo alla sessione zero; assente = PNG ordinario */
  role?: 'villain'
  /** Nato da domande scritte dal GM */
  homebrew?: boolean
  /** Risposte della sessione zero, nell'ordine in cui sono state date */
  villainAnswers?: VillainAnswer[]
  /** Blocco statistiche del compendio creato per questo PNG */
  adversaryId?: string
  portraitKey?: string | null
  description: string
  motivation: string
  /** Difficoltà dei tiri dei PG contro di lui (null = non serve) */
  difficulty: number | null
  /** Combatte al fianco del gruppo: chi sfrutta il suo aiuto ha vantaggio */
  ally: boolean
  /** Caratteristiche condivise con il tavolo (schermo giocatori) */
  shared: boolean
  features: NpcFeature[]
  notes: string
}

export interface CampaignIndexEntry {
  id: string
  name: string
  updatedAt: number
  session: number
  pcCount: number
}

export type LogKind ='roll' | 'fear' | 'hope' | 'damage' | 'rest' | 'note' | 'countdown' | 'combat'

export interface LogEntry {
  id: string
  ts: number
  kind: LogKind
  text: string
  /** Dati per le statistiche della sessione (assenti nelle voci precedenti: si ricavano dal testo) */
  data?: LogData
}

export interface LogData {
  /** Tiro di Dualità (di un PG, o senza PG) */
  roll?: { pcId?: string; who: string; outcome: 'hope' | 'fear' | 'crit'; reaction: boolean }
  /** Variazione della Paura del GM */
  fear?: number
  /** Avversari sconfitti, a fine scontro */
  defeated?: number
}

/** Statistiche di una sessione, dal diario */
export interface SessionStats {
  /** Tiri di Dualità (azione e reazione) */
  rolls: number
  hope: number
  fear: number
  crit: number
  reactions: number
  fearGained: number
  fearSpent: number
  combats: number
  defeated: number
  rests: number
  /** Tiri d'azione per PG (i riflettori): anche chi non ha tirato */
  perPc: { id?: string; name: string; actions: number }[]
}

// --- Schermo per i giocatori ----------------------------------------------

export interface PlayerScreenSettings {
  showFear: boolean
  /** Avversari dello scontro: nascosti, solo nomi o nomi con stato (illeso, ferito…) */
  adversaries: 'none' | 'names' | 'status'
  /** Conti alla rovescia visibili ai giocatori */
  countdownIds: string[]
  sceneTitle: string
  /** Testo da leggere ai giocatori */
  sceneText: string
  image: 'none' | 'map' | 'handout' | 'portrait'
  /** Immagine mostrata ai giocatori (archivio locale) */
  handoutKey: string | null
  /** Ritratto scelto esplicitamente dal GM per il secondo schermo. */
  portraitKey?: string | null
  portraitName?: string
  showPins: boolean
  showLastRoll: boolean
  /** Schermo nero: pausa mentre il GM prepara */
  blackout: boolean
  showCampaignRecap: boolean
  campaignRecapEntryId: string | null
  /** Se presente prevale sul riferimento singolo delle versioni precedenti. */
  campaignRecapEntryIds?: string[]
  /** Zone del teatro della mente (assente = visibili quando esistono) */
  showStage?: boolean
  /** Richiesta di tiro mostrata a tutta pagina finché il tiro non arriva */
  rollRequest?: RollRequest | null
  /** Mossa di morte mostrata ai giocatori (scelta, poi esito) */
  deathMove?: DeathMoveScene | null
  /** Le mosse di morte compaiono sullo schermo giocatori (assente = no) */
  showDeathMoves?: boolean
  /** Indicazione esplicita del GM: sole coordinate pubbliche, scade senza scritture. */
  mapPointer?: MapPointer | null
}

export interface MapPointer {
  id: string
  mapKey: string
  x: number
  y: number
  expiresAt: number
}

/** Il GM chiede un tiro: un PG o tutto il gruppo, con tratto, vantaggio e Difficoltà */
export interface RollRequest {
  id: string
  /** null = tutto il gruppo */
  pcId: string | null
  pcName: string | null
  trait: TraitKey | null
  reason: string
  advantage: 'none' | 'advantage' | 'disadvantage'
  difficulty: number | null
  showDifficulty: boolean
  reaction: boolean
  /** Chi ha già tirato (richieste al gruppo) */
  rolled: string[]
  ts: number
}

/** Mossa di morte sullo schermo giocatori: prima la scelta, poi l'esito */
export interface DeathMoveScene {
  pcName: string
  stage: 'choosing' | 'result'
  /** Nome della mossa scelta */
  choice?: string
  /** Esito in una riga, senza numeri del GM */
  outcome?: string
  ts: number
}

/** Ultimo tiro di Dualità di un PG, per lo schermo dei giocatori */
export interface LastRoll {
  /** Dichiarazione del tiro individuale; assente nei risultati e salvataggi precedenti. */
  declaration?: { id: string; pcId: string; trait: TraitKey | 'none'; spell: boolean; attack: boolean; difficulty: number | null; resourcesApplied: boolean; hopeSides?: 12 | 20; fearSides?: 12 | 20; kindConverted?: boolean; feature?: 'shadow-cloud' }
  who: string
  total: number
  hope: number
  fear: number
  kind: 'hope' | 'fear' | 'crit'
  /** Esito rispetto alla Difficoltà, se nota */
  label: string
  reaction: boolean
  ts: number
}

/* ── Avventure importate ─────────────────────────────────────────────────────
 * Il documento completo vive in IndexedDB (può contenere testo protetto da
 * diritti); nella campagna resta solo il riferimento con l'avanzamento.
 */

export type AdventureOriginKind = 'docx' | 'pdf' | 'markdown' | 'manual'

export interface AdventureScene {
  id: string
  title: string
  /** Paragrafi da leggere ai giocatori */
  readAloud: string[]
  /** Note del GM (Markdown semplice) */
  gmText: string
  /** Difficoltà citate nel testo ("Instinct 14") */
  difficulties: { label: string; value: number }[]
  adversaryIds: string[]
  environmentId: string | null
  countdowns: { name: string; start: number; kind: 'standard' | 'progress' | 'consequence' }[]
  /** Scontro preparato per la scena: quante creature per scheda (assente se la scena non ne ha) */
  encounter?: AdventureEncounter
}

export interface AdventureEncounter {
  entries: { adversaryId: string; count: number }[]
  environmentId: string | null
}

/** Carta della dotazione di un personaggio pregenerato, come scritta nel documento */
export interface AdventurePregenCard {
  kind: 'ancestry' | 'community' | 'subclass' | 'domain' | 'other'
  name: string
  /** Nome alternativo tra parentesi, di solito l'originale inglese ("Unleash Chaos") */
  altName: string
  level: number | null
  recallCost: number | null
  cardType: DomainCardType | null
  text: string
}

/** Personaggio pregenerato dell'avventura, letto dalla sua scheda */
export interface AdventurePregen {
  id: string
  name: string
  /** Riga di presentazione ("Elfa erudita, Stregona — Potere Primordiale") */
  summary: string
  intro: string
  classId: ClassId | null
  subclass: string
  ancestry: string
  community: string
  pronouns: string
  level: number
  proficiency: number
  traits: Partial<Record<TraitKey, number>>
  evasion: number | null
  armorScore: number | null
  thresholds: { major: number; severe: number } | null
  hp: number | null
  stress: number | null
  hope: number | null
  spellcastTrait: TraitKey | ''
  experiences: Experience[]
  weapons: { slot: 'primary' | 'secondary'; name: string; trait: string; range: string; damage: string; damageType: string; feature: string }[]
  armor: { name: string; baseScore: number | null; baseMajor: number | null; baseSevere: number | null; feature: string } | null
  inventory: string[]
  gold: string
  domains: string[]
  /** Privilegi di classe e capacità di Speranza */
  features: { name: string; tag: string; text: string }[]
  cards: AdventurePregenCard[]
  question: string
  connections: string
}

export interface AdventurePart {
  id: string
  title: string
  summary: string
  scenes: AdventureScene[]
}

export interface AdventureEntry {
  id: string
  name: string
  tag: string
  text: string
}

export interface AdventureRule {
  id: string
  title: string
  text: string
  suggestion:
    | { kind: 'tracker'; perPc: boolean; min: number; max: number | null }
    | { kind: 'factionStates'; states: string[] }
    | null
}

export interface Adventure {
  id: string
  schemaVersion: 1
  title: string
  subtitle: string
  lang: 'en' | 'it'
  origin: { kind: AdventureOriginKind; fileName: string; importedAt: number }
  /** Può uscire dal browser (backup completo); falso per i PDF ufficiali */
  shareable: boolean
  meta: { partySize: string; level: string; tier: Tier | null; sessions: number | null; tone: string }
  premise: string
  gmTruth: string
  safety: { contentNotes: string; questions: string[] }
  rules: AdventureRule[]
  parts: AdventurePart[]
  cast: AdventureEntry[]
  locations: AdventureEntry[]
  epilogues: AdventureEntry[]
  rewards: AdventureEntry[]
  /** Tutto ciò che l'importazione non ha classificato: nulla va perso */
  appendix: AdventureEntry[]
  adversaryIds: string[]
  environmentIds: string[]
  /** Personaggi pregenerati (assente nei documenti importati prima) */
  pregens?: AdventurePregen[]
  /** Fazioni descritte dall'avventura o dal luogo */
  factions?: AdventureEntry[]
  /**
   * Schede di avversari e ambienti com'erano all'importazione: servono per aggiungerla a
   * un'altra campagna quando il bestiario non le ha più (assente nei documenti importati prima)
   */
  bestiary?: { adversaries: AdversaryTemplate[]; environments: EnvironmentTemplate[] }
}

/** Avventura nell'archivio del browser, anche quando nessuna campagna la usa */
export interface AdventureLibraryEntry {
  id: string
  title: string
  /** Copia del flag del documento: decide se entra nel backup completo */
  shareable: boolean
  importedAt: number
  origin: AdventureOriginKind
  fileName: string
}

/** Avventura collegata alla campagna, con l'avanzamento al tavolo */
export interface CampaignAdventure {
  adventureId: string
  title: string
  status: 'planned' | 'active' | 'done'
  currentSceneId: string | null
  playedSceneIds: string[]
  /** Appunti del GM per scena, scritti nell'app */
  sceneNotes: Record<string, string>
  /** Avversari e ambienti aggiunti al bestiario dall'importazione */
  adversaryIds: string[]
  environmentIds: string[]
  /** Copia del flag del documento: decide se entra nel backup completo */
  shareable: boolean
  /** Scontri preparati creati dall'importazione (EncounterPlan.id) */
  encounterIds?: string[]
  /** PG che giocano questa avventura (assente = tutti i PG della campagna) */
  pcIds?: string[]
}

// --- Atmosfera: musiche, ambienti ed effetti caricati dal GM ------------------

/** Musica (un brano alla volta, con dissolvenza), ambiente (in loop, sovrapposto), effetto (una volta) */
export type AudioKind = 'music' | 'ambient' | 'effect'

/** Traccia della biblioteca audio: il file resta in IndexedDB (`audio:<id>`), condiviso tra le campagne */
export interface AudioTrack {
  id: string
  name: string
  kind: AudioKind
  tags: string[]
  /** Volume della traccia, 0–1 */
  volume: number
  /** Ripete da capo; per la musica vale solo se è l'unico brano dell'atmosfera */
  loop: boolean
  /** Durata in secondi (se il browser l'ha letta) */
  duration?: number
  size: number
  mime: string
  blobKey: string
  /** Nella griglia degli effetti del mixer */
  pad?: boolean
  addedAt: number
}

/** Ambiente di un'atmosfera, con il suo volume */
export interface AtmosphereLayer {
  trackId: string
  volume: number
}

/** Atmosfera salvata: musica (brani scelti o un'etichetta) e fino a tre ambienti */
export interface Atmosphere {
  id: string
  name: string
  /** Brani in scaletta, in ordine casuale; vuoto = si usano i brani con `musicTag` */
  musicIds: string[]
  musicTag?: string
  musicVolume: number
  ambients: AtmosphereLayer[]
  /** Collegamenti esterni (playlist, Tabletop Audio): si aprono in una nuova scheda */
  links: string[]
  notes?: string
}

/** Cambi automatici d'atmosfera: tutti spenti finché il GM non li accende */
export interface AtmosphereAuto {
  /** Avvia l'atmosfera collegata alla scena quando il GM passa alla scena */
  scene: boolean
  /** All'inizio dello scontro (atmosfera dello scontro preparato o `combatId`); alla fine si torna alla precedente */
  combat: boolean
  combatId: string | null
  /** Paura pari o sopra la soglia: si aggiunge lo strato di tensione */
  fear: boolean
  fearThreshold: number
  tensionTrackId: string | null
  /** Durante il riposo */
  rest: boolean
  restId: string | null
  /** Schermo nero sullo schermo giocatori: silenzio */
  blackout: boolean
  /** Quando un PG affronta la mossa di morte, suona un effetto della biblioteca */
  deathMove: boolean
  deathMoveTrackId: string | null
}

export interface CampaignAtmosphere {
  moods: Atmosphere[]
  /** Scena (`<avventura>:<scena>`), scontro preparato o segnaposto della mappa → atmosfera */
  links: Record<string, string>
  auto: AtmosphereAuto
}

// --- Druido e Ranger: Forma Bestiale e compagno animale -----------------------

/** Attacco di una Forma Bestiale: portata (chiave inglese), tratto e dadi (senza la Competenza) */
export interface BeastformAttack {
  range: string
  trait: TraitKey
  damage: string
  damageType: 'phy' | 'mag'
}

/**
 * Forma Bestiale del compendio (importata dal manuale o personalizzata). `evolved`: Bestia
 * Leggendaria o Mitica, che potenzia una forma di rango inferiore; `hybrid`: unisce più forme.
 */
export interface Beastform {
  id: string
  source: 'import' | 'custom'
  name: string
  tier: Tier
  /** Esempi di animali, come nel manuale */
  examples: string
  trait: TraitKey | null
  traitBonus: number
  evasion: number
  attack: BeastformAttack | null
  advantages: string[]
  features: { name: string; text: string }[]
  kind: 'standard' | 'evolved' | 'hybrid'
}

/** Forma in corso sul PG: copia dei valori al momento della trasformazione */
export interface ActiveBeastform {
  name: string
  formIds: string[]
  tier: Tier
  kind: Beastform['kind']
  traitBonuses: Partial<Record<TraitKey, number>>
  evasion: number
  attack: BeastformAttack | null
  /** Bonus fisso ai danni (Bestia Leggendaria e Mitica) */
  damageBonus: number
  /** Bonus (o penalità) alle soglie di danno scritto nei privilegi */
  thresholds: number
  advantages: string[]
  features: { name: string; text: string }[]
  /** Un danno Maggiore o superiore fa terminare la forma */
  fragile: boolean
  /** Evoluzione (privilegio della Speranza): tratto aumentato di +1 */
  evolution?: TraitKey
  since: number
}

export type CompanionUpgradeId = 'intelligent' | 'light' | 'comfort' | 'armored' | 'vicious' | 'resilient' | 'bonded' | 'aware'

/** Compagno animale del Ranger Ferale */
export interface Companion {
  name: string
  species: string
  experiences: { name: string; bonus: number }[]
  /** Come attacca (zanne, artigli, becco…) */
  attack: string
  damageType: 'phy' | 'mag'
  stressMarked: number
  /** Opzioni di livello prese (alcune più volte) */
  upgrades: CompanionUpgradeId[]
  /** Feroce: quante volte ha aumentato il dado (il resto va alla portata) */
  viciousDie: number
  /** Fuori scena dopo l'ultimo Stress: torna al prossimo riposo */
  away: boolean
}

export interface ClassFeatureText {
  id?: string
  name: string
  text: string
  /** Solo dati dichiarati dal creatore: nessuna interpretazione automatica del testo. */
  costs?: PcCosts
  uses?: number
  refresh?: PcResource['refresh']
}

/** Sottoclasse di una classe della casa */
export interface CustomSubclass {
  name: string
  /** Tratto da incantatore della sottoclasse, se ne ha uno */
  spellcast: TraitKey | ''
  /** Privilegi delle tre tappe, in testo libero */
  text: string
  stages?: Partial<Record<SubclassStageId, ClassFeatureText[]>>
}

/**
 * Classe della casa o di playtest, scritta dal GM: stessi valori di partenza delle classi del manuale,
 * condivisa tra le campagne come il resto del Compendio.
 */
export interface CustomClass {
  id: CustomClassId
  name: string
  /** Etichetta libera: «Playtest», «Della casa»… */
  origin: string
  domains: [string, string]
  evasion: number
  hp: number
  hopeFeature: ClassFeatureText
  features: ClassFeatureText[]
  subclasses: CustomSubclass[]
  /** Domande proposte nella storia dei PG; assente nelle classi precedenti. */
  backgroundQuestions?: string[]
  /** Oggetti iniziali, domande di background o note per il tavolo */
  notes: string
}
