import { migrateState, newPc, STORE_VERSION, uid } from '../store/useStore.ts'
import type { Armor, CustomClass, HeritageFeature, InventoryItem, PC, TraitKey, Weapon } from '../types.ts'
import { matchArmor, matchCard, matchWeapon, nameKey, type CompendiumLibrary } from './compendiumMatch.ts'
import { TRAITS } from './constants.ts'
import { classInfo, customClasses, isClassId, sanitizeCustomClass } from './classes.ts'
import { safeEffects, safeResources } from './effects.ts'
import { safeMulticlass } from './classAccess.ts'
import { safeClassState } from './classState.ts'
import { safeCardUsage } from './cardUsageRules.ts'
import { safePendingChoices } from './levelCards.ts'
import { safeDomainMechanic } from './domainMechanics.ts'
import { ENTRY_EXIT_PREFIX, withoutEntryExitReferences } from './entryExit.ts'
import { safeAncestryFeatureIndices, safeShapeshifter } from './heritage.ts'
import { safeCoreTrackBase } from './coreBonuses.ts'
import { cleanDreadStateResources, isDreadStateEffect, remapDreadStateEffects } from './dreadStates.ts'
import { copyDreadSpellState } from './dreadSpells.ts'
import { effectiveLoadoutMax, loadoutCount, loadoutExempt } from './loadoutCapacity.ts'
import { safeBackground } from './background.ts'
import { t } from '../i18n/i18n.ts'

export const PC_SHEET_FORMAT = 'cuore-della-tavola/pc'
export const PC_SHEET_VERSION = 1
/** Un file di schede più grande è sospetto: non si legge */
export const PC_SHEET_MAX_BYTES = 5 * 1024 * 1024

/** complete: copia fedele per sé; shareable: per giocatori e altri GM, senza testi del manuale */
export type SheetMode = 'complete' | 'shareable'

export interface SheetOptions {
  mode: SheetMode
  /** Scheda pulita: tracce vuote e nessuno stato del tavolo */
  clean: boolean
  includeNotes: boolean
}

export interface PcSheetFile {
  format: typeof PC_SHEET_FORMAT
  formatVersion: number
  exportedAt: string
  /** Versione dei dati di chi esporta: guida la migrazione dei PG */
  storeVersion: number
  mode: SheetMode
  /** Elementi a cui è stato tolto il testo (carte, armi, armature, privilegi) */
  stripped: string[]
  pcs: PC[]
  /** Classi della casa usate dai PG (assente nei file precedenti) */
  classes?: CustomClass[]
}

export class SheetError extends Error {}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** Scheda pulita: tracce vuote, Speranza iniziale, nessuna condizione né carta usata */
export function cleanTableState(pc: PC): PC {
  return {
    ...pc,
    hpMarked: 0,
    stressMarked: 0,
    armorMarked: 0,
    ...(pc.storedArmors ? { storedArmors: pc.storedArmors.map((s) => ({ ...s, marked: 0 })) } : {}),
    hope: Math.min(2, Math.max(0, 6 - pc.scars)),
    conditions: [],
    ...(pc.effects ? { effects: [] } : {}),
    ...(pc.resources ? { resources: cleanDreadStateResources(pc) } : {}),
    ...(pc.classState ? { classState: { ...pc.classState, rallyDice: [], prayerDice: [], unstoppable: null, companionFollowUp: false, companionSuccessId: undefined, companionBond: null, cloaked: false, mysteryRewardId: undefined, rangerFocus: null, focusDamageId: undefined, slayerDice: 0, slayerRewardId: undefined, channel: null, flying: false, vanished: false, infused: false, dreadSpells: undefined, frontier: undefined, shotgun: undefined } } : {}),
    spotlight: 0,
    unconscious: false,
    dead: pc.witheringBody ? pc.dead : false,
    ...(pc.shadowCloud ? { shadowCloud: { ...pc.shadowCloud, active: false, combatId: null, blockedEnemyIds: [] } } : {}),
    domainCards: pc.domainCards.map((d) => ({ ...d, exhausted: false, tokens: 0, ...(d.usage ? { usage: { ...d.usage, used: 0 } } : {}) })),
    // la Forma Bestiale e gli Stress del compagno sono stato del tavolo
    ...(pc.beastform ? { beastform: null } : {}),
    ...(pc.companion ? { companion: { ...pc.companion, stressMarked: 0, away: false } } : {}),
    // La copia pulita non cura una maledizione né recupera/ripara l'equipaggiamento lasciato a terra.
    // hf.curse, curseEquipment e storedGold restano quindi insieme ai valori già registrati.
    ...(pc.hf ? { hf: { ...pc.hf, subclassTokens: 0, toxins: 0, talismanTokens: 0, talismanBearerId: null } } : {}),
  }
}

const heritageKey = (f: HeritageFeature) => `heritage:${f.source}:${f.name}`

/** Toglie i testi presi dal manuale (carte, armi, armature, privilegi di origine e comunità) */
export function stripImportedText(pc: PC): { pc: PC; stripped: string[] } {
  const stripped: string[] = []
  const weapon = (w: Weapon | null): Weapon | null => {
    if (!w || w.source !== 'import' || !w.feature) return w
    stripped.push(w.id)
    return { ...w, feature: '' }
  }
  const armor = (a: Armor | null): Armor | null => {
    if (!a || a.source !== 'import' || !a.feature) return a
    stripped.push(a.id)
    return { ...a, feature: '' }
  }
  // Gli oggetti nell'inventario non conservano la provenienza del testo: nella copia condivisibile
  // si mantengono nome e quantità, evitando di distribuire descrizioni copiate da un manuale.
  const item = (i: InventoryItem): InventoryItem => {
    if (!i.text) return i
    stripped.push(i.id)
    return { ...i, text: '' }
  }
  const feature = (f: HeritageFeature): HeritageFeature => {
    if (!f.source || !f.text) return f
    stripped.push(heritageKey(f))
    return { ...f, text: '' }
  }
  const domainCards = pc.domainCards.map((d) => {
    if (d.card.source !== 'import' || !d.card.text) return d
    stripped.push(d.card.id)
    return { ...d, card: { ...d.card, text: '' } }
  })
  const heritage = pc.heritage && {
    ancestry: { ...pc.heritage.ancestry, features: [feature(pc.heritage.ancestry.features[0]), feature(pc.heritage.ancestry.features[1])] as [HeritageFeature, HeritageFeature] },
    community: { ...pc.heritage.community, feature: feature(pc.heritage.community.feature) },
  }
  // privilegi della Forma Bestiale in corso, se presi dal manuale
  const form = pc.beastform
  const importedForm = !!form && form.formIds.some((id) => id.startsWith('imp')) && form.features.some((f) => f.text)
  if (form && importedForm) stripped.push(...form.formIds)
  return {
    pc: {
      ...pc,
      ...(pc.background ? { background: pc.background.map((entry) => {
        if (entry.source !== 'import' || !entry.question) return entry
        stripped.push(entry.id)
        return { ...entry, question: '', ...(entry.edited ? { edited: undefined } : {}) }
      }) } : {}),
      ...(form && importedForm ? { beastform: { ...form, features: form.features.map((f) => ({ ...f, text: '' })) } } : {}),
      primaryWeapon: weapon(pc.primaryWeapon),
      secondaryWeapon: weapon(pc.secondaryWeapon),
      inventoryWeapons: pc.inventoryWeapons.map((w) => weapon(w)!),
      armor: armor(pc.armor),
      ...(pc.storedArmors ? { storedArmors: pc.storedArmors.map((s) => ({ ...s, armor: armor(s.armor)! })) } : {}),
      items: pc.items.map(item),
      ...(pc.curseEquipment ? { curseEquipment: {
        ...pc.curseEquipment,
        primaryWeapon: weapon(pc.curseEquipment.primaryWeapon),
        secondaryWeapon: weapon(pc.curseEquipment.secondaryWeapon),
        inventoryWeapons: pc.curseEquipment.inventoryWeapons.map((w) => weapon(w)!),
        armor: armor(pc.curseEquipment.armor),
        items: pc.curseEquipment.items.map(item),
        location: t('Luogo da confermare'),
      } } : {}),
      domainCards,
      heritage,
      ...(pc.classState ? { classState: { ...pc.classState, dreadSpells: undefined, frontier: undefined, shotgun: undefined } } : {}),
      ...(pc.effects ? { effects: withoutEntryExitReferences(pc.effects) } : {}),
    },
    stripped,
  }
}

export function buildSheetFile(pcs: PC[], options: SheetOptions, now = new Date()): PcSheetFile {
  const stripped: string[] = []
  const out = pcs.map((original) => {
    let pc = copy(original)
    // Il file della singola scheda non contiene Blob: evita una chiave inutilizzabile su un altro PC.
    pc = { ...pc, portraitKey: undefined }
    if (options.clean) pc = cleanTableState(pc)
    if (pc.shadowCloud && (options.mode === 'shareable' || !options.includeNotes)) {
      pc = { ...pc, shadowCloud: { ...pc.shadowCloud, combatId: null, blockedEnemyIds: [] } }
      stripped.push(t('{name}: riferimenti privati della Nube di Tenebra', { name: pc.name }))
    }
    if (!options.includeNotes) pc = { ...pc, notes: '', hooks: '', background: undefined, ...(pc.effects ? { effects: withoutEntryExitReferences(pc.effects) } : {}), ...(pc.curseEquipment ? { curseEquipment: { ...pc.curseEquipment, location: t('Luogo da confermare') } } : {}) }
    if (options.mode === 'shareable') {
      const result = stripImportedText(pc)
      pc = result.pc
      stripped.push(...result.stripped)
    }
    return pc
  })
  // la classe della casa va con la scheda; nella versione condivisibile senza i testi, come il resto
  const classes = customClasses()
    .filter((c) => out.some((pc) => pc.classId === c.id || pc.multiclass?.classId === c.id))
    .map((c) => (options.mode === 'shareable' ? shareableClass(c) : copy(c)))
  return {
    format: PC_SHEET_FORMAT,
    formatVersion: PC_SHEET_VERSION,
    exportedAt: now.toISOString(),
    storeVersion: STORE_VERSION,
    mode: options.mode,
    stripped: [...new Set(stripped)],
    pcs: out,
    ...(classes.length ? { classes } : {}),
  }
}

/** Classe della casa per la versione condivisibile: valori e nomi, senza i testi dei privilegi */
export function shareableClass(c: CustomClass): CustomClass {
  return {
    ...copy(c),
    hopeFeature: { ...copy(c.hopeFeature), text: '' },
    features: c.features.map((f) => ({ ...copy(f), text: '' })),
    subclasses: c.subclasses.map((x) => ({ ...copy(x), text: '', ...(x.stages ? { stages: Object.fromEntries(Object.entries(x.stages).map(([key, list]) => [key, list.map((f) => ({ ...copy(f), text: '' }))])) } : {}) })),
    notes: '',
  }
}

/** «aria-ventolesta.dhpc.json», «gruppo-3-pg.condivisibile.dhpc.json» */
export function sheetFileName(pcs: Pick<PC, 'name'>[], mode: SheetMode, extension = 'dhpc.json'): string {
  const base = pcs.length === 1 ? nameKey(pcs[0].name).replace(/ /g, '-') || 'personaggio' : `gruppo-${pcs.length}-pg`
  return `${base}${mode === 'shareable' ? '.condivisibile' : ''}.${extension}`
}

export function isSheetFile(raw: unknown): boolean {
  return !!raw && typeof raw === 'object' && (raw as { format?: unknown }).format === PC_SHEET_FORMAT
}

const clampInt = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback

/** Completa i campi mancanti e riporta i numeri entro i limiti del gioco; una stringa spiega lo scarto */
export function sanitizePc(raw: unknown): PC | string {
  if (!raw || typeof raw !== 'object') return t('dati non validi')
  const p = raw as Partial<PC>
  if (typeof p.name !== 'string' || !p.name.trim()) return t('manca il nome')
  if (!isClassId(p.classId)) return t('classe sconosciuta ({v})', { v: String(p.classId) })
  const base = newPc()
  const pc = { ...base, ...p, id: typeof p.id === 'string' && p.id ? p.id : base.id } as PC
  const capacity = effectiveLoadoutMax(pc)
  if (capacity.problem) return capacity.problem
  if (pc.reanimatedLoadoutMax !== undefined && Array.isArray(pc.domainCards) && loadoutCount(pc.domainCards.filter((d) => d?.card)) > capacity.max!) return t('la dotazione supera la capacità del Rianimato')
  if (pc.shadowCloud !== undefined && (!pc.shadowCloud || typeof pc.shadowCloud !== 'object' || Array.isArray(pc.shadowCloud) || typeof pc.shadowCloud.rollId !== 'string' || !pc.shadowCloud.rollId.trim() || typeof pc.shadowCloud.active !== 'boolean' || pc.shadowCloud.combatId !== null && (typeof pc.shadowCloud.combatId !== 'string' || !pc.shadowCloud.combatId.trim()) || !Array.isArray(pc.shadowCloud.blockedEnemyIds) || pc.shadowCloud.blockedEnemyIds.some((id) => typeof id !== 'string' || !id.trim()) || new Set(pc.shadowCloud.blockedEnemyIds).size !== pc.shadowCloud.blockedEnemyIds.length || pc.shadowCloud.combatId === null && pc.shadowCloud.blockedEnemyIds.length > 0)) return t('registrazione della Nube di Tenebra non valida')
  if (p.permanentDeparture !== undefined && (!p.permanentDeparture || p.permanentDeparture.pcId !== pc.id || p.permanentDeparture.kind !== 'umbra' || p.permanentDeparture.permanent !== true)) return t('uscita permanente non valida')
  if (p.witheringBody !== undefined && (!p.witheringBody || p.witheringBody.pcId !== pc.id || p.witheringBody.permanent !== true || !Number.isSafeInteger(p.witheringBody.tokensAtDeath) || p.witheringBody.tokensAtDeath < 1)) return t('registrazione del corpo perduto non valida')
  const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])
  const traits = Object.fromEntries(TRAITS.map((t) => [t.key, clampInt(pc.traits?.[t.key], -5, 8, 0)])) as Record<TraitKey, number>
  const hpMax = clampInt(pc.hpMax, 1, 12, classInfo(pc.classId).hp)
  const stressMax = clampInt(pc.stressMax, 1, 12, base.stressMax)
  return {
    ...pc,
    portraitKey: undefined,
    coreRules: p.coreRules === 'automatic' ? 'automatic' : 'manual',
    multiclass: safeMulticlass(p.multiclass, pc.classId),
    ...(pc.heritage?.ancestry && typeof pc.heritage.ancestry === 'object' && 'featureIndices' in pc.heritage.ancestry ? { heritage: { ...pc.heritage, ancestry: { ...pc.heritage.ancestry, featureIndices: pc.heritage.ancestry.mode === 'mixed' ? safeAncestryFeatureIndices(pc.heritage.ancestry.featureIndices) : undefined } } } : {}),
    ...(p.background !== undefined ? { background: safeBackground(p.background) } : {}),
    traits,
    level: clampInt(pc.level, 1, 10, 1),
    proficiency: clampInt(pc.proficiency, 1, 6, 1),
    hpMax,
    hpMarked: clampInt(pc.hpMarked, 0, hpMax, 0),
    stressMax,
    stressMarked: clampInt(pc.stressMarked, 0, stressMax, 0),
    scars: clampInt(pc.scars, 0, 6, 0),
    hope: clampInt(pc.hope, 0, 6, 2),
    armorMarked: clampInt(pc.armorMarked, 0, 12, 0),
    evasionBonus: clampInt(pc.evasionBonus, -10, 10, 0),
    spotlight: clampInt(pc.spotlight, 0, 99, 0),
    domainCards: list<PC['domainCards'][number]>(pc.domainCards).filter((d) => d && typeof d === 'object').map((d) => { const usage = safeCardUsage(d.usage), mechanic = usage ? undefined : safeDomainMechanic(d.card, d.mechanic); return { ...d, usage, mechanic, ...(usage ? { exhausted: usage.used >= usage.max } : mechanic ? { exhausted: false } : {}), ...(d.permanentVault === true ? { permanentVault: true, inLoadout: false } : loadoutExempt(d) ? { inLoadout: true } : {}) } }),
    ...(pc.pendingDomainChoices ? { pendingDomainChoices: safePendingChoices(pc.pendingDomainChoices) } : {}),
    inventoryWeapons: list(pc.inventoryWeapons),
    ...(pc.storedArmors ? { storedArmors: list<{ armor: Armor; marked: number }>(pc.storedArmors)
      .filter((s) => s && s.armor && typeof s.armor.id === 'string' && typeof s.armor.name === 'string' && Number.isFinite(s.armor.baseScore) && Number.isFinite(s.armor.baseMajor) && Number.isFinite(s.armor.baseSevere))
      .map((s) => ({ armor: { ...s.armor, feature: typeof s.armor.feature === 'string' ? s.armor.feature : '', source: s.armor.source === 'custom' ? 'custom' : 'import' }, marked: clampInt(s.marked, 0, 12, 0) })) } : {}),
    items: list(pc.items),
    experiences: list(pc.experiences),
    conditions: list(pc.conditions),
    ...(pc.effects ? { effects: safeEffects(pc.effects) } : {}),
    ...(pc.resources ? { resources: safeResources(pc.resources) } : {}),
    ...(pc.classState ? { classState: safeClassState(pc.classState) } : {}),
    subclassStage: pc.subclassStage && ['foundation', 'specialization', 'mastery'].includes(pc.subclassStage) ? pc.subclassStage : undefined,
    ...(pc.hf && typeof pc.hf === 'object' && ('shapeshifter' in pc.hf || 'coreTrackBase' in pc.hf) ? { hf: { ...pc.hf, ...('shapeshifter' in pc.hf ? { shapeshifter: safeShapeshifter(pc.hf.shapeshifter) } : {}), ...('coreTrackBase' in pc.hf ? { coreTrackBase: safeCoreTrackBase(pc.hf.coreTrackBase) } : {}) } } : {}),
  }
}

export interface SheetReadResult {
  pcs: PC[]
  /** Classi della casa contenute nel file */
  classes: CustomClass[]
  mode: SheetMode
  stripped: string[]
  warnings: string[]
}

/** Legge un file di schede: forma, versione, migrazione dei PG e limiti dei valori */
export function readSheetFile(raw: unknown): SheetReadResult {
  if (!isSheetFile(raw)) throw new SheetError(t('Non è un file di schede di Cuore della Tavola.'))
  const file = raw as Partial<PcSheetFile>
  if (typeof file.formatVersion !== 'number' || file.formatVersion > PC_SHEET_VERSION) {
    throw new SheetError(t('Il file viene da una versione più recente dell’app: aggiornala e riprova.'))
  }
  if (!Array.isArray(file.pcs) || file.pcs.length === 0) throw new SheetError(t('Il file non contiene personaggi.'))
  const version = typeof file.storeVersion === 'number' ? file.storeVersion : STORE_VERSION
  const migrated = (migrateState({ pcs: file.pcs }, version).pcs as unknown[] | undefined) ?? []
  const warnings: string[] = []
  const pcs: PC[] = []
  migrated.forEach((x, i) => {
    const pc = sanitizePc(x)
    if (typeof pc === 'string') warnings.push(t('Personaggio {i} scartato: {pc}.', { i: i + 1, pc }))
    else pcs.push(pc)
  })
  if (pcs.length === 0) throw new SheetError(t('Nessun personaggio valido nel file.'))
  return {
    pcs,
    classes: Array.isArray(file.classes) ? file.classes.map(sanitizeCustomClass).filter((c): c is CustomClass => !!c) : [],
    mode: file.mode === 'shareable' ? 'shareable' : 'complete',
    stripped: Array.isArray(file.stripped) ? file.stripped.filter((s): s is string => typeof s === 'string') : [],
    warnings,
  }
}

/** Id nuovi per il PG e per ciò che gli appartiene: serve per aggiungerlo come copia */
export function withFreshIds(pc: PC): PC {
  const cardIds = new Map(pc.domainCards.map((d) => [d.id, uid('pcard')]))
  const id = uid('pc')
  return {
    ...pc,
    id,
    ...(pc.permanentDeparture ? { permanentDeparture: { ...pc.permanentDeparture, pcId: id } } : {}),
    ...(pc.witheringBody ? { witheringBody: { ...pc.witheringBody, pcId: id } } : {}),
    ...(pc.classState ? { classState: { ...pc.classState, dreadSpells: copyDreadSpellState(pc.classState.dreadSpells, cardIds), ...(pc.classState.frontier ? { frontier: { ...pc.classState.frontier, lassos: [], pendingDynamite: undefined } } : {}), ...(pc.classState.shotgun ? { shotgun: { ...pc.classState.shotgun, pending: undefined } } : {}) } } : {}),
    ...(pc.hf?.talismanBearerId ? { hf: { ...pc.hf, talismanBearerId: pc.hf.talismanBearerId === pc.id ? id : null } } : {}),
    domainCards: pc.domainCards.map((d) => ({ ...d, id: cardIds.get(d.id)! })),
    ...(pc.effects ? { effects: [...pc.effects.filter((e) => !isDreadStateEffect(e)).map((e) => ({ ...e, id: `${e.id.startsWith(ENTRY_EXIT_PREFIX) ? ENTRY_EXIT_PREFIX : ''}${uid('effect')}`, ...(e.cardId ? { cardId: cardIds.get(e.cardId) } : {}) })), ...remapDreadStateEffects(pc, id, cardIds)] } : {}),
    items: pc.items.map((item) => ({ ...item, id: uid('item') })),
  }
}

export interface SheetConflict {
  sameId: PC | null
  sameName: PC | null
}

export function sheetConflict(pc: PC, party: PC[]): SheetConflict {
  const key = nameKey(pc.name)
  return {
    sameId: party.find((p) => p.id === pc.id) ?? null,
    sameName: party.find((p) => p.id !== pc.id && nameKey(p.name) === key) ?? null,
  }
}

export interface RelinkResult {
  pc: PC
  restored: number
  /** Elementi senza testo che il compendio non ha ritrovato */
  missing: string[]
}

/** Rimette i testi tolti nella versione condivisibile cercandoli nel compendio di chi importa */
export function relinkPc(pc: PC, lib: CompendiumLibrary, stripped: Set<string>): RelinkResult {
  let restored = 0
  const missing: string[] = []
  const weapon = (w: Weapon | null): Weapon | null => {
    if (!w || w.feature || !stripped.has(w.id)) return w
    const found = matchWeapon(lib.weapons, w)
    if (!found) {
      missing.push(w.name)
      return w
    }
    restored++
    return { ...w, feature: found.feature }
  }
  const armor = (a: Armor | null): Armor | null => {
    if (!a || a.feature || !stripped.has(a.id)) return a
    const found = matchArmor(lib.armors, a)
    if (!found) {
      missing.push(a.name)
      return a
    }
    restored++
    return { ...a, feature: found.feature }
  }
  const domainCards = pc.domainCards.map((d) => {
    if (d.card.text || !stripped.has(d.card.id)) return d
    const found = matchCard(lib.domainCards, d.card)
    if (!found) {
      missing.push(d.card.name)
      return d
    }
    restored++
    return { ...d, card: { ...d.card, text: found.text } }
  })
  const heritageFeatures = pc.heritage ? [...pc.heritage.ancestry.features, pc.heritage.community.feature] : []
  for (const f of heritageFeatures) if (!f.text && stripped.has(heritageKey(f))) missing.push(`${f.name} (${f.source})`)
  // Non esiste una provenienza stabile del bottino né un catalogo di oggetti in CompendiumLibrary.
  for (const i of [...pc.items, ...(pc.curseEquipment?.items ?? [])]) if (!i.text && stripped.has(i.id)) missing.push(i.name)
  return {
    pc: {
      ...pc,
      primaryWeapon: weapon(pc.primaryWeapon),
      secondaryWeapon: weapon(pc.secondaryWeapon),
      inventoryWeapons: pc.inventoryWeapons.map((w) => weapon(w)!),
      armor: armor(pc.armor),
      ...(pc.storedArmors ? { storedArmors: pc.storedArmors.map((s) => ({ ...s, armor: armor(s.armor)! })) } : {}),
      ...(pc.curseEquipment ? { curseEquipment: {
        ...pc.curseEquipment,
        primaryWeapon: weapon(pc.curseEquipment.primaryWeapon),
        secondaryWeapon: weapon(pc.curseEquipment.secondaryWeapon),
        inventoryWeapons: pc.curseEquipment.inventoryWeapons.map((w) => weapon(w)!),
        armor: armor(pc.curseEquipment.armor),
      } } : {}),
      domainCards,
    },
    restored,
    missing,
  }
}
