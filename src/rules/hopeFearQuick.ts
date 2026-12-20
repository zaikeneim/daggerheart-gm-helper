import type { Campaign } from '../types.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import type { MartialStanceId, PC, PcCosts, PcResource } from '../types.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { tierOfLevel } from './constants.ts'
import { spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { rollDie, type Rng } from './dice.ts'
import { hfOf, hopeFearStage, isMartialArtist, refocus, spellcastValue, STANCE_BY_ID } from './hopeFear.ts'
import { hfPoolPatch, hfPoolValue } from './hopeFearPools.ts'
import { grantEntryExitInfo } from './entryExit.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export type HfQuickKind = 'refocus' | 'toxins' | 'mantle' | 'phase-roll' | 'phase-shift' | 'ghost-pass' | 'communion' | 'entry-exit'
export const HF_QUICK_NAMES: Record<HfQuickKind, string> = { refocus: t('Ritrovare la concentrazione'), toxins: t('Composti Tossici'), mantle: t('Mantello del Patrono'), 'phase-roll': t('Fasi Lunari · inizio sessione'), 'phase-shift': t('Fasi Lunari · avanza'), 'ghost-pass': t('Effimero · attraversare'), communion: t('Comunione'), 'entry-exit': t('Entra & Esci') }
export type HfQuickRequest = { kind: HfQuickKind; confirmed: boolean; values?: number[]; label?: string } | { kind: 'stance'; confirmed: boolean; stance: MartialStanceId | null; payment?: 'focus' | 'stress' }
export const hfUses = (pc: PC, key: string) => pc.resources?.find((r) => r.id === `hf:${key}`)?.current ?? 1
const recordQuickUse = (pc: PC, key: string, name: string, refresh: PcResource['refresh']): PC => ({ ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== `hf:${key}`), { id: `hf:${key}`, name, source: 'Hope & Fear', current: 0, max: 1, refresh }] })

export function martialStanceLimit(pc: PC): number {
  const acquired = pc.classId === 'brawler' ? 1 : pc.advancements?.find((a) => a.id === 'multiclass')?.level ?? pc.level
  return 2 + Math.max(0, pc.level - acquired)
}
export function learnMartialStance(pc: PC, id: MartialStanceId, learn: boolean): { pc?: PC; problem?: string } {
  const h = hfOf(pc), stance = STANCE_BY_ID[id]
  if (!isMartialArtist(pc) || !stance) return { problem: t('Posa non disponibile.') }
  if (!learn) return { pc: { ...pc, hf: { ...h, stances: h.stances.filter((s) => s !== id), activeStance: h.activeStance === id ? null : h.activeStance } } }
  if (h.stances.includes(id)) return { pc }
  if (stance.tier > tierOfLevel(pc.level) || h.stances.length >= martialStanceLimit(pc)) return { problem: t('Rango o numero massimo di pose superato.') }
  if (stance.tier > 1 && h.stances.filter((s) => STANCE_BY_ID[s]?.tier === 1).length < 2) return { problem: t('Scegli prima le due pose iniziali di rango 1.') }
  return { pc: { ...pc, hf: { ...h, stances: [...h.stances, id] } } }
}

/** Valida disponibilità, costo volontario e ricarica prima di qualsiasi dado. */
export function resolveHfQuick(pc: PC, request: HfQuickRequest, rng: Rng = Math.random, makeId: () => string = () => crypto.randomUUID(), campaign?: Campaign): { pc?: PC; note?: string; rolls?: number[]; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (!request.confirmed || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax) return fail(t('Conferma i presupposti con un personaggio in grado di agire.'))
  const blocked = cursedActionProblem(pc)
  if (blocked && !(request.kind === 'stance' && request.stance === null)) return fail(blocked)
  const hf = hfOf(pc), kind = request.kind, lunar = subclassOf(pc, 'witch') === 'Strega Lunare' && hopeFearStage(pc, 'witch') === 'mastery'
  let costs: PcCosts = {}, refresh: PcResource['refresh'] | undefined, favor = 0, focus = 0
  if (kind === 'refocus') { if (!isMartialArtist(pc)) return fail(t('Serve la sottoclasse Artista Marziale.')); refresh = 'rest' }
  if (kind === 'toxins') { if (subclassOf(pc, 'assassin') !== 'Gilda degli Avvelenatori') return fail(t('Serve la Gilda degli Avvelenatori.')); if (hfPoolValue(pc, 'toxins') > Number.MAX_SAFE_INTEGER - 5) return fail(t('La riserva supera la precisione numerica disponibile: verifica il contatore.')); costs = { stress: 1 } }
  if (kind === 'mantle') { if (subclassOf(pc, 'warlock') !== "Patto dell'Infinito" || hf.mantle) return fail(t('Mantello non disponibile o già attivo.')); favor = 1 }
  if (kind === 'phase-roll' || kind === 'phase-shift') {
    if (!lunar) return fail(t('Serve la Maestria della Strega Lunare.'))
    if (kind === 'phase-shift' && (!Number.isInteger(hf.lunarPhase) || hf.lunarPhase! < 1 || hf.lunarPhase! > 6)) return fail(t('Determina prima la fase della sessione.'))
    costs = kind === 'phase-shift' ? { hope: 1 } : {}; refresh = kind === 'phase-shift' ? 'rest' : 'session'
  }
  if (kind === 'ghost-pass') { if (hf.transformation !== 'ghost') return fail(t('Serve la trasformazione Fantasma.')); costs = { stress: 2 } }
  if (kind === 'communion') { if (!hasClass(pc, 'witch') || spellcastValue(pc) <= 0) return fail(t('Comunione richiede la Strega e un tratto da incantatore positivo.')); refresh = 'longRest' }
  if (kind === 'entry-exit') { if (!hasClass(pc, 'assassin')) return fail(t('Entra & Esci richiede l’Assassino, anche dalla multiclasse.')); if (request.label !== undefined && (typeof request.label !== 'string' || request.label.length > 80)) return fail(t('Usa un riferimento privato di massimo 80 caratteri.')); costs = { hope: 1 } }
  if (kind === 'stance') {
    if (!isMartialArtist(pc) || (request.stance && (!hf.stances.includes(request.stance) || !STANCE_BY_ID[request.stance] || STANCE_BY_ID[request.stance].tier > tierOfLevel(pc.level)))) return fail(t('Scegli una posa conosciuta del tuo rango o inferiore.'))
    if (request.stance === hf.activeStance) return fail(t('La posa è già attiva.'))
    if (request.stance) {
      if (request.payment === 'stress') { if (hopeFearStage(pc, 'brawler') !== 'mastery') return fail(t('Seguire la Corrente richiede la Maestria.')); costs = { stress: 1 } }
      else focus = 1
    }
  }
  if (refresh && hfUses(pc, kind) < 1) return fail(t('Utilizzo esaurito: attendi la ricarica pertinente.'))
  if ((favor && hf.favor < favor) || (focus && hf.focus < focus)) return fail(favor ? t('Favore insufficiente.') : t('Focus insufficiente.'))
  const values = 'values' in request ? request.values : undefined
  const count = kind === 'refocus' ? Math.max(0, pcStats(pc).traits.instinct) : kind === 'communion' ? spellcastValue(pc) : kind === 'toxins' || kind === 'phase-roll' ? 1 : 0
  const sides = kind === 'toxins' ? 4 : 6
  if (values && (values.length !== count || values.some((v) => !Number.isInteger(v) || v < 1 || v > sides))) return fail(t('Servono {count} risultati validi di d{sides}, senza rilanci automatici.', { count, sides }))
  const payment = spendPcCosts(pc, costs, pcStats(pc).armorScore)
  if (!payment.pc) return fail(payment.problem)
  const scars = prepareFuryBonus(payment.pc, campaign, !!hf.wolfForm && (costs.stress ?? 0) > 0 && payment.pc.stressMarked === payment.pc.stressMax)
  if (scars.problem) return fail(scars.problem)
  let next = payment.pc
  const patch = { ...hf, favor: hf.favor - favor, focus: hf.focus - focus }
  let rolls: number[] = [], text = kind === 'stance' ? request.stance ? t('posa {name}', { name: STANCE_BY_ID[request.stance].name }) : t('abbandona la posa') : HF_QUICK_NAMES[kind]
  if (kind === 'refocus') { const result = values ? { rolls: values, focus: Math.max(0, ...values) } : refocus(count, rng); patch.focus = result.focus; rolls = result.rolls; text += t(': [{v}], Focus {focus}', { v: rolls.join(', '), focus: patch.focus }) }
  if (kind === 'toxins') { const n = values?.[0] ?? rollDie(4, rng); rolls = [n]; const total = hfPoolValue(pc, 'toxins') + n + 1; Object.assign(patch, hfPoolPatch(pc, 'toxins', total)); text += t(': {n}+1 gettoni, totale {total}', { n, total }) }
  if (kind === 'mantle') patch.mantle = true
  if (kind === 'phase-roll') { patch.lunarPhase = values?.[0] ?? rollDie(6, rng); rolls = [patch.lunarPhase]; text += `: ${patch.lunarPhase}` }
  if (kind === 'phase-shift') { patch.lunarPhase = hf.lunarPhase! % 6 + 1; text += t(': {lunarPhase} (−1 Speranza)', { lunarPhase: patch.lunarPhase }) }
  if (kind === 'stance') patch.activeStance = request.stance
  if (kind === 'communion') { rolls = values ?? Array.from({ length: count }, () => rollDie(6, rng)); text += t(': [{v}]. Scegli un risultato: 1–3 impressione sensoriale, 4–5 visione o suono, 6 esperienza della scena; risposta condotta dal GM', { v: rolls.join(', ') }) }
  if (kind === 'entry-exit') { next = grantEntryExitInfo(next, makeId(), request.label); text += t(': 1 Speranza spesa, informazione pronta per il prossimo tiro basato su di essa; conferma il vantaggio nel pannello dadi') }
  next = { ...next, hf: patch }
  if (refresh) next = recordQuickUse(next, kind, text.split(':')[0], refresh)
  if ((costs.stress ?? 0) > 0 && hf.wolfForm && next.stressMarked === next.stressMax) { next = { ...next, hf: { ...patch, wolfForm: false } }; text += `; ${rollFuryDamage(next, scars.bonus, rng).note}` }
  return { pc: next, rolls, note: `${pc.name}: ${text}` }
}
