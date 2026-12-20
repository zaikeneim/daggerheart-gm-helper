import type { PC, PcExpansion } from '../types.ts'
import { currentAncestryKey, hasAncestryFeature, shapeshifterMask } from './heritage.ts'
import { subclassStage } from './leveling.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { t } from '../i18n/i18n.ts'

/** Solo bonus espliciti del core: mai interpretazione automatica di testo libero. */
export function coreTrackBonuses(pc: PC): { hp: number; stress: number } {
  return {
    hp: (hasAncestryFeature(pc, 'Gigante', 0) ? 1 : 0) + (subclassOf(pc, 'wizard') === 'Scuola della Guerra' ? 1 : 0),
    stress: (hasAncestryFeature(pc, 'Umano', 0) ? 1 : 0) + (subclassOf(pc, 'guardian') === 'Vendicatore' ? 1 : 0),
  }
}

export function coreThresholdBonus(pc: PC): number {
  if (pc.coreRules !== 'automatic' || subclassOf(pc, 'guardian') !== 'Valoroso') return 0
  return { foundation: 1, specialization: 3, mastery: 6 }[pc.classId === 'guardian' ? subclassStage(pc) : 'foundation']
}

export function corePhysicalDamageBonus(pc: PC): number {
  return pc.coreRules === 'automatic' && hasClass(pc, 'warrior') ? pc.level : 0
}

export const ignoresBurden = (pc: Pick<PC, 'classId' | 'multiclass'>) => hasClass(pc, 'warrior')

export type CoreTrackBase = NonNullable<PcExpansion['coreTrackBase']>
export type CoreTrack = keyof CoreTrackBase
const validTrackBaseValue = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER - 12

/** Nessun ripiego silenzioso su valori non rappresentabili o su un oggetto incompleto. */
export function safeCoreTrackBase(raw: unknown): CoreTrackBase | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const base = raw as Partial<CoreTrackBase>
  return validTrackBaseValue(base.hp) && validTrackBaseValue(base.stress) ? { hp: base.hp, stress: base.stress } : undefined
}

/** Un massimo già saturo non rivela quale fosse la base prima del limite: la indica il GM. */
export function planCoreTrackBase(pc: PC, reference: CoreTrackBase, supplied: Partial<CoreTrackBase> = {}): { base?: CoreTrackBase; requiredNumericBase?: CoreTrack[]; problem?: string } {
  const stored = safeCoreTrackBase(pc.hf?.coreTrackBase)
  if (stored) return { base: stored }
  const base: CoreTrackBase = { hp: 0, stress: 0 }, requiredNumericBase: CoreTrack[] = []
  for (const track of ['hp', 'stress'] as const) {
    if (track in supplied) {
      if (!validTrackBaseValue(supplied[track])) return { problem: t('La base dei massimi deve essere un numero intero rappresentabile.') }
      base[track] = supplied[track]
    } else if (pc[track === 'hp' ? 'hpMax' : 'stressMax'] === 12 && reference[track] > 0) requiredNumericBase.push(track)
    else base[track] = pc[track === 'hp' ? 'hpMax' : 'stressMax'] - reference[track]
  }
  return requiredNumericBase.length ? { requiredNumericBase, problem: t('Il limite di 12 nasconde la base precedente: indica il massimo senza bonus core per le tracce richieste.') } : { base }
}

/** Massimi già comprensivi dei bonus: applica solo la differenza quando cambia l'identità. */
export interface CoreIdentityOptions {
  /** Solo la mossa di riposo può cambiare una Maschera già configurata. */
  allowShapeshifterChange?: boolean
  /** Conferma iniziale sui massimi storici; mai dedotta dall'assenza della Maschera. */
  shapeshifterBaseline?: 'legacy' | 'alreadyAdjusted'
}

export function coreIdentityPatch(pc: PC, patch: Partial<PC>, options: CoreIdentityOptions = {}): Partial<PC> {
  const next = { ...pc, ...patch }
  const activeBefore = pc.hf?.transformation === 'shapeshifter', activeAfter = next.hf?.transformation === 'shapeshifter'
  const maskBefore = shapeshifterMask(pc), maskAfter = shapeshifterMask(next)
  const keyChanged = currentAncestryKey(pc) !== currentAncestryKey(next)
  const maskChanged = JSON.stringify(pc.hf?.shapeshifter) !== JSON.stringify(next.hf?.shapeshifter)
  if (activeAfter) {
    if (!maskAfter && (!activeBefore || keyChanged || maskChanged)) return {}
    if (activeBefore && maskBefore && maskAfter && (keyChanged || maskBefore.feature !== maskAfter.feature) && !options.allowShapeshifterChange) return {}
    if (activeBefore && !maskBefore && maskAfter && pc.coreRules === 'automatic' && !options.shapeshifterBaseline) return {}
  }
  if (pc.coreRules !== 'automatic' || next.coreRules !== 'automatic') {
    const editedMax = ('hpMax' in patch && patch.hpMax !== pc.hpMax) || ('stressMax' in patch && patch.stressMax !== pc.stressMax)
    const editedIdentity = keyChanged || pc.classId !== next.classId || pc.subclass !== next.subclass || JSON.stringify(pc.multiclass) !== JSON.stringify(next.multiclass) || pc.hf?.transformation !== next.hf?.transformation || maskBefore?.feature !== maskAfter?.feature
    if (next.hf && 'coreTrackBase' in next.hf && (editedMax || editedIdentity)) {
      const hf = { ...next.hf }
      delete hf.coreTrackBase
      return { ...patch, hf }
    }
    return patch
  }
  const hfIdentityChanged = activeBefore !== activeAfter || (activeAfter && maskChanged)
  const identityChanged = ['classId', 'subclass', 'ancestry', 'heritage', 'multiclass'].some((key) => key in patch) || hfIdentityChanged
  const hpMaxChanged = 'hpMax' in patch && patch.hpMax !== pc.hpMax
  const stressMaxChanged = 'stressMax' in patch && patch.stressMax !== pc.stressMax
  const maxChanged = hpMaxChanged || stressMaxChanged
  const baseChanged = JSON.stringify(pc.hf?.coreTrackBase) !== JSON.stringify(next.hf?.coreTrackBase)
  if (!identityChanged && !maxChanged && !baseChanged) return patch
  // Vecchi massimi senza Maschera: il bonus precedente era quello dell'origine intera.
  // Lo si riconcilia solo dopo la scelta esplicita; riserve e identità non pertinenti lo conservano.
  const before = coreTrackBonuses(activeBefore && !maskBefore ? { ...pc, hf: { ...pc.hf, transformation: null } } : pc)
  const after = coreTrackBonuses(activeAfter && !maskAfter ? { ...next, hf: { ...next.hf, transformation: null } } : next)
  const oldBase = safeCoreTrackBase(pc.hf?.coreTrackBase), nextBase = safeCoreTrackBase(next.hf?.coreTrackBase)
  const numericChanged = before.hp !== after.hp || before.stress !== after.stress
  if (oldBase || nextBase || ((activeBefore || activeAfter) && (numericChanged || maxChanged || (activeAfter && maskAfter && hfIdentityChanged)))) {
    const reference = activeBefore && !maskBefore && activeAfter && maskAfter && options.shapeshifterBaseline === 'alreadyAdjusted' ? after : before
    const base = nextBase ?? oldBase ?? planCoreTrackBase(pc, reference).base
    if (!base) return {}
    const declared = { ...base }
    if (hpMaxChanged) {
      if (!Number.isSafeInteger(patch.hpMax)) return {}
      declared.hp = patch.hpMax! - before.hp
    }
    if (stressMaxChanged) {
      if (!Number.isSafeInteger(patch.stressMax)) return {}
      declared.stress = patch.stressMax! - before.stress
    }
    const hpMax = Math.max(1, Math.min(12, declared.hp + after.hp)), stressMax = Math.max(1, Math.min(12, declared.stress + after.stress))
    return { ...patch, hf: { ...next.hf, coreTrackBase: declared }, hpMax, stressMax, hpMarked: Math.min(patch.hpMarked ?? pc.hpMarked, hpMax), stressMarked: Math.min(patch.stressMarked ?? pc.stressMarked, stressMax) }
  }
  if (!identityChanged) return patch
  const hpMax = Math.max(1, Math.min(12, (patch.hpMax ?? pc.hpMax) + after.hp - before.hp))
  const stressMax = Math.max(1, Math.min(12, (patch.stressMax ?? pc.stressMax) + after.stress - before.stress))
  return { ...patch, hpMax, stressMax, hpMarked: Math.min(patch.hpMarked ?? pc.hpMarked, hpMax), stressMarked: Math.min(patch.stressMarked ?? pc.stressMarked, stressMax) }
}
