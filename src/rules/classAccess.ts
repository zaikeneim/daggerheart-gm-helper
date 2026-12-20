import type { ClassId, PC, TraitKey } from '../types.ts'
import { SUBCLASS_EN_TO_IT } from './constants.ts'
import { classInfo, customSpellcast, isClassId } from './classes.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { t } from '../i18n/i18n.ts'

export type ClassAccess = Pick<PC, 'classId' | 'multiclass'>
export const hasClass = (pc: ClassAccess, id: ClassId): boolean => pc.classId === id || pc.multiclass?.classId === id
export const subclassOf = (pc: ClassAccess & Pick<PC, 'subclass'>, id: ClassId): string => {
  const sub = (pc.classId === id ? pc.subclass : pc.multiclass?.classId === id ? pc.multiclass.subclass : '').trim()
  return canonicalHopeFearName(Object.entries(SUBCLASS_EN_TO_IT).find(([en, it]) => en.toLowerCase() === sub.toLowerCase() || it.toLowerCase() === sub.toLowerCase())?.[1] ?? sub, 'subclass')
}

/** Ranger con la sottoclasse Ferale (nome italiano o inglese) */
export const isBeastbound = (pc: Pick<PC, 'classId' | 'subclass' | 'multiclass'>) => subclassOf(pc, 'ranger') === 'Ferale'
export function subclassSpellcast(id: ClassId, subclass: string): TraitKey | '' {
  const core: Partial<Record<ClassId, TraitKey>> = { bard: 'presence', druid: 'instinct', ranger: 'agility', rogue: 'finesse', seraph: 'strength', sorcerer: 'instinct', wizard: 'knowledge' }
  const sub = canonicalHopeFearName(subclass, 'subclass')
  if (id === 'warlock') return 'presence'
  if (id === 'assassin') return sub === 'Gilda dei Carnefici' ? 'agility' : sub === 'Gilda degli Avvelenatori' ? 'knowledge' : ''
  if (id === 'witch') return sub === 'Strega Liminale' ? 'knowledge' : sub === 'Strega Lunare' ? 'instinct' : ''
  return core[id] ?? customSpellcast(id, subclass)
}
export function spellcastChoices(pc: Pick<PC, 'spellcastTrait' | 'multiclass'>): TraitKey[] {
  return [...new Set([pc.multiclass?.originalSpellcastTrait ?? pc.spellcastTrait, pc.multiclass?.spellcastTrait].filter((t): t is TraitKey => !!t))]
}
export function multiclassDomains(pc: Pick<PC, 'classId'>, id: ClassId): string[] {
  return classInfo(id).domains.filter((d) => d && !classInfo(pc.classId).domains.includes(d))
}
export interface MulticlassChoice { classId: ClassId; domain: string; subclass?: string; spellcastTrait?: TraitKey | '' }
export function newMulticlassChoice(pc: Pick<PC, 'spellcastTrait' | 'multiclass'>, classId: ClassId): MulticlassChoice {
  const subclass = classInfo(classId).subclasses[0] ?? ''
  return { classId, domain: '', subclass, spellcastTrait: (pc.multiclass?.originalSpellcastTrait ?? pc.spellcastTrait) || subclassSpellcast(classId, subclass) }
}
export function multiclassProblems(pc: PC, choice: MulticlassChoice | undefined, level = pc.level): string[] {
  if (!choice || !isClassId(choice.classId)) return [t('Scegli la classe e il dominio della multiclasse.')]
  const out: string[] = []
  if (level < 5) out.push(t('La multiclasse è disponibile dal livello 5.'))
  if (choice.classId === pc.classId) out.push(t('La seconda classe deve essere diversa dalla primaria.'))
  if (classInfo(pc.classId).domains.includes(choice.domain)) out.push(t('Il dominio è già noto: scegline uno nuovo.'))
  else if (!multiclassDomains(pc, choice.classId).includes(choice.domain)) out.push(t('Scegli un dominio della nuova classe.'))
  if (!choice.subclass || !classInfo(choice.classId).subclasses.includes(choice.subclass)) out.push(t('Scegli la sottoclasse base della nuova classe.'))
  const secondary = subclassSpellcast(choice.classId, choice.subclass ?? '')
  const allowed = [pc.multiclass?.originalSpellcastTrait ?? pc.spellcastTrait, secondary].filter(Boolean)
  if (choice.spellcastTrait && !allowed.includes(choice.spellcastTrait)) out.push(t('Il tratto da incantatore deve provenire da una delle due sottoclassi.'))
  return out
}
export function safeMulticlass(value: unknown, primary: ClassId): PC['multiclass'] {
  if (!value || typeof value !== 'object') return undefined
  const v = value as Partial<NonNullable<PC['multiclass']>>
  if (!isClassId(v.classId) || v.classId === primary || typeof v.subclass !== 'string') return undefined
  const traits = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge', '']
  const spellcastTrait = traits.includes(v.spellcastTrait ?? '') ? v.spellcastTrait ?? '' : ''
  return { classId: v.classId, subclass: v.subclass.slice(0, 120), spellcastTrait, ...(v.originalSpellcastTrait !== undefined && traits.includes(v.originalSpellcastTrait) ? { originalSpellcastTrait: v.originalSpellcastTrait } : {}) }
}
