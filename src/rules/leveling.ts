import type { Advancement, AdvancementId, ClassId, DomainCard, PC, SubclassStageId, TraitKey } from '../types.ts'
import { tierOfLevel } from './constants.ts'
import { isBeastbound, multiclassProblems, subclassSpellcast, type MulticlassChoice } from './classAccess.ts'
import { acquireLevelCards, levelCardProblems, levelCardSlots } from './levelCards.ts'
import { t, tn } from '../i18n/i18n.ts'

export interface AdvancementOption {
  id: AdvancementId
  label: string
  /** Caselle nella sezione di ciascun rango (assente = non disponibile in quel rango) */
  boxes: Partial<Record<2 | 3 | 4, number>>
  /** Occupa entrambe le scelte del livello */
  double?: boolean
}

export const ADVANCEMENT_OPTIONS: AdvancementOption[] = [
  { id: 'traits', label: t('+1 a due tratti non marcati (e marcali)'), boxes: { 2: 3, 3: 3, 4: 3 } },
  { id: 'hp', label: t('+1 casella Punti Ferita'), boxes: { 2: 2, 3: 2, 4: 2 } },
  { id: 'stress', label: t('+1 casella Stress'), boxes: { 2: 2, 3: 2, 4: 2 } },
  { id: 'experiences', label: t('+1 a due Esperienze'), boxes: { 2: 1, 3: 1, 4: 1 } },
  { id: 'domainCard', label: t('Una carta dominio in più'), boxes: { 2: 1, 3: 1, 4: 1 } },
  { id: 'evasion', label: t('+1 Evasione'), boxes: { 2: 1, 3: 1, 4: 1 } },
  { id: 'subclass', label: t('Carta potenziata della sottoclasse'), boxes: { 3: 1, 4: 1 } },
  { id: 'proficiency', label: t('+1 Competenza (vale due scelte)'), boxes: { 3: 1, 4: 1 }, double: true },
  { id: 'multiclass', label: t('Multiclasse (vale due scelte)'), boxes: { 3: 1, 4: 1 }, double: true },
]

export const OPTION_BY_ID = Object.fromEntries(ADVANCEMENT_OPTIONS.map((o) => [o.id, o])) as Record<AdvancementId, AdvancementOption>

export const SUBCLASS_STAGES: SubclassStageId[] = ['foundation', 'specialization', 'mastery']
export const SUBCLASS_STAGE_LABEL: Record<SubclassStageId, string> = { foundation: t('Privilegio base'), specialization: t('Specializzazione'), mastery: t('Maestria') }

/** Stadio della sottoclasse: base, poi uno per ogni «carta potenziata della sottoclasse»; quello scritto a mano vince */
export function subclassStage(pc: { advancements?: PC['advancements']; subclassStage?: PC['subclassStage'] }): SubclassStageId {
  if (pc.subclassStage && SUBCLASS_STAGES.includes(pc.subclassStage)) return pc.subclassStage
  const upgrades = (pc.advancements ?? []).filter((a) => a.id === 'subclass').length
  return SUBCLASS_STAGES[Math.min(SUBCLASS_STAGES.length - 1, upgrades)]
}

export function classStage(pc: PC, id: ClassId) {
  return pc.classId === id ? subclassStage(pc) : 'foundation'
}

/** Livelli con una tappa del cammino: nuova Esperienza +2 e Competenza +1 */
export function isMilestone(level: number): boolean {
  return level === 2 || level === 5 || level === 8
}

/** Tappe dei livelli 5 e 8: i tratti marcati si liberano */
export function clearsMarks(level: number): boolean {
  return level === 5 || level === 8
}

/** Livello massimo delle carte dominio prese con l'avanzamento, per sezione di rango */
export const DOMAIN_CARD_CAP: Record<2 | 3 | 4, number> = { 2: 4, 3: 7, 4: 10 }

export interface Pick {
  tier: 2 | 3 | 4
  id: AdvancementId
}

export function usedBoxes(pc: Pick[] | Advancement[], tier: 2 | 3 | 4, id: AdvancementId): number {
  return pc.filter((a) => a.tier === tier && a.id === id).length
}

/** Sezioni tra cui scegliere: quella del rango attuale e quelle precedenti */
export function tiersFor(level: number): (2 | 3 | 4)[] {
  const t = tierOfLevel(level)
  return ([2, 3, 4] as const).filter((x) => x <= t)
}

/** Caselle libere dopo aver considerato anche le scelte in corso */
export function remaining(taken: Advancement[], picks: Pick[], tier: 2 | 3 | 4, id: AdvancementId): number {
  const opt = OPTION_BY_ID[id]
  const total = opt.boxes[tier] ?? 0
  if (total === 0) return 0
  // sottoclasse potenziata e multiclasse si escludono a vicenda nello stesso rango
  const all = [...taken, ...picks]
  if (id === 'subclass' && usedBoxes(all, tier, 'multiclass') > 0) return 0
  if (id === 'multiclass' && usedBoxes(all, tier, 'subclass') > 0) return 0
  // una sola multiclasse per personaggio
  if (id === 'multiclass' && all.some((a) => a.id === 'multiclass')) return 0
  return total - usedBoxes(all, tier, id)
}

export function pickCost(picks: Pick[]): number {
  return picks.reduce((n, p) => n + (OPTION_BY_ID[p.id].double ? 2 : 1), 0)
}

export interface LevelUpChoices {
  /** Nome della nuova Esperienza alle tappe */
  newExperience: string
  newCompanionExperience?: string
  /** Una coppia di tratti per ogni scelta "traits" */
  traits: TraitKey[][]
  /** Indici delle due Esperienze da migliorare */
  experiences: number[]
  multiclass?: MulticlassChoice
  cards?: { ids: string[]; defer: boolean }
}

export function levelUpProblems(pc: PC, picks: Pick[], choices: LevelUpChoices, library: DomainCard[] = []): string[] {
  const problems: string[] = []
  if (pc.level >= 10) problems.push(t('Il personaggio è già al livello massimo.'))
  if (pc.hpMax + picks.filter((p) => p.id === 'hp').length > 12) problems.push(t('I Punti Ferita non possono superare 12.'))
  if (pc.stressMax + picks.filter((p) => p.id === 'stress').length > 12) problems.push(t('Le caselle Stress non possono superare 12.'))
  const cost = pickCost(picks)
  if (cost !== 2) problems.push(cost < 2 ? tn(2 - cost, 'Scegli ancora {n} avanzamento.', 'Scegli ancora {n} avanzamenti.') : t('Hai scelto troppi avanzamenti.'))
  const traitPicks = picks.filter((p) => p.id === 'traits').length
  const marked = new Set(clearsMarks(pc.level + 1) ? [] : (pc.markedTraits ?? []))
  const chosen = choices.traits.slice(0, traitPicks).flat()
  if (choices.traits.slice(0, traitPicks).some((pair) => pair.length !== 2)) problems.push(t('Per ogni aumento dei tratti scegline due.'))
  if (new Set(chosen).size !== chosen.length) problems.push(t('Ogni tratto si può aumentare una sola volta per rango.'))
  if (chosen.some((t) => marked.has(t))) problems.push(t('Uno dei tratti scelti è già marcato.'))
  if (picks.some((p) => p.id === 'experiences') && (choices.experiences.length !== 2 || new Set(choices.experiences).size !== 2)) problems.push(t('Scegli due Esperienze diverse da migliorare.'))
  for (const [i, p] of picks.entries()) {
    if (!tiersFor(pc.level + 1).includes(p.tier) || remaining(pc.advancements ?? [], picks.slice(0, i), p.tier, p.id) <= 0) problems.push(t('Uno degli avanzamenti non è disponibile in questo rango.'))
  }
  if (picks.some((p) => p.id === 'subclass') && (subclassStage(pc) === 'mastery' || (pc.multiclass && subclassStage(pc) === 'specialization'))) problems.push(t('Non è disponibile un ulteriore stadio della sottoclasse.'))
  if (picks.some((p) => p.id === 'multiclass')) {
    if (pc.multiclass || pc.multiclassDomain) problems.push(t('La multiclasse è già registrata: completa o correggi i dati nella sezione Classe.'))
    problems.push(...multiclassProblems(pc, choices.multiclass, pc.level + 1))
  }
  if (choices.cards) problems.push(...levelCardProblems(pc, levelCardSlots(pc, picks, choices), choices.cards.ids, choices.cards.defer, library))
  return problems
}

/** Modifiche alla scheda e promemoria da mettere nel diario */
export function applyLevelUp(pc: PC, picks: Pick[], choices: LevelUpChoices, library: DomainCard[] = [], makeId: () => string = () => crypto.randomUUID()): { patch: Partial<PC>; reminders: string[] } {
  const problems = levelUpProblems(pc, picks, choices, library)
  if (problems.length) throw new Error(problems.join(' '))
  const level = pc.level + 1
  const reminders: string[] = []
  let proficiency = pc.proficiency
  let experiences = pc.experiences.map((e) => ({ ...e }))
  let markedTraits = clearsMarks(level) ? [] : [...(pc.markedTraits ?? [])]
  const traits = { ...pc.traits }
  let hpMax = pc.hpMax
  let stressMax = pc.stressMax
  let evasionBonus = pc.evasionBonus
  let multiclassDomain = pc.multiclassDomain
  let multiclass = pc.multiclass
  let spellcastTrait = pc.spellcastTrait
  const records: Advancement[] = []

  if (isMilestone(level)) {
    proficiency += 1
    experiences.push({ name: choices.newExperience.trim(), bonus: 2 })
    reminders.push(t('tappa: nuova Esperienza «{part}» +2 e Competenza +1', { part: choices.newExperience.trim() || t('da scegliere') }))
    if (clearsMarks(level)) reminders.push(t('tratti marcati liberati'))
  }

  let traitIndex = 0
  for (const p of picks) {
    const record: Advancement = { tier: p.tier, id: p.id, level }
    switch (p.id) {
      case 'traits': {
        const pair = choices.traits[traitIndex++] ?? []
        for (const t of pair) traits[t] += 1
        markedTraits = [...markedTraits, ...pair]
        record.traits = pair
        break
      }
      case 'hp':
        hpMax += 1
        break
      case 'stress':
        stressMax += 1
        break
      case 'experiences':
        experiences = experiences.map((e, i) => (choices.experiences.includes(i) ? { ...e, bonus: e.bonus + 1 } : e))
        record.experiences = [...choices.experiences]
        break
      case 'domainCard':
        reminders.push(t('carta dominio extra di livello ≤ {min}', { min: Math.min(level, DOMAIN_CARD_CAP[p.tier]) }))
        break
      case 'evasion':
        evasionBonus += 1
        break
      case 'subclass':
        reminders.push(t('prendi la carta successiva della sottoclasse (specializzazione, poi maestria)'))
        break
      case 'proficiency':
        proficiency += 1
        break
      case 'multiclass':
        multiclassDomain = choices.multiclass?.domain ?? multiclassDomain
        if (choices.multiclass) {
          const c = choices.multiclass
          const secondary = subclassSpellcast(c.classId, c.subclass!)
          multiclass = { classId: c.classId, subclass: c.subclass!, spellcastTrait: secondary, ...(pc.spellcastTrait ? { originalSpellcastTrait: pc.spellcastTrait } : {}) }
          spellcastTrait = c.spellcastTrait || pc.spellcastTrait || secondary
        }
        record.note = choices.multiclass?.classId
        reminders.push(t('multiclasse: privilegio di classe e sottoclasse base della nuova classe, carte del dominio {multiclassDomain} fino a livello {ceil}', { multiclassDomain, ceil: Math.ceil(level / 2) }))
        break
    }
    records.push(record)
  }
  const cardPlan = choices.cards ? acquireLevelCards(pc, levelCardSlots(pc, picks, choices), choices.cards.ids, library, makeId) : undefined
  if (cardPlan) {
    for (let i = reminders.length - 1; i >= 0; i--) if (reminders[i].startsWith('carta dominio extra')) reminders.splice(i, 1)
    const picked = choices.cards!.ids.filter(Boolean).length
    reminders.push(t('{picked} carte dominio acquisite; {v} scelte rinviate registrate', { picked, v: (cardPlan.pendingDomainChoices?.length ?? 0) - (pc.pendingDomainChoices?.length ?? 0) }))
  } else reminders.push(t('carta dominio del livello (≤ {level}) da dotazione o riserva', { level }))
  const companion = isMilestone(level) && isBeastbound(pc) && pc.companion ? { ...pc.companion, experiences: [...pc.companion.experiences, { name: choices.newCompanionExperience?.trim() ?? '', bonus: 2 }] } : undefined
  if (companion) reminders.push(t('compagno: nuova Esperienza +2 aggiunta alla scheda') + (choices.newCompanionExperience?.trim() ? '' : t(' (nome da scegliere)')))

  return {
    patch: {
      level,
      ...(cardPlan ?? {}),
      proficiency,
      experiences,
      ...(companion ? { companion } : {}),
      traits,
      hpMax,
      stressMax,
      evasionBonus,
      multiclassDomain,
      ...(multiclass ? { multiclass } : {}),
      spellcastTrait,
      markedTraits,
      advancements: [...(pc.advancements ?? []), ...records],
    },
    reminders,
  }
}

export const ADVANCEMENT_SHORT: Record<AdvancementId, string> = {
  traits: t('tratti +1'),
  hp: 'PF +1',
  stress: t('Stress +1'),
  experiences: t('Esperienze +1'),
  domainCard: t('carta dominio'),
  evasion: t('Evasione +1'),
  subclass: 'sottoclasse potenziata',
  proficiency: t('Competenza +1'),
  multiclass: 'multiclasse',
}
