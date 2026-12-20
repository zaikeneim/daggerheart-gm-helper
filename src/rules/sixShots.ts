import { cursedActionProblem } from './pcAction.ts'
import type { Campaign, PC, PcResource, Weapon } from '../types.ts'
import type { Rng } from './dice.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { resourcesOf, spendPcCosts } from './effects.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { t } from '../i18n/i18n.ts'

export const sixShotsAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['colossus-of-the-drylands']
export const sixShotsResourceId = (weaponId: string) => `colossus:six-shots:${weaponId}`

function equippedSixShotsWeapon(pc: PC, weaponId: string): { weapon?: Weapon; problem?: string } {
  const weapon = pc.primaryWeapon
  if (typeof weaponId !== 'string' || !weaponId.trim() || !weapon || weapon.id !== weaponId || weapon.category !== 'primary' || weapon.burden !== 1 || pc.secondaryWeapon?.id === weaponId) return { problem: t('Sei Colpi richiede un’arma primaria a una mano, equipaggiata con un identificatore univoco.') }
  return { weapon }
}

/** Una normale arma senza collegamento esplicito conserva il proprio comportamento. */
export function sixShotsStatus(pc: PC, campaign: Campaign, weaponId: string): { resource?: PcResource; problem?: string } {
  if (!sixShotsAvailable(campaign)) return {}
  const id = sixShotsResourceId(weaponId), matches = resourcesOf(pc).filter((r) => r?.id === id)
  if (!matches.length) return {}
  const equipped = equippedSixShotsWeapon(pc, weaponId)
  if (equipped.problem) return { problem: equipped.problem }
  const resource = matches[0]
  if (matches.length !== 1 || resource.source !== 'Sei Colpi' || resource.max !== 6 || resource.refresh !== 'manual' || !Number.isSafeInteger(resource.current) || resource.current < 0 || resource.current > 6) return { problem: t('Riserva Sei Colpi non valida: verifica duplicati, munizioni 0–6 e recupero manuale.') }
  return { resource }
}

export function initializeSixShots(pc: PC, campaign: Campaign, weaponId: string, current: number): { pc?: PC; note?: string; problem?: string } {
  if (!sixShotsAvailable(campaign)) return { problem: t('Sei Colpi richiede il modello Il Colosso delle Terre Aride.') }
  const equipped = equippedSixShotsWeapon(pc, weaponId)
  if (!equipped.weapon) return { problem: equipped.problem }
  if (!Number.isSafeInteger(current) || current < 0 || current > 6) return { problem: t('Indica da 0 a 6 munizioni rimaste.') }
  if (pc.resources !== undefined && !Array.isArray(pc.resources)) return { problem: t('Elenco delle risorse non valido: verifica la scheda prima di collegare Sei Colpi.') }
  const status = sixShotsStatus(pc, campaign, weaponId)
  if (status.problem) return { problem: status.problem }
  if (status.resource) return { problem: t('Sei Colpi è già collegato a quest’arma: non reinizializzare le munizioni.') }
  const resource: PcResource = { id: sixShotsResourceId(weaponId), name: t('Munizioni · {name}', { name: equipped.weapon.name }), source: 'Sei Colpi', current, max: 6, refresh: 'manual' }
  return { pc: { ...pc, resources: [...resourcesOf(pc), resource] }, note: t('{name}: Sei Colpi collegato a {name2}, {current}/6 munizioni rimaste. Nessun recupero automatico ai riposi.', { name: pc.name, name2: equipped.weapon.name, current }) }
}

export function spendSixShots(pc: PC, campaign: Campaign, weaponId: string): { pc?: PC; spent?: number; problem?: string } {
  const status = sixShotsStatus(pc, campaign, weaponId)
  if (status.problem) return { problem: status.problem }
  if (!status.resource) return { pc, spent: 0 }
  if (pc.beastform) return { problem: t('Sei Colpi: l’arma non è disponibile in Forma Bestiale.') }
  if (status.resource.current === 0) return { problem: t('Sei Colpi: munizioni esaurite. Ricarica prima dell’attacco.') }
  return { pc: { ...pc, resources: resourcesOf(pc).map((r) => r.id === status.resource!.id ? { ...r, current: r.current - 1 } : r) }, spent: 1 }
}

/** La ricarica costa uno Stress e recupera tutte le munizioni spese, senza tirare prima dei controlli. */
export function reloadSixShots(pc: PC, campaign: Campaign, weaponId: string, rng: Rng = Math.random): { pc?: PC; note?: string; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!sixShotsAvailable(campaign)) return { problem: t('Sei Colpi richiede il modello Il Colosso delle Terre Aride.') }
  const equipped = equippedSixShotsWeapon(pc, weaponId)
  if (!equipped.weapon) return { problem: equipped.problem }
  const status = sixShotsStatus(pc, campaign, weaponId)
  if (status.problem) return { problem: status.problem }
  if (!status.resource) return { problem: t('Collega esplicitamente Sei Colpi all’arma prima di ricaricare.') }
  if (pc.beastform) return { problem: t('Sei Colpi: l’arma non è disponibile in Forma Bestiale.') }
  if (pc.dead || pc.unconscious || !Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax) return { problem: t('Il PG non è disponibile per ricaricare.') }
  if (status.resource.current === 6) return { problem: t('Sei Colpi: tutte le munizioni sono già disponibili.') }
  const payment = spendPcCosts(pc, { stress: 1 }, 0)
  if (!payment.pc) return { problem: payment.problem }
  const fury = !!pc.hf?.wolfForm && payment.pc.stressMarked > pc.stressMarked && payment.pc.stressMarked === payment.pc.stressMax
  const prepared = prepareFuryBonus(payment.pc, campaign, fury)
  if (prepared.problem) return { problem: prepared.problem }
  let next = { ...payment.pc, resources: resourcesOf(payment.pc).map((r) => r.id === status.resource!.id ? { ...r, current: 6 } : r) }
  let note = t('{name}: Sei Colpi, recuperate {part} munizioni di {name2} (6/6); segnato 1 Stress.', { name: pc.name, part: 6 - status.resource.current, name2: equipped.weapon.name })
  if (fury) {
    note += ` ${rollFuryDamage(next, prepared.bonus, rng).note}`
    next = { ...next, hf: { ...next.hf, wolfForm: false } }
  }
  return { pc: next, note }
}
