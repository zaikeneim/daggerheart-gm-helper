import type { AdversaryTemplate, CustomClass, DomainCard } from '../types.ts'
import { EMPTY_HOMEBREW, type HomebrewDomain, type HomebrewLibrary, type HomebrewPackageMeta } from '../rules/homebrew.ts'
import { sanitizeCustomClass } from '../rules/classes.ts'
import { ADVERSARY_TYPE_INFO } from '../rules/constants.ts'

export interface HomebrewPackage extends HomebrewPackageMeta {
  format: 'cuore-della-tavola/homebrew'
  schemaVersion: 1
  domains: HomebrewDomain[]
  classes: CustomClass[]
  cards: DomainCard[]
  /** Avversari homebrew, senza ritratti (assente nei pacchetti precedenti) */
  adversaries?: AdversaryTemplate[]
}
export const HOME_BREW_FORMAT = 'cuore-della-tavola/homebrew'
const version = (v: unknown): v is string => typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v)
const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 100_000
const int = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max

/** Solo i campi di un blocco statistiche, con valori sensati: niente ritratti né campi sconosciuti */
function packAdversary(raw: unknown): AdversaryTemplate | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  const optionalInt = (v: unknown, min: number, max: number) => v === undefined || int(v, min, max)
  const threshold = (v: unknown) => v === null || int(v, 1, 999)
  if (a.source !== 'custom' || a.homebrew !== true || typeof a.id !== 'string' || !a.id || a.id.length > 160 || a.id.startsWith('imp')) return null
  if (!text(a.name) || !a.name.trim() || !int(a.tier, 1, 4) || typeof a.type !== 'string' || !(a.type in ADVERSARY_TYPE_INFO)) return null
  if (!int(a.difficulty, 0, 99) || !threshold(a.major) || !threshold(a.severe) || !int(a.hp, 1, 999) || !int(a.stress, 0, 99) || !int(a.atk, -20, 30)) return null
  if (![a.description, a.motives, a.attackName, a.range, a.damage, a.damageType].every(text) || (a.atkDice !== undefined && !text(a.atkDice)) || (a.hordeDamage !== undefined && !text(a.hordeDamage))) return null
  if (!optionalInt(a.hordePerHp, 1, 999) || !optionalInt(a.minionThreshold, 1, 999) || !optionalInt(a.activationLimit, 1, 20) || (a.slow !== undefined && typeof a.slow !== 'boolean')) return null
  const experiences = Array.isArray(a.experiences) && a.experiences.length <= 30 ? a.experiences : null
  const features = Array.isArray(a.features) && a.features.length <= 40 ? a.features : null
  if (!experiences || experiences.some((e) => !e || !text(e.name) || !int(e.bonus, -20, 20))) return null
  if (!features || features.some((f) => !f || !text(f.name) || !text(f.text) || !['Passive', 'Action', 'Reaction'].includes(f.kind) || !optionalInt(f.fearCost, 0, 20) || !optionalInt(f.stressCost, 0, 20))) return null
  const out: AdversaryTemplate = {
    id: a.id, name: a.name, tier: a.tier as AdversaryTemplate['tier'], type: a.type as AdversaryTemplate['type'], description: a.description as string, motives: a.motives as string,
    difficulty: a.difficulty, major: a.major as number | null, severe: a.severe as number | null, hp: a.hp, stress: a.stress, atk: a.atk,
    attackName: a.attackName as string, range: a.range as string, damage: a.damage as string, damageType: a.damageType as string,
    experiences: experiences.map((e) => ({ name: e.name, bonus: e.bonus })),
    features: features.map((f) => ({ name: f.name, kind: f.kind, text: f.text, ...(f.fearCost ? { fearCost: f.fearCost } : {}), ...(f.stressCost ? { stressCost: f.stressCost } : {}) })),
    source: 'custom', homebrew: true,
  }
  for (const key of ['atkDice', 'hordeDamage', 'hordePerHp', 'minionThreshold', 'activationLimit', 'slow'] as const) if (a[key] !== undefined) Object.assign(out, { [key]: a[key] })
  return out
}

/** Avversari homebrew pronti per un pacchetto: i ritratti restano nel browser */
export function adversariesForPackage(list: AdversaryTemplate[]): AdversaryTemplate[] {
  return list.filter((a) => a.source === 'custom' && a.homebrew === true).map((a) => packAdversary(a)).filter((a): a is AdversaryTemplate => !!a)
}
export function readHomebrewPackage(json: string): { pack?: HomebrewPackage; problem?: string } {
  try {
    if (json.length > 2_000_000) return { problem: 'Pacchetto troppo grande (massimo 2 MB di testo).' }
    const p = JSON.parse(json) as HomebrewPackage
    if (!p || p.format !== HOME_BREW_FORMAT || p.schemaVersion !== 1 || typeof p.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(p.id) || !version(p.version) || !text(p.author) || !text(p.notes) || typeof p.playtest !== 'boolean') return { problem: 'Formato o metadati del pacchetto non validi.' }
    if (![p.domains, p.classes, p.cards, p.dependencies, p.adversaries ?? []].every((a) => Array.isArray(a) && a.length <= 300)) return { problem: 'Raccolte del pacchetto non valide (massimo 300 voci ciascuna).' }
    if (p.dependencies.some((d) => !d || typeof d.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(d.id) || !version(d.minVersion) || d.id === p.id)) return { problem: 'Dipendenza non valida o circolare su sé stessa.' }
    if (p.domains.some((d) => !d || typeof d.id !== 'string' || !d.id.startsWith('custom-domain-') || !text(d.name) || !d.name.trim() || !text(d.description))) return { problem: 'Definizione di dominio non valida.' }
    const badFeature = (f: unknown): boolean => {
      if (!f || typeof f !== 'object') return true
      const x = f as Record<string, unknown>, integer = (n: unknown, min = 0) => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= 100
      if (!text(x.name) || !text(x.text) || (x.uses !== undefined && (!integer(x.uses, 1) || typeof x.id !== 'string' || !x.id || x.id.length > 160)) || (x.refresh !== undefined && !['manual', 'scene', 'rest', 'longRest', 'session'].includes(String(x.refresh)))) return true
      if (x.costs !== undefined) {
        if (!x.costs || typeof x.costs !== 'object' || Array.isArray(x.costs)) return true
        for (const [key, n] of Object.entries(x.costs)) {
          if (['hope', 'stress', 'armor'].includes(key)) { if (!integer(n)) return true }
          else if (key === 'resources') { if (!n || typeof n !== 'object' || Array.isArray(n) || Object.entries(n).some(([id, value]) => !id || id.length > 160 || !integer(value))) return true }
          else return true
        }
      }
      return false
    }
    if (p.classes.some((c) => !c || badFeature(c.hopeFeature) || !Array.isArray(c.features) || c.features.some(badFeature) || !Array.isArray(c.subclasses) || c.subclasses.some((s) => s.stages && Object.entries(s.stages).some(([key, features]) => !['foundation', 'specialization', 'mastery'].includes(key) || !Array.isArray(features) || features.length > 30 || features.some(badFeature))))) return { problem: 'Costi, utilizzi o stadi non validi: non vengono trasformati in capacità gratuite.' }
    const classes = p.classes.map(sanitizeCustomClass)
    if (classes.some((c) => !c)) return { problem: 'Il pacchetto contiene una classe non personalizzata o non valida.' }
    if (classes.some((c) => { const ids = [c!.hopeFeature, ...c!.features, ...c!.subclasses.flatMap((s) => Object.values(s.stages ?? {}).flat())].map((f) => f.id).filter(Boolean); return new Set(ids).size !== ids.length })) return { problem: 'Due privilegi della stessa classe non possono condividere accidentalmente lo stesso identificativo.' }
    if (p.cards.some((c) => !c || c.source !== 'custom' || typeof c.id !== 'string' || c.id.startsWith('imp') || !text(c.name) || !c.name.trim() || !text(c.domain) || !c.domain.trim() || !text(c.text) || !Number.isInteger(c.level) || c.level < 1 || c.level > 10 || !Number.isInteger(c.recallCost) || c.recallCost < 0 || c.recallCost > 99 || !['Ability', 'Spell', 'Grimoire'].includes(c.type))) return { problem: 'Sono ammesse solo carte originali con valori validi, non contenuti importati dai libri.' }
    const adversaries = (p.adversaries ?? []).map(packAdversary)
    if (adversaries.some((a) => !a)) return { problem: 'Sono ammessi solo avversari homebrew con valori validi, non blocchi importati dai libri.' }
    for (const list of [p.domains, p.classes, p.cards, p.dependencies, p.adversaries ?? []]) if (new Set(list.map((x) => x.id)).size !== list.length) return { problem: 'Identificatori duplicati nel pacchetto.' }
    // le immagini restano nel browser che le ha importate: un pacchetto non può puntare a file dell'archivio
    const cards = p.cards.map((card) => {
      const copy = { ...card }
      delete copy.image
      return copy
    })
    const pack: HomebrewPackage = { ...p, classes: classes.filter((c): c is CustomClass => !!c), cards }
    if (p.adversaries !== undefined) pack.adversaries = adversaries as AdversaryTemplate[]
    return { pack }
  } catch { return { problem: 'JSON non valido: nessun contenuto importato.' } }
}
/** Pacchetto installato: gli identificativi già presenti si aggiornano, il resto della libreria resta */
export function mergeHomebrewPackage(
  state: { homebrew?: HomebrewLibrary; customClasses: CustomClass[]; domainCards: DomainCard[]; adversaries?: AdversaryTemplate[] },
  pack: HomebrewPackage,
): { homebrew: HomebrewLibrary; customClasses: CustomClass[]; domainCards: DomainCard[]; adversaries?: AdversaryTemplate[] } {
  const incoming = pack.adversaries ?? []
  // il ritratto locale di un avversario già presente resta: il pacchetto non porta immagini
  const adversaries = state.adversaries && incoming.length
    ? [...state.adversaries.filter((a) => !incoming.some((x) => x.id === a.id)), ...incoming.map((x) => ({ ...x, portraitKey: state.adversaries!.find((a) => a.id === x.id)?.portraitKey }))]
    : undefined
  const local = state.homebrew ?? EMPTY_HOMEBREW
  const meta: HomebrewPackageMeta = { id: pack.id, version: pack.version, author: pack.author, notes: pack.notes, playtest: pack.playtest, dependencies: pack.dependencies }
  return {
    homebrew: { domains: [...local.domains.filter((d) => !pack.domains.some((x) => x.id === d.id)), ...pack.domains], packages: [...local.packages.filter((p) => p.id !== pack.id), meta] },
    customClasses: [...state.customClasses.filter((c) => !pack.classes.some((x) => x.id === c.id)), ...pack.classes],
    domainCards: [...state.domainCards.filter((c) => !pack.cards.some((x) => x.id === c.id)), ...pack.cards],
    ...(adversaries ? { adversaries } : {}),
  }
}

export function homebrewDependencies(pack: HomebrewPackage, installed: HomebrewLibrary['packages']): string[] {
  const older = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if (x[i] < y[i]) return true; if (x[i] > y[i]) return false }; return false }
  return pack.dependencies.filter((d) => { const local = installed.find((p) => p.id === d.id); return !local || older(local.version, d.minVersion) }).map((d) => `${d.id} ≥ ${d.minVersion}`)
}
