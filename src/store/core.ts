/**
 * Tipi, stato iniziale e utilità dello store, senza Zustand: le sezioni in `slices/` e
 * `useStore.ts` li importano da qui (niente import circolari a runtime).
 */
import type { StoreApi } from 'zustand'
import { emptyCampaign } from '../rules/campaign.ts'
import { t } from '../i18n/i18n.ts'
import { BASE_STRESS, CLASSES, MAX_HOPE, START_HOPE } from '../rules/constants.ts'
import { pcStats } from '../rules/equipment.ts'
import type { PcAbilityUse } from '../types.ts'
import type { ClassAction, ClassActionResult } from '../rules/classActions.ts'
import type { DomainCardMove } from '../rules/domainCardMoves.ts'
import { companionHopeBonus } from '../rules/companion.ts'
import type { AdventureLibraryEntry, AdversaryInstance, Beastform, CustomClass, LogData, Atmosphere, AtmosphereAuto, AudioTrack, AdversaryMark, AdversaryTemplate, Armor, Campaign, CampaignAdventure, CampaignFrame, CampaignHistoryEntry, CampaignIndexEntry, CampaignTracker, Combat, CombatPace, CombatStage, Condition, Countdown, DomainCard, EncounterPlan, EnvironmentTemplate, LastRoll, LogEntry, LogKind, LootEntry, PaceMode, PC, PcExpansion, PlayerScreenSettings, SessionSnapshot, TranscriptReference, Weapon } from '../types.ts'

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export type PcTrack = 'hp' | 'stress' | 'armor' | 'hope'

export interface Settings {
  massiveDamage: boolean
  /** Promemoria facoltativo prima di iniziare una sessione non ancora archiviata. */
  archiveBeforeNewSession?: boolean
  /** Stelle e desideri prima di una nuova sessione; assente vale come attivo. */
  starsWishesBeforeNewSession?: boolean
  /** Nasconde classi, discendenze, comunità e trasformazioni di Hope & Fear nelle scelte */
  hideHopeFear?: boolean
  /** Campagna meno letale (Castle High): le mosse di morte mettono fuori gioco invece di uccidere */
  nonLethal?: boolean
  /** Ritmo degli scontri nuovi (assente = riflettori) */
  pace?: PaceMode
  /** Gettoni azione per PG quando il ritmo è "tokens" */
  actionTokens?: number
  /** Distanze precise: mostra le caselle accanto alle portate */
  gridRanges?: boolean
  /** Monete d'oro sotto la manciata */
  goldCoins?: boolean
  /** Progetti d'interludio che avanzano anche con un fallimento (4/3/2/1) */
  guaranteedProjects?: boolean
  /** Della casa: un PG senza Speranza può dare 1 Paura al GM per guadagnarne 1 */
  hopeForFear?: boolean
  /** Riquadro «Primi passi» chiuso in questa campagna */
  firstStepsDismissed?: boolean
}

/** Dati di compendio (importati dal manuale o personalizzati) */
export interface Library {
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
  domainCards: DomainCard[]
  weapons: Weapon[]
  armors: Armor[]
  loot: LootEntry[]
  campaignFrames: CampaignFrame[]
  /** Forme Bestiali del Druido (dal manuale importato o personalizzate) */
  beastforms: Beastform[]
  /** Classi della casa o di playtest, scritte dal GM */
  customClasses: CustomClass[]
}

export interface BackupData extends Library {
  /** Provenienza del compendio condivisa fra le campagne, senza testi dei libri. */
  sourceEditions?: Record<string, import('../import/bookPreview.ts').SourceEdition>
  homebrew?: import('../rules/homebrew.ts').HomebrewLibrary
  version: number
  pcs: PC[]
  fear: number
  session: number
  encounters: EncounterPlan[]
  campaign: Campaign
  combat: Combat | null
  countdowns: Countdown[]
  log: LogEntry[]
  notes: string
  settings: Settings
  activeCampaignId?: string
  campaignIndex?: CampaignIndexEntry[]
  /** Avventure dell'archivio del browser (assente nei backup precedenti) */
  adventureLibrary?: AdventureLibraryEntry[]
  /** Biblioteca audio senza i file (assente nei backup precedenti) */
  audioTracks?: AudioTrack[]
}

export interface State extends Omit<BackupData, 'version'> {
  activeCampaignId: string
  campaignIndex: CampaignIndexEntry[]
  adventureLibrary: AdventureLibraryEntry[]
  /** Biblioteca audio, condivisa tra le campagne; i file restano in IndexedDB */
  audioTracks: AudioTrack[]
  /** Cosa vede la finestra per i giocatori (non va nel backup) */
  playerScreen: PlayerScreenSettings
  lastRoll: LastRoll | null
  /** Ultimo backup esportato, semplice o completo (per il promemoria; non va nel backup) */
  lastBackupAt: number | null
  /** Promemoria del backup rimandato fino a questo istante */
  backupReminderSnoozedUntil: number | null
  markBackupDone: () => void
  snoozeBackupReminder: (days: number) => void
  setPlayerScreen: (patch: Partial<PlayerScreenSettings>) => void
  setLastRoll: (roll: Omit<LastRoll, 'ts'> | null) => void

  addLog: (kind: LogKind, text: string, data?: LogData) => void
  clearLog: () => void

  addPc: () => string
  /** Aggiunge schede complete (import): id e contenuto restano quelli ricevuti */
  importPcs: (pcs: PC[]) => void
  updatePc: (id: string, patch: Partial<PC>) => string | null
  /** Valida tutti i costi prima di applicare la capacità. */
  usePcAbility: (id: string, use: PcAbilityUse) => string | null
  actPcClass: (id: string, action: ClassAction) => ClassActionResult
  actPcCard: (id: string, move: DomainCardMove) => string | null
  endScene: () => void
  removePc: (id: string) => void
  /** Segna (delta > 0) o libera (delta < 0) una traccia del PG applicando le regole di overflow */
  markPc: (id: string, track: PcTrack, delta: number, reason?: string) => void
  togglePcCondition: (id: string, c: Condition) => void
  /** Aggiorna trasformazione e risorse di classe di Hope & Fear */
  updatePcHf: (id: string, patch: Partial<PcExpansion>) => void

  changeFear: (delta: number, reason?: string) => void
  setFear: (value: number) => void

  upsertAdversary: (a: AdversaryTemplate) => void
  removeAdversary: (id: string) => void
  upsertEnvironment: (e: EnvironmentTemplate) => void
  removeEnvironment: (id: string) => void
  /**
   * Sostituisce i dati importati da quel libro (manuale base se non indicato), solo nelle
   * collezioni fornite: restano i personalizzati e quelli degli altri libri
   */
  replaceImported: (data: Partial<Library>, book?: string) => void
  upsertDomainCard: (c: DomainCard) => void
  removeDomainCard: (id: string) => void
  upsertFrame: (f: CampaignFrame) => void
  removeFrame: (id: string) => void
  upsertClass: (c: CustomClass) => void
  removeClass: (id: string) => void

  setCampaign: (patch: Partial<Campaign>) => void
  /** Adotta un frame per la campagna; con applyPreset crea anche tracciati, fazioni, tabelle e countdown suggeriti */
  adoptFrame: (frame: CampaignFrame | null, applyPreset: boolean) => void
  addCampaignHistoryEntry: (input: {
    session: number
    title: string
    playerRecap: string
    gmNotes: string
    transcript?: TranscriptReference
    snapshot?: SessionSnapshot
    tags?: string[]
    attachments?: CampaignHistoryEntry['attachments']
  }) => string
  updateCampaignHistoryEntry: (
    id: string,
    patch: Partial<Pick<CampaignHistoryEntry, 'session' | 'title' | 'playerRecap' | 'gmNotes' | 'transcript' | 'tags' | 'attachments'>>,
  ) => void
  clearCampaignHistorySnapshot: (id: string) => void
  removeCampaignHistoryEntry: (id: string) => void

  /** Collega un'avventura importata e aggiunge avversari, ambienti e tracciati scelti dal GM */
  addCampaignAdventure: (input: {
    link: CampaignAdventure
    adversaries: AdversaryTemplate[]
    environments: EnvironmentTemplate[]
    trackers: Omit<CampaignTracker, 'id'>[]
  }) => void
  /** Con status 'active' le altre avventure attive tornano 'planned' */
  updateCampaignAdventure: (adventureId: string, patch: Partial<Omit<CampaignAdventure, 'adventureId'>>) => void
  /** Segna o toglie una scena giocata; segnandola la annota nel diario */
  toggleAdventureScenePlayed: (adventureId: string, sceneId: string, sceneTitle: string) => void
  setAdventureSceneNote: (adventureId: string, sceneId: string, text: string) => void
  removeCampaignAdventure: (adventureId: string, opts: { removeTemplates: boolean }) => void
  /** Aggiunge o aggiorna un'avventura nell'archivio del browser */
  upsertLibraryAdventure: (entry: AdventureLibraryEntry) => void
  removeLibraryAdventure: (id: string) => void

  saveEncounter: (plan: EncounterPlan) => void
  removeEncounter: (id: string) => void

  startCombat: (name: string, templates: { template: AdversaryTemplate; count: number }[], environment: EnvironmentTemplate | null, damageBoost?: number) => void
  addToCombat: (template: AdversaryTemplate, count: number) => void
  updateInstance: (id: string, patch: Partial<AdversaryInstance>) => void
  /** Applica un effetto di Hope & Fear (Segnato a Morte resta unico per assassino) */
  applyMark: (instId: string, mark: AdversaryMark) => void
  removeInstance: (id: string) => void
  newGmTurn: () => void
  /** Ritmo dello scontro in corso (null = riflettori) */
  setPace: (pace: CombatPace | null) => void
  /** Teatro della mente dello scontro in corso (null = chiuso) */
  setStage: (stage: CombatStage | null) => void
  endCombat: () => void

  addCountdown: (cd: Omit<Countdown, 'id' | 'triggeredTimes'>) => void
  updateCountdown: (id: string, patch: Partial<Countdown>) => void
  removeCountdown: (id: string) => void

  setNotes: (notes: string) => void
  setSettings: (patch: Partial<Settings>) => void
  newSession: () => void
  resetSpotlight: () => void

  exportBackup: () => BackupData
  importBackup: (data: BackupData) => void
  resetAll: () => void

  addAudioTracks: (tracks: AudioTrack[]) => void
  updateAudioTrack: (id: string, patch: Partial<AudioTrack>) => void
  /** Toglie la traccia dalla biblioteca e dalle atmosfere della campagna attiva (il file si cancella a parte) */
  removeAudioTrack: (id: string) => void
  saveMood: (mood: Atmosphere) => void
  removeMood: (id: string) => void
  /** Collega una scena, uno scontro o un luogo a un'atmosfera (null = scollega) */
  setAtmosphereLink: (key: string, moodId: string | null) => void
  setAtmosphereAuto: (patch: Partial<AtmosphereAuto>) => void
}

const initialActiveCampaignId = uid('camp')
const initialCampaign = emptyCampaign()

export const initialData: Omit<BackupData, 'version'> & { activeCampaignId: string; campaignIndex: CampaignIndexEntry[]; adventureLibrary: AdventureLibraryEntry[]; audioTracks: AudioTrack[] } = {
  activeCampaignId: initialActiveCampaignId,
  adventureLibrary: [],
  audioTracks: [],
  campaignIndex: [
    {
      id: initialActiveCampaignId,
      name: initialCampaign.name,
      updatedAt: Date.now(),
      session: 1,
      pcCount: 0,
    },
  ],
  pcs: [],
  fear: 0,
  session: 1,
  adversaries: [],
  environments: [],
  domainCards: [],
  weapons: [],
  armors: [],
  loot: [],
  campaignFrames: [],
  beastforms: [],
  customClasses: [],
  sourceEditions: {},
  homebrew: { domains: [], packages: [] },
  encounters: [],
  campaign: initialCampaign,
  combat: null,
  countdowns: [],
  log: [],
  notes: '',
  settings: { massiveDamage: false },
}

export function defaultPlayerScreen(): PlayerScreenSettings {
  return {
    showFear: true,
    adversaries: 'status',
    countdownIds: [],
    sceneTitle: '',
    sceneText: '',
    image: 'none',
    handoutKey: null,
    showPins: true,
    showLastRoll: true,
    blackout: false,
    showCampaignRecap: false,
    campaignRecapEntryId: null,
  }
}

/** Armatura generica per i PG nuovi, da sostituire con una del compendio */
export function starterArmor(): Armor {
  return { id: uid('armor'), name: t('Armatura iniziale'), tier: 1, baseMajor: 5, baseSevere: 11, baseScore: 3, feature: '', source: 'custom' }
}

export function newPc(): PC {
  const cls = CLASSES.warrior
  return {
    id: uid('pc'),
    name: 'Nuovo personaggio',
    pronouns: '',
    player: '',
    classId: cls.id,
    subclass: cls.subclasses[0],
    coreRules: 'automatic',
    ancestry: 'Umano',
    community: 'Privilegiata',
    level: 1,
    traits: { agility: 2, strength: 1, finesse: 1, instinct: 0, presence: 0, knowledge: -1 },
    spellcastTrait: '',
    evasionBonus: 0,
    hpMax: cls.hp,
    hpMarked: 0,
    stressMax: BASE_STRESS + 1, // Umano: casella iniziale dell'origine
    stressMarked: 0,
    hope: START_HOPE,
    scars: 0,
    armor: starterArmor(),
    armorMarked: 0,
    proficiency: 1,
    primaryWeapon: null,
    secondaryWeapon: null,
    inventoryWeapons: [],
    items: [],
    gold: { handfuls: 1, bags: 0, chests: 0 },
    domainCards: [],
    multiclassDomain: '',
    experiences: [
      { name: '', bonus: 2 },
      { name: '', bonus: 2 },
    ],
    conditions: [],
    hooks: '',
    notes: '',
    spotlight: 0,
    unconscious: false,
    dead: false,
  }
}

export function hopeMax(pc: PC): number {
  // Ranger Ferale con «Luce nell'Oscurità»: una casella di Speranza in più
  return Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc)
}

export const LOG_LIMIT = 400
export const STORE_VERSION = 7

/** Chiave di localStorage con lo stato dell'app */
export const PERSIST_KEY = 'daggerheart-gm-helper'

/** set e get dello store, per le sezioni */
export type StoreSet = StoreApi<State>['setState']
export type StoreGet = StoreApi<State>['getState']

export function makeInstance(template: AdversaryTemplate, label: string): AdversaryInstance {
  return {
    id: uid('adv'),
    label,
    template,
    hpMarked: 0,
    stressMarked: 0,
    conditions: [],
    defeated: false,
    acted: false,
    tokens: 0,
    notes: '',
  }
}

export function pcEvasion(pc: PC): number {
  return pcStats(pc).evasion
}

export function pcThresholds(pc: PC): { major: number; severe: number } {
  const s = pcStats(pc)
  return { major: s.major, severe: s.severe }
}
