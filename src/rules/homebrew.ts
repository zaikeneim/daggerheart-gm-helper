import type { Campaign } from '../types.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import type { ClassFeatureText, CustomClass, DomainCard, PC, SubclassStageId } from '../types.ts'
import { SUBCLASS_STAGES, SUBCLASS_STAGE_LABEL, subclassStage } from './leveling.ts'
import { spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface HomebrewDomain { id: string; name: string; description: string }
export interface HomebrewPackageMeta { id: string; version: string; author: string; playtest: boolean; notes: string; dependencies: { id: string; minVersion: string }[] }
export interface HomebrewLibrary { domains: HomebrewDomain[]; packages: HomebrewPackageMeta[] }
export const EMPTY_HOMEBREW: HomebrewLibrary = { domains: [], packages: [] }
export interface HomebrewPower { id: string; feature: ClassFeatureText; source: string; active: boolean; stage?: SubclassStageId; hope?: boolean }
export function homebrewPowers(pc: PC, classes: CustomClass[]): HomebrewPower[] {
  const powers: HomebrewPower[] = []
  for (const c of classes.filter((c) => c.id === pc.classId || c.id === pc.multiclass?.classId)) {
    const primary = c.id === pc.classId, sub = c.subclasses.find((s) => s.name === (primary ? pc.subclass : pc.multiclass?.subclass))
    if (primary && (c.hopeFeature.name || c.hopeFeature.text)) powers.push({ id: `hb:${c.id}:${c.hopeFeature.id ?? 'hope'}`, feature: c.hopeFeature, source: c.name, active: true, hope: true })
    c.features.forEach((f, i) => { if (f.name || f.text) powers.push({ id: `hb:${c.id}:${f.id ?? `class:${i}`}`, feature: f, source: c.name, active: true }) })
    for (const stage of SUBCLASS_STAGES) (sub?.stages?.[stage] ?? []).forEach((f, i) => {
      if (f.name || f.text) powers.push({ id: `hb:${c.id}:${f.id ?? `${c.subclasses.indexOf(sub!)}:${stage}:${i}`}`, feature: f, source: `${c.name} · ${sub!.name} · ${SUBCLASS_STAGE_LABEL[stage]}`, active: SUBCLASS_STAGES.indexOf(stage) <= SUBCLASS_STAGES.indexOf(primary ? subclassStage(pc) : 'foundation'), stage })
    })
  }
  return powers
}
export function applyHomebrewPower(pc: PC, classes: CustomClass[], id: string, confirmed: boolean, rng: () => number = Math.random, campaign?: Campaign): { pc?: PC; note?: string; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  const power = homebrewPowers(pc, classes).find((p) => p.id === id), f = power?.feature
  if (!confirmed || !power?.active || !f || pc.dead || pc.unconscious) return { problem: t('Privilegio non acquisito, personaggio non disponibile o momento non confermato.') }
  if ((f.uses !== undefined && (!Number.isSafeInteger(f.uses) || f.uses < 1 || f.uses > 100)) || (f.refresh && !['manual', 'scene', 'rest', 'longRest', 'session'].includes(f.refresh))) return { problem: t('Configurazione degli utilizzi non valida.') }
  const old = pc.resources?.find((r) => r.id === id), left = f.uses === undefined ? Infinity : Math.max(0, f.uses - (old ? old.max - old.current : 0))
  if (!left) return { problem: t('Utilizzi esauriti: attendi la ricarica dichiarata.') }
  const resources = f.uses === undefined ? pc.resources : [...(pc.resources ?? []).filter((r) => r.id !== id), { id, name: f.name || t('Privilegio homebrew'), source: power.source, max: f.uses, current: left, refresh: f.refresh ?? 'manual' }]
  const paid = spendPcCosts({ ...pc, resources }, { ...f.costs, ...(power.hope ? { hope: f.costs?.hope ?? 3 } : {}), ...(f.uses !== undefined ? { resources: { ...f.costs?.resources, [id]: 1 } } : {}) }, pcStats(pc).armorScore)
  if (!paid.pc) return { problem: paid.problem }
  const scars = prepareFuryBonus(paid.pc, campaign, !!pc.hf?.wolfForm && paid.pc.stressMarked > pc.stressMarked && paid.pc.stressMarked === paid.pc.stressMax)
  if (scars.problem) return { problem: scars.problem }
  let next = paid.pc, note = t('{name}: {name2}, costi e uso pagati; risolvi il testo al tavolo', { name: pc.name, name2: f.name || t('Privilegio homebrew') })
  if (next.hf?.wolfForm && next.stressMarked > pc.stressMarked && next.stressMarked === next.stressMax) { note += `; ${rollFuryDamage(next, scars.bonus, rng).note}`; next = { ...next, hf: { ...next.hf, wolfForm: false } } }
  return { pc: next, note }
}
/** Promemoria di revisione, non un certificato di bilanciamento. */
export function homebrewHints(classes: CustomClass[], domains: HomebrewDomain[], cards: DomainCard[]): string[] {
  const out: string[] = []
  for (const c of classes) {
    if (c.evasion < 9 || c.evasion > 12 || c.hp < 5 || c.hp > 7) out.push(t('{name}: valori iniziali fuori dai riferimenti comuni; prova il carico difensivo al tavolo.', { name: c.name }))
    for (const s of c.subclasses) for (const stage of SUBCLASS_STAGES) if (!(s.stages?.[stage]?.length)) out.push(t('{name} / {name2}: {SUBCLASS_STAGE_LABEL} non strutturata; il testo precedente resta consultabile.', { name: c.name, name2: s.name, SUBCLASS_STAGE_LABEL: SUBCLASS_STAGE_LABEL[stage] }))
  }
  for (const d of domains) {
    const levels = new Set(cards.filter((c) => c.domain === d.name).map((c) => c.level))
    const missing = Array.from({ length: 10 }, (_, i) => i + 1).filter((i) => !levels.has(i))
    if (missing.length) out.push(t('{name}: nessuna carta ai livelli {v}; verifica la progressione e i costi durante il playtest.', { name: d.name, v: missing.join(', ') }))
  }
  return out
}
