import type { Combat, PC } from '../types.ts'
import { COLOSSAL_STRENGTH, colossusHas, FOLLOW_UP, holdBySlam, SLAM, SWAT_BUGS } from './colossusFeatures.ts'
import { attackEvasion, companionDefenseAvailable, focusDefenseAvailable, scorpionDefenseAvailable } from './attackDefenseMath.ts'
import { resolveAdversaryAction, type AdversaryActionRequest, type AdversaryActionResult } from './adversaryActions.ts'
import { parseDice, rollD20, type D20Result, type Rng } from './dice.ts'
import { hasMark } from './hopeFear.ts'
import { applyShadowBlight } from './shadowBlight.ts'
import { applyUmbraHatred } from './umbraHatred.ts'
import { defensiveAttackAdvantage, defensiveStanceAvailable } from './defensiveStance.ts'
import { colossusOccupant } from './colossusSpace.ts'
import { summonAttackTargets, type SummonAttackTarget } from './summonTargets.ts'
import { coreCardEvent } from './coreCardActions.ts'
import { consumeWitchCircle, hfEnemyAttackDisadvantage, settleHfEnemyAttack } from './witchWarlock.ts'
import { t } from '../i18n/i18n.ts'

export interface AdversaryAttackRequest extends AdversaryActionRequest {
  targets: string[]; advantage: -1 | 0 | 1; experienceIndex: number
  damage: string; confirmedTargets: boolean; tableRolls?: number[]
  focusDefenses?: Record<string, boolean>
  scorpionDefenses?: Record<string, boolean>
  companionEngagedTargets?: string[]
  /** Il GM conferma caratteristica e regione o fonte piagata per questo attacco. */
  shadowBlight?: boolean
  /** Il GM conferma modello L’Era di Umbra e attaccante Toccato dall’Umbra. */
  umbraTouched?: boolean
  /** Portata effettiva confermata per questo attacco, anche magico o di reazione. */
  melee?: boolean
  /** L'attaccante segna uno Stress in più per ignorare Difensiva contro il singolo bersaglio. */
  ignoreDefensiveStress?: boolean
  /** Solo una caratteristica che consente espressamente di colpire chi occupa il segmento. */
  colossusOccupantTargets?: boolean
  /** Schiacciare gli Insetti: reazione contro un attaccante volante, +1d20 al danno se colpisce. */
  swatBugs?: boolean
}
export interface AdversaryAttackResult extends AdversaryActionResult {
  roll?: D20Result; targets?: { id: string; name: string; evasion: number; hit: boolean }[]
  damage?: string; boost?: number; count?: number
  scorpionDefenses?: Record<string, boolean>
  effectiveAdvantage?: -1 | 0 | 1
  defensiveStress?: number
  /** Schede cambiate dall'attacco (gettoni del Cerchio di Potere per i bersagli mancati). */
  pcs?: PC[]
  dissolvedSummons?: { id: string; name: string }[]
}
/** Un tiro condiviso confrontato con ciascuna Evasione; i costi precedono il dado, ma non la validazione. */
export function prepareAdversaryAttack(combat: Combat, pcs: PC[], fear: number, id: string, request: AdversaryAttackRequest, rng: Rng = Math.random): AdversaryAttackResult {
  const actor = combat.adversaries.find((a) => a.id === id)
  if (!actor) return { problem: t('Avversario non disponibile.') }
  if (request.mode === 'passive') return { problem: t('Un attacco non è una caratteristica passiva.') }
  if (request.shadowBlight !== undefined && typeof request.shadowBlight !== 'boolean') return { problem: t('Conferma del contesto piagato non valida.') }
  if (request.umbraTouched !== undefined && typeof request.umbraTouched !== 'boolean') return { problem: t('Conferma di Toccato dall’Umbra non valida.') }
  if (request.melee !== undefined && typeof request.melee !== 'boolean') return { problem: t('Conferma della Mischia non valida per Difensiva.') }
  if (request.ignoreDefensiveStress !== undefined && typeof request.ignoreDefensiveStress !== 'boolean') return { problem: t('Scelta dello Stress per Difensiva non valida.') }
  if (!Number.isSafeInteger(request.stress ?? 0) || (request.stress ?? 0) < 0) return { problem: t('Costi non validi.') }
  const summons = summonAttackTargets(pcs)
  if (request.targets.some((key) => pcs.filter((p) => p.id === key && !p.dead).length + summons.filter((s) => s.id === key).length !== 1)) return { problem: t('Bersaglio non disponibile o identità ambigua.') }
  const selected = request.targets.map((key) => pcs.find((p) => p.id === key && !p.dead) ?? summons.find((s) => s.id === key))
  if (!selected.length || selected.some((p) => !p) || new Set(request.targets).size !== selected.length || (selected.length > 1 && !request.confirmedTargets)) return { problem: t('Conferma bersagli multipli e portata della caratteristica.') }
  const targets = selected.filter((p): p is PC => !!p && !('kind' in p))
  const constructs = selected.filter((p): p is SummonAttackTarget => !!p && 'kind' in p && p.kind === 'construct')
  const familiars = selected.filter((p): p is SummonAttackTarget => !!p && 'kind' in p && p.kind === 'naturalFamiliar')
  if (request.colossusOccupantTargets !== undefined && typeof request.colossusOccupantTargets !== 'boolean') return { problem: t('Conferma dei bersagli sul segmento non valida.') }
  const occupants = request.targets.some((pcId) => [id, ...(request.groupIds ?? [])].some((segmentId) => colossusOccupant(combat, segmentId, pcId)))
  const explicitFeature = actor.template.features.some((f) => f.name === request.featureName && f.kind !== 'Passive')
  if (occupants && !(request.colossusOccupantTargets && explicitFeature)) return { problem: t('Un segmento non può scegliere chi lo occupa come bersaglio dell’attacco base. Seleziona una caratteristica che lo consenta espressamente e confermane il testo.') }
  if (Object.entries(request.focusDefenses ?? {}).some(([key, value]) => typeof value !== 'boolean' || !targets.some((p) => p.id === key) || (value && !focusDefenseAvailable(targets.find((p) => p?.id === key)!, id)))) return { problem: t('Focus difensivo non disponibile per questo bersaglio.') }
  if (Object.entries(request.scorpionDefenses ?? {}).some(([key, value]) => typeof value !== 'boolean' || !targets.some((p) => p.id === key) || (value && !scorpionDefenseAvailable(targets.find((p) => p?.id === key)!, actor)))) return { problem: t('Posa dello Scorpione non disponibile per questo bersaglio.') }
  if (new Set(request.companionEngagedTargets).size !== (request.companionEngagedTargets?.length ?? 0) || request.companionEngagedTargets?.some((key) => !targets.some((p) => p.id === key) || !companionDefenseAvailable(targets.find((p) => p?.id === key)!))) return { problem: t('Conferma un compagno disponibile in Mischia con l’attaccante.') }
  if (![-1, 0, 1].includes(request.advantage) || !Number.isInteger(request.experienceIndex) || request.experienceIndex < -1) return { problem: t('Modificatori dell’attacco non validi.') }
  const defensive = request.melee === true && targets.some((p) => defensiveStanceAvailable(p!))
  if (defensive && selected.length > 1) return { problem: t('Difensiva richiede una risoluzione assistita per bersagli multipli: risolvi i tiri al tavolo.') }
  if (request.ignoreDefensiveStress && !defensive) return { problem: t('Difensiva non disponibile: lo Stress aggiuntivo richiede un singolo bersaglio in Mischia con la posa attiva.') }
  if (request.ignoreDefensiveStress && (request.groupIds?.length ?? 0) > 1) return { problem: t('Difensiva: per ignorare la posa con un Attacco in Massa, risolvi lo Stress di ogni attaccante al tavolo.') }
  const defensiveStress = Number(request.ignoreDefensiveStress === true)
  // Invocazione Straziante: svantaggio al prossimo attacco dichiarato, che si compensa con un eventuale vantaggio
  const baseAdvantage = selected.length === 1 && targets.length === 1 ? defensiveAttackAdvantage(targets[0]!, request.advantage, request.melee === true, request.ignoreDefensiveStress) : request.advantage
  const effectiveAdvantage = Math.max(-1, baseAdvantage - hfEnemyAttackDisadvantage(actor)) as -1 | 0 | 1
  const experience = request.experienceIndex >= 0 ? actor.template.experiences[request.experienceIndex] : undefined
  if (request.experienceIndex >= 0 && !experience) return { problem: t('Esperienza non disponibile.') }
  const expr = parseDice(request.damage)
  if (!expr || request.damage.length > 80 || expr.dice.some((d) => Math.abs(d.count) > 100 || d.sides > 1000)) return { problem: t('Espressione di danno non valida: nessun costo pagato.') }
  const group = (request.groupIds?.length ?? 0) > 0
  if (group && (selected.length !== 1 || expr.dice.length > 0 || expr.modifier < 0)) return { problem: t('Attacco in Massa: un bersaglio e danno fisso per gregario, indicato dalla caratteristica.') }
  const die = hasMark(actor, 'drained') ? 12 : 20
  if ((targets.length || constructs.length) && request.tableRolls && (request.tableRolls.length !== (effectiveAdvantage === 0 ? 1 : 2) || request.tableRolls.some((n) => !Number.isInteger(n) || n < 1 || n > die))) return { problem: t('Inserisci {effectiveAdvantage} d{die} validi.', { effectiveAdvantage: effectiveAdvantage === 0 ? t('un valore') : t('due valori'), die }) }
  const swat = request.swatBugs === true && colossusHas(combat, id, SWAT_BUGS)
  if (request.swatBugs && !swat) return { problem: t('Schiacciare gli Insetti richiede un colosso con questa reazione.') }
  const paid = resolveAdversaryAction(combat, fear, id, { ...request, stress: (request.stress ?? 0) + defensiveStress, fear: (request.fear ?? 0) + Number(!!experience) + Number(group) })
  if (!paid.combat) return { problem: paid.problem }
  const eventId = `enemy-attack:${id}:${crypto.randomUUID()}`
  const targeted = familiars.reduce((all, summon) => coreCardEvent(all, { kind: 'damage', ownerId: summon.ownerId, targetId: summon.id, targeted: true, amount: 0, eventId }), pcs)
  const dissolvedSummons = familiars.map(({ id, name }) => ({ id, name }))
  if (!targets.length && !constructs.length) return { ...paid, pcs: targeted, targets: [], dissolvedSummons, note: `${paid.note}; ${familiars.map((s) => t('{name} si dissolve al bersagliamento', { name: s.name })).join('; ')}` }
  let dieIndex = 0
  const r = applyUmbraHatred(applyShadowBlight(rollD20({ modifier: actor.template.atk + (experience?.bonus ?? 0), advantage: effectiveAdvantage, extraDice: actor.template.atkDice, die }, () => request.tableRolls && dieIndex < request.tableRolls.length ? (request.tableRolls[dieIndex++] - 0.5) / die : rng()), request.shadowBlight === true), request.umbraTouched === true)
  const scorpionDefenses = Object.fromEntries(targets.map((p) => [p!.id, (request.scorpionDefenses?.[p!.id] ?? p!.coreRules === 'automatic') && scorpionDefenseAvailable(p!, actor)]))
  const results = targets.map((p) => { const defense = attackEvasion(p!, id, { focus: request.focusDefenses?.[p!.id], companion: request.companionEngagedTargets?.includes(p!.id), scorpion: scorpionDefenses[p!.id], enemy: actor }); return { id: p!.id, name: p!.name, evasion: defense.evasion, hit: r.crit || r.total >= defense.evasion } })
  results.push(...constructs.map((s) => ({ id: s.id, name: s.name, evasion: s.evasion!, hit: r.crit || r.total >= s.evasion! })))
  const count = group ? request.groupIds!.length : 1, boost = combat.damageBoost ?? 0
  const damage = (group ? String((expr.modifier + boost) * count) : boost ? `${request.damage}+${boost}` : request.damage) + (swat ? '+1d20' : '')
  const hit = results.some((p) => p.hit)
  // Colossi: Forza Colossale dà Paura sull'attacco fallito; Schianto trattiene i colpiti; Di Seguito consente un altro attacco
  const colossal = !hit && colossusHas(combat, id, COLOSSAL_STRENGTH)
  const slam = !!request.featureName && SLAM.test(request.featureName.trim()) && actor.template.features.some((f) => f.name === request.featureName && SLAM.test(f.name.trim()))
  const followUp = hit && actor.template.features.some((f) => FOLLOW_UP.test(f.name.trim()))
  const colossusNotes = [colossal && t('Forza Colossale: attacco fallito, +1 Paura'), slam && hit && t('Schianto: i colpiti restano Trattenuti finché questo braccio non subisce un danno Maggiore'), swat && hit && t('Schiacciare gli Insetti: il bersaglio è scaraventato a terra'), followUp && t('Di Seguito: può attaccare subito un altro bersaglio che non ha attaccato in questo turno del GM')].filter(Boolean)
  // Invocazione Straziante si consuma su questo attacco; fallito, l'avversario segna 1 Stress
  const settledCombat = settleHfEnemyAttack(paid.combat, id, hit)
  const held = slam && hit ? targeted.map((p) => results.some((t) => t.id === p.id && t.hit) ? holdBySlam(p, actor) : p) : targeted
  const circled = consumeWitchCircle(held, results.filter((p) => !p.hit).map((p) => p.id), `enemy-attack:${id}:${crypto.randomUUID()}`, 'evade')
  return { ...paid, combat: settledCombat, ...(colossal ? { fear: Math.min(12, paid.fear! + 1) } : {}), ...(circled !== pcs ? { pcs: circled } : {}), roll: { ...r, success: hit }, targets: results, dissolvedSummons, damage, boost, count, scorpionDefenses, effectiveAdvantage, defensiveStress, ...(defensive || colossusNotes.length || familiars.length ? { note: [paid.note, defensive && t('Difensiva: {defensiveStress}', { defensiveStress: defensiveStress ? t('ignorata segnando 1 Stress aggiuntivo') : t('svantaggio in Mischia combinato con gli altri modificatori') }), ...colossusNotes, ...familiars.map((s) => t('{name} si dissolve al bersagliamento', { name: s.name }))].filter(Boolean).join(' · ') } : {}) }
}
