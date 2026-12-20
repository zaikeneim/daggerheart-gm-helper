import type { BuiltinClassId, ClassId, CustomClass, CustomClassId, TraitKey } from '../types.ts'
import { CLASS_IDS, CLASSES, type ClassInfo } from './constants.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Classi del manuale più quelle della casa. Le regole sono funzioni pure che ricevono solo il PG:
 * le classi della casa arrivano qui dallo store (`setCustomClasses`), così `classInfo` le trova ovunque.
 */
let custom: CustomClass[] = []

export function setCustomClasses(list: CustomClass[]): void {
  custom = list
}

export function customClasses(): CustomClass[] {
  return custom
}

export function isCustomClassId(id: unknown): id is CustomClassId {
  return typeof id === 'string' && id.startsWith('custom-') && id.length > 'custom-'.length
}

export function isBuiltinClassId(id: unknown): id is BuiltinClassId {
  return typeof id === 'string' && id in CLASSES
}

/** Una classe valida per una scheda: del manuale o con l'identificativo di una classe della casa */
export function isClassId(id: unknown): id is ClassId {
  return isBuiltinClassId(id) || isCustomClassId(id)
}

export function customClassOf(id: ClassId, list: CustomClass[] = custom): CustomClass | undefined {
  return isCustomClassId(id) ? list.find((c) => c.id === id) : undefined
}

export function customClassInfo(c: CustomClass): ClassInfo {
  return {
    id: c.id,
    name: c.name.trim() || t('Classe senza nome'),
    nameEn: c.origin.trim() || t('della casa'),
    domains: c.domains,
    evasion: c.evasion,
    hp: c.hp,
    hopeFeature: c.hopeFeature.name.trim() || '—',
    subclasses: c.subclasses.map((s) => s.name.trim()).filter(Boolean),
    custom: true,
  }
}

/** Valori di riserva per un PG la cui classe della casa non c'è in questo browser */
function missingClass(id: ClassId): ClassInfo {
  return { id, name: t('Classe della casa mancante'), nameEn: t('da ricreare nel Compendio'), domains: ['', ''], evasion: 10, hp: 6, hopeFeature: '—', subclasses: [], custom: true }
}

export function classInfo(id: ClassId): ClassInfo {
  if (isBuiltinClassId(id)) return CLASSES[id]
  const c = customClassOf(id)
  return c ? customClassInfo(c) : missingClass(id)
}

/** Tutte le classi da proporre: prima quelle del manuale, poi quelle della casa */
export function allClassIds(list: CustomClass[] = custom): ClassId[] {
  return [...CLASS_IDS, ...list.map((c) => c.id)]
}

/** Tratto da incantatore della sottoclasse di una classe della casa, se definito */
export function customSpellcast(id: ClassId, subclass: string): TraitKey | '' {
  return customClassOf(id)?.subclasses.find((s) => s.name.trim() === subclass)?.spellcast ?? ''
}

export function newCustomClassId(): CustomClassId {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/** Una classe nuova: valori medi del manuale, da cambiare */
export function newCustomClass(from?: ClassInfo): CustomClass {
  return {
    id: newCustomClassId(),
    name: from ? t('{name} (variante)', { name: from.name }) : '',
    origin: t('Della casa'),
    domains: from ? [from.domains[0], from.domains[1]] : ['', ''],
    evasion: from?.evasion ?? 10,
    hp: from?.hp ?? 6,
    hopeFeature: { name: from?.hopeFeature ?? '', text: '' },
    features: [{ name: '', text: '' }],
    subclasses: (from?.subclasses ?? ['', '']).map((name) => ({ name, spellcast: '' as const, text: '' })),
    notes: '',
  }
}

/** Cosa manca o non torna in una classe della casa; vuoto se è pronta */
export function customClassProblems(c: CustomClass): string[] {
  const out: string[] = []
  if (!c.name.trim()) out.push(t('Manca il nome.'))
  if (!c.domains[0] || !c.domains[1]) out.push(t('Scegli due domini.'))
  else if (c.domains[0] === c.domains[1]) out.push(t('I due domini devono essere diversi.'))
  if (c.evasion < 6 || c.evasion > 14) out.push(t('Evasione fuori dai valori del manuale (9–12).'))
  if (c.hp < 3 || c.hp > 9) out.push(t('PF fuori dai valori del manuale (5–7).'))
  if (!c.subclasses.some((s) => s.name.trim())) out.push(t('Serve almeno una sottoclasse.'))
  return out
}

/** Riporta una classe letta da un file (scheda o backup) a una forma valida; null se non è una classe */
export function sanitizeCustomClass(raw: unknown): CustomClass | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Partial<CustomClass>
  if (!isCustomClassId(c.id) || typeof c.name !== 'string') return null
  const text = (x: unknown) => (typeof x === 'string' ? x : '')
  const num = (x: unknown, min: number, max: number, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : fallback)
  const feature = (raw: unknown) => {
    const x = raw as Partial<CustomClass['features'][number]> | null
    const cost = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 100 ? n : 0
    return { ...(typeof x?.id === 'string' && x.id.length > 0 ? { id: x.id.slice(0, 160) } : {}), name: text(x?.name), text: text(x?.text), ...(x?.costs && typeof x.costs === 'object' ? { costs: { hope: cost(x.costs.hope), stress: cost(x.costs.stress), armor: cost(x.costs.armor), ...(x.costs.resources && typeof x.costs.resources === 'object' ? { resources: Object.fromEntries(Object.entries(x.costs.resources).filter(([key, n]) => key.length <= 160 && cost(n) > 0).map(([key, n]) => [key, cost(n)])) } : {}) } } : {}), ...(Number.isSafeInteger(x?.uses) && x!.uses! >= 1 && x!.uses! <= 100 ? { uses: x!.uses } : {}), ...(x?.refresh && ['manual', 'scene', 'rest', 'longRest', 'session'].includes(x.refresh) ? { refresh: x.refresh } : {}) }
  }
  const traits: (TraitKey | '')[] = ['', 'agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']
  const domains = Array.isArray(c.domains) ? c.domains : []
  return {
    id: c.id,
    name: c.name,
    origin: text(c.origin),
    domains: [text(domains[0]), text(domains[1])],
    evasion: num(c.evasion, 0, 20, 10),
    hp: num(c.hp, 1, 12, 6),
    hopeFeature: feature(c.hopeFeature),
    features: Array.isArray(c.features) ? c.features.map(feature) : [],
    subclasses: Array.isArray(c.subclasses)
      ? c.subclasses.map((s) => {
          const x = s as Partial<CustomClass['subclasses'][number]>
          return { name: text(x?.name), spellcast: traits.includes(x?.spellcast as TraitKey) ? (x!.spellcast as TraitKey | '') : '', text: text(x?.text), ...(x?.stages && typeof x.stages === 'object' ? { stages: Object.fromEntries((['foundation', 'specialization', 'mastery'] as const).flatMap((stage) => Array.isArray(x.stages?.[stage]) ? [[stage, x.stages[stage]!.slice(0, 30).map(feature)]] : [])) } : {}) }
        })
      : [],
    notes: text(c.notes),
    ...(c.backgroundQuestions !== undefined ? { backgroundQuestions: Array.isArray(c.backgroundQuestions) ? c.backgroundQuestions.filter((q): q is string => typeof q === 'string').map((q) => q.trim()).filter(Boolean) : [] } : {}),
  }
}

/** Unisce classi in arrivo (da una scheda o da un backup) a quelle del browser: quelle già presenti restano come sono */
export function mergeCustomClasses(local: CustomClass[], incoming: CustomClass[]): CustomClass[] {
  const known = new Set(local.map((c) => c.id))
  return [...local, ...incoming.filter((c) => !known.has(c.id))]
}
