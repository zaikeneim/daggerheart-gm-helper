import type { Campaign, Combat, PC } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import type { DualityResult } from './dice.ts'
import { pcStats } from './equipment.ts'
import { effectiveDifficulty } from './hopeFear.ts'
import { pcsInPlay } from './party.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export type ShotgunTargetInput = { kind: 'pc' | 'enemy'; id: string }
export interface ShotgunTarget extends ShotgunTargetInput { label: string; difficulty: number }
export interface ShotgunPlan { ownerId: string; combatId: string; weaponId: string; targets: ShotgunTarget[] }
export const shotgunAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['colossus-of-the-drylands']
const validHp = (max: number, marked: number, lastAllowed = false) => Number.isSafeInteger(max) && max > 0 && Number.isSafeInteger(marked) && marked >= 0 && (lastAllowed ? marked <= max : marked < max)
const validId = (id: unknown): id is string => typeof id === 'string' && !!id.trim()
const targetKey = (target: ShotgunTargetInput) => `${target.kind}:${target.id}`

/**
 * Cartucce bersaglia tutte le creature davanti al tiratore entro Prossima, alleati compresi.
 * La conferma del GM dichiara sia la geometria sia la completezza dell'elenco: non si deducono posizioni.
 */
export function prepareShotgun(pc: PC, campaign: Campaign, weaponId: string, combat: Combat | null, selection: ShotgunTargetInput[], confirmedGeometry: boolean, pcs: PC[] = []): { plan?: ShotgunPlan; problem?: string } {
  if (!shotgunAvailable(campaign)) return { problem: t('Cartucce richiede il modello Il Colosso delle Terre Aride.') }
  const weapon = pc.primaryWeapon
  if (!validId(weaponId) || !weapon || weapon.id !== weaponId || weapon.category !== 'primary' || weapon.burden !== 2 || pc.secondaryWeapon?.id === weaponId || pc.inventoryWeapons?.some((w) => w.id === weaponId)) return { problem: t('Cartucce richiede una primaria a due mani equipaggiata con un identificatore univoco.') }
  if (pc.dead || pc.unconscious || !validHp(pc.hpMax, pc.hpMarked) || pc.beastform) return { problem: t('Il tiratore deve essere disponibile e usare l’arma fuori dalla Forma Bestiale.') }
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!combat || !validId(combat.id) || !Array.isArray(combat.adversaries) || confirmedGeometry !== true) return { problem: t('Conferma tutte le creature davanti al tiratore entro distanza Prossima, inclusi gli alleati.') }
  if (!Array.isArray(selection) || !selection.length || Array.from(selection).some((target) => !target || !['pc', 'enemy'].includes(target.kind) || !validId(target.id)) || new Set(selection.map(targetKey)).size !== selection.length) return { problem: t('Scegli tutte le creature nell’area di Cartucce una sola volta, distinguendo PG e avversari.') }
  const targets: ShotgunTarget[] = [], party = pcsInPlay(pcs, campaign)
  for (const selected of selection) {
    if (selected.kind === 'pc') {
      const matches = pcs.filter((p) => p.id === selected.id), target = matches[0]
      if (matches.length !== 1 || target.id === pc.id || target.dead || !party.some((p) => p.id === target.id) || !validHp(target.hpMax, target.hpMarked, true)) return { problem: t('Un PG nell’area di Cartucce non è identificabile nel gruppo attivo; il tiratore non può bersagliare se stesso.') }
      const difficulty = pcStats(target).evasion
      if (!Number.isSafeInteger(difficulty) || difficulty < 0) return { problem: t('Elusione del PG bersaglio non valida.') }
      targets.push({ ...selected, label: target.name, difficulty })
    } else {
      const matches = combat.adversaries.filter((a) => a.id === selected.id), target = matches[0]
      if (matches.length !== 1 || target.defeated || !validHp(target.template.hp, target.hpMarked) || target.marks !== undefined && (!Array.isArray(target.marks) || Array.from(target.marks).some((mark) => !mark || typeof mark !== 'object' || Array.isArray(mark)))) return { problem: t('Un avversario nell’area di Cartucce non è disponibile o ha dati incoerenti.') }
      const difficulty = effectiveDifficulty(target)
      if (!Number.isSafeInteger(difficulty) || difficulty < 1) return { problem: t('Difficoltà dell’avversario bersaglio non valida.') }
      targets.push({ ...selected, label: target.label, difficulty })
    }
  }
  return { plan: { ownerId: pc.id, combatId: combat.id, weaponId, targets } }
}

/** Un unico tiro azione confrontato con ogni difesa; danni, protezioni e risorse restano al flusso comune. */
export function evaluateShotgunAttack(plan: ShotgunPlan, roll: Pick<DualityResult, 'total' | 'crit'>): { targets?: (ShotgunTarget & { hit: boolean })[]; problem?: string } {
  if (!plan || !validId(plan.ownerId) || !validId(plan.combatId) || !validId(plan.weaponId) || !Array.isArray(plan.targets) || !plan.targets.length || Array.from(plan.targets).some((target) => !target || !['pc', 'enemy'].includes(target.kind) || !validId(target.id) || !Number.isSafeInteger(target.difficulty) || target.difficulty < (target.kind === 'pc' ? 0 : 1)) || new Set(plan.targets.map(targetKey)).size !== plan.targets.length || !roll || !Number.isSafeInteger(roll.total) || typeof roll.crit !== 'boolean') return { problem: t('Piano o risultato di Cartucce non valido.') }
  return { targets: plan.targets.map((target) => ({ ...target, hit: roll.crit || roll.total >= target.difficulty })) }
}
