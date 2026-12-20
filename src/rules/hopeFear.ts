/**
 * Meccaniche di Daggerheart: Hope & Fear (classi, trasformazioni, effetti sugli avversari).
 * Riassunti scritti per l'app, non testo del libro; identità dell'edizione italiana e alias storici.
 */
import { terraThresholdBonus } from './terraIds.ts'
import { oilCorroded } from './greenOoze.ts'
import type {
  AdversaryInstance,
  AdversaryMark,
  AdversaryMarkKind,
  CampaignTracker,
  ClassId,
  CurseId,
  MartialStanceId,
  PC,
  PcExpansion,
  TrackerRule,
  TraitKey,
  TransformationId,
} from '../types.ts'
import { unnaturalFleshBonus } from './domainMechanics.ts'
import { tierOfLevel } from './constants.ts'
import { rollDie, type Rng } from './dice.ts'
import { hasAncestryFeature } from './heritage.ts'
import { classInfo } from './classes.ts'
import { hasClass, subclassOf, subclassSpellcast } from './classAccess.ts'
import { subclassStage } from './leveling.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { hfPoolPatch, hfPools, hfPoolValue } from './hopeFearPools.ts'
import { t } from '../i18n/i18n.ts'

/** La classe secondaria fornisce soltanto la Base, indipendentemente dallo stadio della primaria. */
export function hopeFearStage(pc: PC, id: ClassId) { return pc.classId === id ? subclassStage(pc) : 'foundation' }

export const HOPE_FEAR_LABEL = 'Hope & Fear'

export function defaultExpansion(): PcExpansion {
  return {
    transformation: null,
    feedTokens: 0,
    wolfForm: false,
    patron: '',
    sphere: '',
    favor: 3,
    mantle: false,
    comboDie: 4,
    focus: 0,
    stances: [],
    activeStance: null,
    lunarPhase: null,
    subclassTokens: 0,
    curse: null,
  }
}

/** Stato completo delle meccaniche di Hope & Fear del PG (valori iniziali per i campi mancanti) */
export function hfOf(pc: PC): PcExpansion {
  return { ...defaultExpansion(), ...pc.hf }
}

export function isHopeFearClass(classId: ClassId): boolean {
  return classInfo(classId).expansion === 'hope-fear'
}

/** Il PG usa qualcosa di Hope & Fear che richiede strumenti al tavolo */
export function usesHopeFear(pc: PC): boolean {
  return isHopeFearClass(pc.classId) || (!!pc.multiclass && isHopeFearClass(pc.multiclass.classId)) || !!pc.hf?.transformation || !!pc.hf?.curse
}

// --- Trasformazioni -----------------------------------------------------------

export interface TransformationInfo {
  id: TransformationId
  name: string
  nameEn: string
  benefit: string
  drawback: string
}

export const TRANSFORMATIONS: Record<TransformationId, TransformationInfo> = {
  demigod: {
    id: 'demigod',
    name: t('Semidio'),
    nameEn: 'Demigod',
    benefit: t('+1 ai tiri d\'azione, di reazione e di danno.'),
    drawback: t('Quando fallisce un tiro segna 1 Stress oppure il GM guadagna 1 Paura.'),
  },
  ghost: {
    id: 'ghost',
    name: t('Fantasma'),
    nameEn: 'Ghost',
    benefit: t('Resistente ai danni fisici; con 2 Stress attraversa per un attimo un oggetto solido.'),
    drawback: t('Subisce il doppio dai danni magici. Resta legato al mondo da un compito: quando lo porta a termine, varca il velo.'),
  },
  reanimated: {
    id: 'reanimated',
    name: t('Rianimato'),
    nameEn: 'Reanimated',
    benefit: t('Se fallisce Rischiare tutto può segnare un PF per sempre e riuscire comunque.'),
    drawback: t('Nei riposi libera PF solo con i resti di una creatura morta da poco. Quando segna per sempre l\'ultimo PF, varca il velo.'),
  },
  shapeshifter: {
    id: 'shapeshifter',
    name: t('Mutaforma'),
    nameEn: 'Shapeshifter',
    benefit: t('Durante un riposo può usare una mossa per cambiare discendenza.'),
    drawback: t('Della discendenza attuale usa una sola caratteristica; cambiarla richiede una mossa di riposo.'),
  },
  vampire: {
    id: 'vampire',
    name: t('Vampiro'),
    nameEn: 'Vampire',
    benefit:
      t('Morso in Mischia (d6 fisici con la Competenza). Nutrendosi (1 Stress) prende segnalini pari ai PF segnati dal bersaglio, fino a 6; un segnalino rende d20 il Dado Paura di un tiro d\'azione.'),
    drawback: t('Perde un segnalino a ogni riposo lungo; senza segnalini tira con svantaggio azioni e reazioni.'),
  },
  werewolf: {
    id: 'werewolf',
    name: t('Licantropo'),
    nameEn: 'Werewolf',
    benefit: t('Quando segna PF può segnare 1 Stress ed entrare in Forma di Lupo: +1d10 ai tiri d\'attacco e di danno.'),
    drawback:
      t('In Forma di Lupo un tiro con Speranza costa 1 Stress; all\'ultimo Stress scatta la Furia Ululante (danni a tutte le creature entro Prossima) e la forma finisce.'),
  },
}

export const TRANSFORMATION_IDS = Object.keys(TRANSFORMATIONS) as TransformationId[]

export const MAX_FEED_TOKENS = 6

/** Furia Ululante: tanti d20 quanto il rango, danni fisici a tutte le creature entro Prossima */
export function howlingRampage(pc: PC, rng: Rng = Math.random): { rolls: number[]; total: number } {
  const rolls = Array.from({ length: tierOfLevel(pc.level) }, () => rollDie(20, rng))
  return { rolls, total: rolls.reduce((a, b) => a + b, 0) }
}

// --- Warlock ------------------------------------------------------------------

export function patronDieSides(pc: PC): number {
  return pc.level >= 5 ? 8 : 6
}

// --- Lottatore ------------------------------------------------------------------

export const COMBO_DICE = [4, 6, 8, 10, 12]

/**
 * Colpo combo: si tira il dado Combo e si continua finché un risultato è più basso del precedente.
 * I danni extra sono la somma di tutti i risultati.
 */
export function rollCombo(sides: number, rng: Rng = Math.random): { rolls: number[]; total: number } {
  const rolls = [rollDie(sides, rng)]
  // limite di sicurezza: con dadi piccoli la catena finisce in pochi tiri
  while (rolls.length < 50) {
    const next = rollDie(sides, rng)
    rolls.push(next)
    if (next < rolls[rolls.length - 2]) break
  }
  return { rolls, total: rolls.reduce((a, b) => a + b, 0) }
}

export interface BrawlerStrike {
  name: string
  damage: string
  note: string
}

/** Colpo del Lottatore: arma primaria "a mani nude" quando non ci sono altre armi attive */
export function brawlerStrike(pc: PC): BrawlerStrike | null {
  if (!hasClass(pc, 'brawler') || pc.primaryWeapon || pc.secondaryWeapon) return null
  return {
    name: t('Colpo del Lottatore'),
    damage: `${pc.proficiency}d8+${pc.proficiency}d6`,
    note: t('Mischia, tratto a scelta, danni fisici; +1 Evasione finché è l\'arma attiva'),
  }
}

// --- Artista Marziale -----------------------------------------------------------

export const MAX_FOCUS = 6

export interface StanceInfo {
  id: MartialStanceId
  tier: number
  name: string
  nameEn: string
  hint: string
}

export const MARTIAL_STANCES: StanceInfo[] = [
  { id: 'favored', tier: 1, name: t('Favorita'), nameEn: 'Favored', hint: t('Aggiunge ai danni il valore di un tratto a scelta.') },
  { id: 'invigorating', tier: 1, name: t('Rinvigorente'), nameEn: 'Invigorating', hint: t('Dopo un attacco riuscito tira un d4: con 4 guadagna 1 Focus.') },
  { id: 'quick', tier: 1, name: t('Rapida'), nameEn: 'Quick', hint: t('1 Focus o 1 Stress: l\'attacco colpisce anche un\'altra creatura entro portata.') },
  { id: 'reliable', tier: 1, name: t('Affidabile'), nameEn: 'Reliable', hint: t('+1 ai tiri d\'attacco.') },
  { id: 'aggressive', tier: 2, name: t('Aggressiva'), nameEn: 'Aggressive', hint: t('−1 all\'Evasione; sui colpi riusciti tira un dado di danno in più e scarta il più basso.') },
  { id: 'anchored', tier: 2, name: t('Radicata'), nameEn: 'Anchored', hint: t('+2 alle soglie di danno; non può essere spostata contro la sua volontà.') },
  { id: 'defensive', tier: 2, name: t('Difensiva'), nameEn: 'Defensive', hint: t('Gli attacchi in Mischia contro di lei hanno svantaggio, a meno che l\'attaccante segni 1 Stress.') },
  { id: 'otherworldly', tier: 2, name: t('Ultraterrena'), nameEn: 'Otherworldly', hint: t('Sui colpi riusciti sceglie danni fisici o magici.') },
  { id: 'grappling', tier: 3, name: t('Uncinante'), nameEn: 'Grappling', hint: t('In Mischia, 1 Focus o 1 Stress: il bersaglio è Trattenuto o scagliato fino a Ravvicinata.') },
  { id: 'scary', tier: 3, name: t('Spaventosa'), nameEn: 'Scary', hint: t('Il bersaglio colpito segna 1 Stress.') },
  { id: 'stable', tier: 3, name: t('Stabile'), nameEn: 'Stable', hint: t('Può spendere 1 Focus al posto di una Casella Armatura.') },
  { id: 'vigilant', tier: 3, name: t('Vigilante'), nameEn: 'Vigilant', hint: t('Quando è bersaglio di un attacco, 1 Stress: +d6 all\'Evasione.') },
  { id: 'crushing', tier: 4, name: t('Devastante'), nameEn: 'Crushing', hint: t('Con un danno Grave, 1 Speranza: il bersaglio segna 1 PF in più.') },
  { id: 'exacting', tier: 4, name: t('Stringente'), nameEn: 'Exacting', hint: t('Un 1 su un dado di danno vale il massimo del dado.') },
  { id: 'honed', tier: 4, name: t('Affinata'), nameEn: 'Honed', hint: t('1 Focus prima di attaccare: +1 alla Competenza per quell\'attacco.') },
  { id: 'isolating', tier: 4, name: t('Isolante'), nameEn: 'Isolating', hint: t('Vantaggio agli attacchi se nessuno è entro Prossima da lei o dal bersaglio.') },
]

export const STANCE_BY_ID = Object.fromEntries(MARTIAL_STANCES.map((s) => [s.id, s])) as Record<MartialStanceId, StanceInfo>

export function isMartialArtist(pc: PC): boolean {
  return hasClass(pc, 'brawler') && subclassOf(pc, 'brawler') === 'Artista Marziale'
}

/** Ritrovare la concentrazione: d6 pari all'Istinto, si tiene il più alto (massimo 6 Focus) */
export function refocus(instinct: number, rng: Rng = Math.random): { rolls: number[]; focus: number } {
  const rolls = Array.from({ length: Math.max(0, instinct) }, () => rollDie(6, rng))
  return { rolls, focus: Math.min(MAX_FOCUS, rolls.length ? Math.max(...rolls) : 0) }
}

// --- Assassino e Strega -----------------------------------------------------------

/** Dado del Marchio: d4; Carnefici d6, d8 soltanto con la loro Maestria. */
export function markedForDeathDie(pc: PC): number {
  return subclassOf(pc, 'assassin') === 'Gilda dei Carnefici' ? hopeFearStage(pc, 'assassin') === 'mastery' ? 8 : 6 : 4
}

export function markedForDeathBonus(pc: PC): string {
  return `${tierOfLevel(pc.level)}d${markedForDeathDie(pc)}`
}

/** Tratto da incantatore del PG (quello scelto o quello della sottoclasse di Hope & Fear) */
export function spellcastTraitOf(pc: PC): TraitKey | null {
  return pc.spellcastTrait || subclassSpellcast(pc.classId, pc.subclass) || pc.multiclass?.spellcastTrait || null
}

export function spellcastValue(pc: PC): number {
  const t = spellcastTraitOf(pc)
  return t ? pc.traits[t] : 0
}

/** Quante creature la strega può tenere sotto Malocchio insieme */
export function hexLimit(pc: PC): number {
  return Math.max(0, spellcastValue(pc))
}

export interface LunarPhase {
  from: number
  to: number
  name: string
  hint: string
}

export const LUNAR_PHASES: LunarPhase[] = [
  { from: 1, to: 1, name: t('Luna nuova'), hint: t('1 Speranza: annulla un danno Minore') },
  { from: 2, to: 3, name: t('Luna crescente'), hint: t('+2 ai tiri di danno') },
  { from: 4, to: 4, name: t('Luna piena'), hint: t('+3 alle soglie di danno') },
  { from: 5, to: 6, name: t('Luna calante'), hint: t('+1 all\'Evasione') },
]

export function lunarPhaseOf(value: number | null | undefined): LunarPhase | null {
  if (!value) return null
  return LUNAR_PHASES.find((p) => value >= p.from && value <= p.to) ?? null
}

/** Segnalini sulla carta di sottoclasse e quando si azzerano */
export function subclassTokenInfo(pc: PC): { label: string; clearsOn: 'short' | 'long' } | null {
  if (subclassOf(pc, 'assassin') === 'Gilda degli Avvelenatori') return { label: t('Tossine'), clearsOn: 'long' }
  if (subclassOf(pc, 'witch') === 'Strega Liminale') return { label: t('Talismano'), clearsOn: 'short' }
  return null
}

// --- Modificatori alle statistiche ------------------------------------------------

export interface ExpansionModifier {
  source: string
  evasion?: number
  armorScore?: number
  major?: number
  severe?: number
  damage?: number
}

/** Bonus permanenti o attivi di Hope & Fear alle statistiche del PG */
export function expansionModifiers(pc: PC): ExpansionModifier[] {
  const out: ExpansionModifier[] = []
  const flesh = unnaturalFleshBonus(pc)
  if (flesh) out.push({ source: 'Carni Innaturali', major: flesh, severe: flesh })
  const hf = hfOf(pc)
  const tier = tierOfLevel(pc.level)
  if (brawlerStrike(pc)) out.push({ source: 'Colpo del Lottatore', evasion: 1 })
  if (subclassOf(pc, 'brawler') === 'Juggernaut') out.push({ source: 'Juggernaut: Rude', severe: 3 })
  // Pelle di Pietra è il primo privilegio della Stirpe Terrena: in un'origine mista conta solo se scelto
  if (hasAncestryFeature(pc, 'Stirpe Terrena', 0)) out.push({ source: 'Pelle di Pietra', armorScore: 1, major: 1, severe: 1 })
  if (isMartialArtist(pc) && hf.activeStance === 'anchored') out.push({ source: 'Posizione Ancorata', major: 2, severe: 2 })
  if (isMartialArtist(pc) && hf.activeStance === 'aggressive') out.push({ source: 'Posizione Aggressiva', evasion: -1 })
  if (subclassOf(pc, 'warlock') === "Patto dell'Infinito" && hf.mantle) out.push({ source: 'Mantello del Patrono', major: tier, severe: tier })
  if (hf.curse === 'petrified') out.push({ source: 'Maledizione Pietrificante', major: 10, severe: 10 })
  if (subclassOf(pc, 'witch') === 'Strega Lunare' && hopeFearStage(pc, 'witch') === 'mastery') {
    const phase = lunarPhaseOf(hf.lunarPhase)
    if (phase?.name === 'Luna crescente') out.push({ source: phase.name, damage: 2 })
    if (phase?.name === 'Luna piena') out.push({ source: phase.name, major: 3, severe: 3 })
    if (phase?.name === 'Luna calante') out.push({ source: phase.name, evasion: 1 })
  }
  return out
}

// --- Riposi e fine scena ----------------------------------------------------------

/** Effetti di Hope & Fear alla fine di un riposo */
export function restExpansion(pc: PC, type: 'short' | 'long', notes: string[], reanimatedRemains = false): PC {
  const arctic = pc.heritage?.community.mode !== 'custom' && canonicalHopeFearName(pc.community, 'community') === 'Artica'
  if (!pc.hf && !arctic) return pc
  let next = pc
  const hf = hfOf(pc)
  const patch: Partial<PcExpansion> = {}
  if (hf.transformation === 'vampire' && type === 'long' && hf.feedTokens > 0) {
    patch.feedTokens = hf.feedTokens - 1
    notes.push(t('{name} perde un segnalino Nutrirsi ({feedTokens} rimasti){feedTokens2}', { name: pc.name, feedTokens: patch.feedTokens, feedTokens2: patch.feedTokens === 0 ? t(': ora tira con svantaggio azioni e reazioni') : '' }))
  }
  if (hf.wolfForm) {
    patch.wolfForm = false
    notes.push(t('{name} torna alla forma normale', { name: pc.name }))
  }
  if (hf.activeStance) patch.activeStance = null
  if (hf.mantle) patch.mantle = false
  if (hf.talismanBearerId != null) {
    Object.assign(patch, hfPoolPatch(pc, 'talisman', 0), { talismanBearerId: null })
    notes.push(t('Termina una protezione legata al riposo del proprietario'))
  }
  if (Object.keys(patch).length) next = { ...next, hf: { ...pc.hf, ...patch } }
  for (const pool of hfPools(next)) {
    if (hfPoolValue(next, pool.id) > 0 && (pool.clearsOn === 'short' || type === 'long')) {
      next = { ...next, hf: { ...next.hf, ...hfPoolPatch(next, pool.id, 0) } }
      notes.push(t('{name}: segnalini {label} azzerati', { name: pc.name, label: pool.label }))
    }
  }
  if (arctic && next.hpMarked > 0) {
    if (hf.transformation !== 'reanimated' || reanimatedRemains === true) {
      next = { ...next, hpMarked: next.hpMarked - 1 }
      notes.push(t('{name} (comunità Artica) libera 1 PF', { name: pc.name }))
    } else notes.push(t('{name} (comunità Artica): nessun recupero PF del Rianimato senza resti recenti confermati', { name: pc.name }))
  }
  return next
}

/** A fine scena terminano posizioni marziali e Manto del Patrono */
export function endSceneExpansion(pc: PC): PC {
  if (!pc.hf?.activeStance && !pc.hf?.mantle) return pc
  return { ...pc, hf: { ...pc.hf, activeStance: null, mantle: false } }
}

// --- Effetti sugli avversari -------------------------------------------------------

export interface MarkInfo {
  kind: AdversaryMarkKind
  name: string
  hint: string
  /** Classe che applica l'effetto (serve il PG) */
  byClass?: ClassId
}

export const ADVERSARY_MARKS: Record<AdversaryMarkKind, MarkInfo> = {
  markedForDeath: {
    kind: 'markedForDeath',
    name: t('Marchiato a Morte'),
    hint: t('I danni dell\'assassino aggiungono tanti dadi quanto il suo rango. Il GM può toglierlo spendendo Paura pari al rango dell\'assassino.'),
    byClass: 'assassin',
  },
  hexed: {
    kind: 'hexed',
    name: t('Maledizione della Strega'),
    hint: t('Penalità pari al rango della strega alla Difficoltà e ai tiri di danno.'),
    byClass: 'witch',
  },
  drained: { kind: 'drained', name: t('Prosciugato'), hint: t('Attacca col d12 invece del d20 finché non fallisce un tiro.') },
  chained: { kind: 'chained', name: t('Incatenato'), hint: t('Quando infligge danni, il bersaglio segna 1 PF in meno.') },
  attackPoison: { kind: 'attackPoison', name: t('Viticcio della Mezzanotte'), hint: t('Svantaggio ai tiri d\'attacco finché non segna 1 Stress per liberarsene.') },
  blighted: { kind: 'blighted', name: t('Seme della Rovina'), hint: t('Soglie di danno −3 fino alla fine della scena (non si somma).') },
  reactionPoison: { kind: 'reactionPoison', name: t('Spina Cadaverica'), hint: t('Svantaggio ai tiri di reazione fino alla fine della scena.') },
  weakened: { kind: 'weakened', name: t('Colpo Indebolito'), hint: t('Il suo prossimo attacco riuscito infligge metà danni.') },
}

export const ADVERSARY_MARK_KINDS = Object.keys(ADVERSARY_MARKS) as AdversaryMarkKind[]

export function marksOf(inst: AdversaryInstance): AdversaryMark[] {
  return inst.marks ?? []
}

export function hasMark(inst: AdversaryInstance, kind: AdversaryMarkKind): boolean {
  return marksOf(inst).some((m) => m.kind === kind)
}

/** Penalità del Malocchio: vale la strega di rango più alto */
export function hexPenalty(inst: AdversaryInstance): number {
  return marksOf(inst)
    .filter((m) => m.kind === 'hexed')
    .reduce((n, m) => Math.max(n, m.tier ?? 1), 0)
}

export function effectiveDifficulty(inst: AdversaryInstance): number {
  return inst.template.difficulty - hexPenalty(inst) - (inst.effects?.some((e) => e.distracted === true) ? 2 : 0)
}

export function effectiveThresholds(inst: AdversaryInstance): { major: number | null; severe: number | null } {
  // Seme della Rovina abbassa le soglie; la Pietra del Terranamante le alza del rango
  const cut = (hasMark(inst, 'blighted') ? 3 : 0) + (oilCorroded(inst) ? 2 : 0) - terraThresholdBonus(inst)
  const t = inst.template
  return {
    major: t.major === null ? null : Math.max(1, t.major - cut),
    severe: t.severe === null ? null : Math.max(1, t.severe - cut),
  }
}

/**
 * Aggiunge un effetto a un avversario dello scontro. Segnato a Morte è unico per assassino:
 * applicarlo a un nuovo bersaglio lo toglie dal precedente.
 */
export function addMark(adversaries: AdversaryInstance[], instId: string, mark: AdversaryMark): AdversaryInstance[] {
  return adversaries.map((a) => {
    const current = marksOf(a)
    const kept = current.filter((m) => !(m.kind === mark.kind && m.pcId === mark.pcId && m.source === mark.source && (a.id === instId || mark.kind === 'markedForDeath')))
    if (a.id === instId) return { ...a, marks: [...kept, mark] }
    return kept.length === current.length ? a : { ...a, marks: kept }
  })
}

export function removeMark(inst: AdversaryInstance, kind: AdversaryMarkKind, pcId?: string, source?: AdversaryMark['source']): AdversaryMark[] {
  return marksOf(inst).filter((m) => !(m.kind === kind && m.pcId === pcId && m.source === source))
}

/** Toglie gli effetti indicati applicati dai PG (es. Segnato a Morte dopo un riposo) */
export function clearMarks(adversaries: AdversaryInstance[], kinds: AdversaryMarkKind[]): AdversaryInstance[] {
  return adversaries.map((a) => (marksOf(a).some((m) => kinds.includes(m.kind)) ? { ...a, marks: marksOf(a).filter((m) => !kinds.includes(m.kind)) } : a))
}

/** Avversari sotto Malocchio di una strega */
export function hexCount(adversaries: AdversaryInstance[], pcId: string): number {
  return adversaries.filter((a) => !a.defeated && marksOf(a).some((m) => m.kind === 'hexed' && m.pcId === pcId)).length
}

/** Avversario Segnato a Morte da un assassino (ancora in piedi) */
export function markedTarget(adversaries: AdversaryInstance[], pcId: string): AdversaryInstance | undefined {
  return adversaries.find((a) => !a.defeated && marksOf(a).some((m) => m.kind === 'markedForDeath' && m.pcId === pcId))
}

/** Danni di un attacco dell'avversario dopo Malocchio e Colpo Indebolito */
export function adjustAdversaryDamage(inst: AdversaryInstance, total: number): { total: number; notes: string[] } {
  const notes: string[] = []
  let out = total
  const hex = hexPenalty(inst)
  if (hex) {
    out = Math.max(0, out - hex)
    notes.push(t('Maledizione della Strega −{hex}', { hex }))
  }
  if (hasMark(inst, 'weakened')) {
    out = Math.ceil(out / 2)
    notes.push(t('Colpo Indebolito: metà danni'))
  }
  return { total: out, notes }
}

// --- Meccaniche dei modelli di campagna ------------------------------------------

export interface CurseInfo {
  id: CurseId
  name: string
  hint: string
}

/** Maledizioni di Reign of the Weredragon: si spezzano solo con la magia */
export const CURSES: Record<CurseId, CurseInfo> = {
  weredrake: {
    id: 'weredrake',
    name: t('Maledizione del Weredrake'),
    hint: t('Il PG lascia cadere equipaggiamento e bottino e diventa un Weredrake controllato dal GM; spezzata la maledizione, non ricorda nulla.'),
  },
  petrified: {
    id: 'petrified',
    name: t('Maledizione Pietrificante'),
    hint: t('Il PG e ciò che indossa diventano pietra: Trattenuto e Vulnerabile, non può agire, +10 alle soglie di danno.'),
  },
}

export const CURSE_IDS = Object.keys(CURSES) as CurseId[]

/** Caselle da segnare in un rango del Tracciato della Rovina prima che scatti il suo effetto */
export const DOOM_THRESHOLD = 5

export interface DoomTier {
  rule: TrackerRule
  tier: number
  name: string
  effect: string
}

export const DOOM_TIERS: DoomTier[] = [
  { rule: 'doom-1', tier: 1, name: t('Presagi oscuri'), effect: t('Con 5 caselle: a fine riposo lungo il GM tira due volte la Paura guadagnata e tiene il risultato più alto.') },
  { rule: 'doom-2', tier: 2, name: t('Minacce crescenti'), effect: t('Con 5 caselle: generando una regione, un 1 sul d20 conta come due 1 di fila.') },
  { rule: 'doom-3', tier: 3, name: t('Distruzione imminente'), effect: t('Con 5 caselle: gli avversari hanno Cuore Oscuro (1 Paura: vantaggio al loro prossimo tiro).') },
  { rule: 'doom-4', tier: 4, name: t('L’Ultimo Cataclisma'), effect: t('Ogni nuova casella dà al GM Paura pari alle caselle già marcate in questo rango, prima di quella nuova.') },
]

export const TRACKER_RULE_HINT: Record<TrackerRule, string> = {
  ...(Object.fromEntries(DOOM_TIERS.map((d) => [d.rule, d.effect])) as Record<Exclude<TrackerRule, 'endurance'>, string>),
  endurance: t('Resistenza in viaggio: parte da 6 a fine riposo; in ogni esagono selvaggio i PG tirano il dado Speranza.'),
}

/** L'effetto del rango è attivo (5 caselle segnate) */
export function doomActive(trackers: CampaignTracker[], rule: TrackerRule): boolean {
  return trackers.some((t) => t.rule === rule && t.value >= DOOM_THRESHOLD)
}

export function hasDoomTrack(trackers: CampaignTracker[]): boolean {
  return trackers.some((t) => t.rule?.startsWith('doom-'))
}

/** Paura del riposo lungo: con i Presagi oscuri attivi si tira due volte e si tiene il più alto */
export function longRestFear(pcCount: number, doubleRoll: boolean, rng: Rng = Math.random): { rolls: number[]; total: number } {
  const rolls = doubleRoll ? [rollDie(4, rng), rollDie(4, rng)] : [rollDie(4, rng)]
  return { rolls, total: Math.max(...rolls) + pcCount }
}

export const ENDURANCE_START = 6

/** Valore di un segnalino per PG (la Resistenza in viaggio parte da 6) */
export function pcTrackerValue(t: CampaignTracker, pcId: string): number {
  return t.pcValues[pcId] ?? (t.rule === 'endurance' ? ENDURANCE_START : 0)
}

export interface EnduranceResult {
  values: Record<string, number>
  rolls: Record<string, number>
  stress: string[]
  vulnerable: string[]
}

/**
 * Esagono selvaggio con la Resistenza in viaggio: ogni PG tira il dado Speranza; con un risultato
 * pari o inferiore alla sua Resistenza segna 1 Stress, altrimenti la Resistenza scende di 1.
 * A zero il PG è Vulnerabile fino al prossimo riposo (e non tira più).
 */
export interface EnduranceDie { sides: 12 | 20; value?: number }
export function enduranceHex(values: Record<string, number>, pcIds: string[], rng: Rng = Math.random, dice: Record<string, EnduranceDie> = {}): EnduranceResult & { problem?: string } {
  const out: EnduranceResult = { values: { ...values }, rolls: {}, stress: [], vulnerable: [] }
  if (new Set(pcIds).size !== pcIds.length || pcIds.some((id) => !Number.isInteger(values[id] ?? ENDURANCE_START) || (values[id] ?? ENDURANCE_START) < 0 || (values[id] ?? ENDURANCE_START) > ENDURANCE_START) || Object.entries(dice).some(([id, die]) => !pcIds.includes(id) || ![12, 20].includes(die.sides) || (die.value !== undefined && (!Number.isInteger(die.value) || die.value < 1 || die.value > die.sides)))) return { ...out, problem: t('Resistenza o Dado Speranza non valido: nessun tiro effettuato.') }
  for (const id of pcIds) {
    const current = values[id] ?? ENDURANCE_START
    if (current <= 0) continue
    const roll = dice[id]?.value ?? rollDie(dice[id]?.sides ?? 12, rng)
    out.rolls[id] = roll
    if (roll <= current) out.stress.push(id)
    else {
      out.values[id] = current - 1
      if (current - 1 === 0) out.vulnerable.push(id)
    }
  }
  return out
}
