import type { AdversaryInstance, Campaign, Combat, PC, Weapon } from '../types.ts'
import { revelationsAvailable } from './revelations.ts'
import { MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { handsUsed, pcStats } from './equipment.ts'
import { ignoresBurden } from './coreBonuses.ts'
import { spendPcCosts } from './effects.ts'
import { pcsInPlay } from './party.ts'
import { rollDie, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export interface VictoryWeapon { pcId: string; weaponId: string }
export interface WeredragonState {
  version: 1
  revision: number
  weapons: VictoryWeapon[]
  scene: { id: string; combatId: string | null; bossIds: string[]; allyHope: number; allyReady: boolean; appearance: number; rewarded: string[] } | null
}
export type WeredragonRequest =
  | { kind: 'weapons'; confirmed: boolean; weapons: VictoryWeapon[] }
  | { kind: 'scene'; confirmed: boolean; id: string; bossIds: string[]; reason: string; allyReady: boolean }
  | { kind: 'appearance'; confirmed: boolean; reason: string }
  | { kind: 'ally'; confirmed: boolean; ready: boolean }
  | { kind: 'pay'; confirmed: boolean; pcId: string; cost: number; ally: number; withinFar: boolean; purpose: string }
  | { kind: 'reward'; confirmed: boolean; pcIds: string[]; ownsKeys: boolean; table?: number[] }
  | { kind: 'finale'; confirmed: boolean; active: boolean; secret: boolean; ally: boolean; defensive: boolean; offensive: boolean; reason: string }

export function weredragonFeatureProblem(actor: AdversaryInstance, name?: string): string | null {
  const canonical = name?.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]/g, '')
  return actor.weredragonFinale === true && ['nutrirsidipaure', 'feedonfear', 'terrificante', 'terrifying'].includes(canonical ?? '')
    ? t('Scontro finale nel luogo rivelato: Nutrirsi di Paure e Terrificante non sono disponibili.') : null
}

const integer = (n: unknown, min = 0): n is number => Number.isSafeInteger(n) && (n as number) >= min
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string' && !!s && s.length <= 200) && new Set(v).size === v.length
export const emptyWeredragon = (): WeredragonState => ({ version: 1, revision: 0, weapons: [], scene: null })
export function weredragonProblem(value: unknown): string | null {
  const s = value as WeredragonState
  if (!s || s.version !== 1 || !integer(s.revision) || !Array.isArray(s.weapons) || s.weapons.some((w) => !w || typeof w.pcId !== 'string' || !w.pcId || typeof w.weaponId !== 'string' || !w.weaponId) || new Set(s.weapons.map((w) => w.pcId)).size !== s.weapons.length) return t('Dati del Regno incoerenti: ripristina una copia valida.')
  const c = s.scene
  if (c !== null && (!c || typeof c.id !== 'string' || !c.id || (c.combatId !== null && typeof c.combatId !== 'string') || !ids(c.bossIds) || !integer(c.allyHope) || c.allyHope > 3 || typeof c.allyReady !== 'boolean' || !integer(c.appearance, 1) || !ids(c.rewarded))) return t('Scena del Regno incoerente: nessun costo o dado applicato.')
  return null
}
export function weredragonSceneProblem(state: WeredragonState, combat: Combat | null): string | null {
  const scene = state.scene
  if (!scene || scene.combatId !== (combat?.id ?? null) || scene.bossIds.some((id) => !combat?.adversaries.some((a) => a.id === id && !a.defeated))) return t('Conferma una scena corrente con Forlorne come avversaria.')
  return null
}
export function victoryWeapon(pc: PC, weaponId: string): Weapon | undefined {
  return [pc.primaryWeapon, pc.secondaryWeapon].find((w): w is Weapon => !!w && w.id === weaponId)
}
/** Solo l’arma dichiarata e il bersaglio collegato; nessuna modifica permanente della Competenza. */
export function victoryKeyBonus(pc: PC, campaign: Campaign, combat: Combat | null, weaponId: string, targetId: string): { bonus: number; problem?: string } {
  if (!revelationsAvailable(campaign) || campaign.weredragon === undefined) return { bonus: 0 }
  const state = campaign.weredragon, invalid = weredragonProblem(state)
  if (invalid) return { bonus: 0, problem: invalid }
  if (!state.weapons.some((w) => w.pcId === pc.id && w.weaponId === weaponId) || !state.scene?.bossIds.includes(targetId)) return { bonus: 0 }
  const problem = weredragonSceneProblem(state, combat)
  if (problem) return { bonus: 0, problem }
  const proficiency = pcStats(pc).proficiency
  if (pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || pc.beastform || !victoryWeapon(pc, weaponId) || pc.secondaryWeapon?.id === weaponId && !ignoresBurden(pc) && handsUsed(pc) > 2 || !integer(proficiency, 1) || !integer(proficiency + 1, 1)) return { bonus: 0, problem: t('La Chiave richiede un PG capace di agire, l’arma dichiarata effettivamente impugnata e una Competenza valida.') }
  return { bonus: 1 }
}
export const endWeredragonScene = (campaign: Campaign): Campaign => campaign.weredragon?.scene && !weredragonProblem(campaign.weredragon) ? { ...campaign, weredragon: { ...campaign.weredragon, scene: null } } : campaign

/** HF IT p.146: riserva dell’alleato distinta dalla Speranza dei PG e premi per singola apparizione. */
export function resolveWeredragon(campaign: Campaign, pcs: PC[], combat: Combat | null, request: WeredragonRequest, rng: Rng = Math.random): { state?: WeredragonState; pcs?: PC[]; combat?: Combat; note?: string; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (!revelationsAvailable(campaign)) return fail(t('Serve il modello Il Regno del Drago Mannaro.'))
  const old = campaign.weredragon === undefined ? emptyWeredragon() : campaign.weredragon, invalid = weredragonProblem(old)
  if (invalid || !integer(old.revision + 1)) return fail(invalid ?? t('Revisione del Regno non valida.'))
  if (request.confirmed !== true) return fail(t('Conferma presupposti, portata e momento della risoluzione.'))
  const state = { ...old, revision: old.revision + 1 }, party = pcsInPlay(pcs, campaign)
  if (request.kind === 'weapons') {
    if (!Array.isArray(request.weapons) || request.weapons.some((w) => !w || !party.some((p) => p.id === w.pcId && !!victoryWeapon(p, w.weaponId))) || new Set(request.weapons.map((w) => w.pcId)).size !== request.weapons.length) return fail(t('Scegli al massimo un’arma equipaggiata per ciascun PG del gruppo.'))
    if (JSON.stringify(old.weapons) === JSON.stringify(request.weapons)) return fail(t('Le armi sono già collegate così.'))
    return { state: { ...state, weapons: request.weapons.map((w) => ({ ...w })) }, note: t('Chiavi della vittoria: armi collegate esplicitamente; nessuna Competenza permanente.') }
  }
  if (request.kind === 'scene') {
    if (typeof request.id !== 'string' || !request.id || request.id === old.scene?.id || typeof request.reason !== 'string' || request.reason.length > 500 || old.scene && !request.reason.trim() || typeof request.allyReady !== 'boolean' || !ids(request.bossIds) || combat && !request.bossIds.length || request.bossIds.some((id) => !combat?.adversaries.some((a) => a.id === id && !a.defeated))) return fail(t('Conferma una nuova scena effettiva, Forlorne nello scontro e il motivo se sostituisci una scena attiva.'))
    return { state: { ...state, scene: { id: request.id, combatId: combat?.id ?? null, bossIds: [...request.bossIds], allyHope: 3, allyReady: request.allyReady, appearance: 1, rewarded: [] } }, note: t('Nuova scena con Forlorne: riserva dell’alleato a 3, prima apparizione registrata.') }
  }
  const sceneProblem = weredragonSceneProblem(old, combat)
  if (sceneProblem) return fail(sceneProblem)
  const scene = old.scene!
  if (request.kind === 'finale') {
    if (!combat || typeof request.active !== 'boolean' || typeof request.reason !== 'string' || request.reason.length > 500) return fail(t('Serve lo scontro corrente e una scelta valida del luogo finale.'))
    if (request.active && (request.secret !== true || request.ally !== true || request.defensive !== true || request.offensive !== true || scene.bossIds.length !== 1 || combat.adversaries.some((a) => !a.defeated && !scene.bossIds.includes(a.id)))) return fail(t('Conferma il segreto, tutte e tre le Chiavi e Forlorne da sola nel luogo rivelato.'))
    if (!request.active && !request.reason.trim()) return fail(t('Indica perché Forlorne lascia il luogo dello scontro finale.'))
    if (combat.adversaries.filter((a) => scene.bossIds.includes(a.id)).every((a) => !!a.weredragonFinale === request.active)) return fail(t('Il luogo finale è già registrato così.'))
    return { state, combat: { ...combat, adversaries: combat.adversaries.map((a) => scene.bossIds.includes(a.id) ? { ...a, weredragonFinale: request.active } : a) }, note: request.active ? t('Forlorne da sola nel luogo finale: Nutrirsi di Paure e Terrificante disabilitati, anche cambiando forma.') : t('Forlorne ha lasciato il luogo finale: caratteristiche nuovamente disponibili.') }
  }
  if (request.kind === 'ally') {
    if (typeof request.ready !== 'boolean' || request.ready === scene.allyReady) return fail(t('Indica un cambiamento reale della disponibilità dell’alleato.'))
    return { state: { ...state, scene: { ...scene, allyReady: request.ready } }, note: t('Alleato potente: {ready}; nessuna ricarica.', { ready: request.ready ? t('cosciente e vivo') : t('riserva non utilizzabile') }) }
  }
  if (request.kind === 'appearance') {
    if (typeof request.reason !== 'string' || !request.reason.trim() || request.reason.length > 500 || !integer(scene.appearance + 1, 1)) return fail(t('Conferma una nuova apparizione effettiva e indica il motivo; non ripetere quella già registrata.'))
    return { state: { ...state, scene: { ...scene, appearance: scene.appearance + 1, rewarded: [] } }, note: t('Nuova apparizione di Forlorne registrata; la riserva dell’alleato non viene ricaricata.') }
  }
  if (request.kind === 'pay') {
    const pc = party.find((p) => p.id === request.pcId)
    if (!pc || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || pc.hf?.curse === 'petrified' || pc.hf?.curse === 'weredrake' || !scene.allyReady || request.withinFar !== true) return fail(t('Scegli un PG capace di agire entro Lontana dall’alleato cosciente e vivo.'))
    if (!integer(request.cost, 1) || !integer(request.ally, 1) || request.ally > request.cost || request.ally > scene.allyHope || typeof request.purpose !== 'string' || !request.purpose.trim() || request.purpose.length > 200) return fail(t('Costo, contributo dell’alleato o causale non validi; nessuna spesa.'))
    const payment = spendPcCosts(pc, { hope: request.cost - request.ally }, pcStats(pc).armorScore)
    if (!payment.pc) return fail(payment.problem!)
    return { state: { ...state, scene: { ...scene, allyHope: scene.allyHope - request.ally } }, pcs: pcs.map((p) => p.id === pc.id ? payment.pc! : p), note: t('Costo concordato pagato: {ally} Speranze dell’alleato e {cost} del PG; effetto risolto al tavolo, non pagare nuovamente.', { ally: request.ally, cost: request.cost - request.ally }) }
  }
  if (request.kind !== 'reward' || request.ownsKeys !== true || !ids(request.pcIds) || !request.pcIds.length || request.pcIds.some((id) => !party.some((p) => p.id === id && !p.dead) || scene.rewarded.includes(id))) return fail(t('Conferma i portatori presenti di almeno una Chiave difensiva, non già premiati in questa apparizione.'))
  const owners = request.pcIds.map((id) => party.find((p) => p.id === id)!)
  if (owners.some((p) => !integer(p.hope) || !integer(p.scars) || p.scars > MAX_HOPE)) return fail(t('Correggi Speranza e Cicatrici prima dei dadi del premio.'))
  if (request.table !== undefined && (!Array.isArray(request.table) || request.table.length !== owners.length || request.table.some((n) => !integer(n, 1) || n > 4))) return fail(t('Inserisci un d4 valido per ciascun portatore selezionato.'))
  const dice = request.table ?? owners.map(() => rollDie(4, rng))
  if (dice.some((n) => !integer(n, 1) || n > 4)) return fail(t('Risultato d4 non valido; nessun premio applicato.'))
  const rewarded = owners.map((pc, i) => ({ ...pc, hope: Math.min(Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc), pc.hope + dice[i]) }))
  return { state: { ...state, scene: { ...scene, rewarded: [...scene.rewarded, ...request.pcIds] } }, pcs: pcs.map((p) => rewarded.find((n) => n.id === p.id) ?? p), note: t('Apparizione di Forlorne: {ownersCount} portatori premiati una volta (d4: {v}), entro i massimi di Speranza.', { ownersCount: owners.length, v: dice.join(', ') }) }
}

/**
 * Alleato potente: un PG entro Lontana spende le Speranze dell'alleato come proprie, dentro il costo dell'azione
 * che sta pagando. Nessuna riserva senza scena di Forlorne, con l'alleato incosciente o morto, o per un PG incapace.
 */
export function allyHopePool(campaign: Pick<Campaign, 'weredragon'> | undefined, pc: PC | undefined): number {
  const scene = campaign?.weredragon?.scene
  if (!pc || !scene || !scene.allyReady || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || pc.hf?.curse === 'petrified' || pc.hf?.curse === 'weredrake') return 0
  return integer(scene.allyHope) ? Math.min(3, scene.allyHope) : 0
}
/** Contributo valido: intero, entro la riserva e non oltre la Speranza richiesta dall'azione. */
export function allyHopeProblem(campaign: Pick<Campaign, 'weredragon'> | undefined, pc: PC | undefined, amount: number, hopeCost: number, withinFar: boolean): string | null {
  if (amount === 0) return null
  if (!integer(amount, 1) || amount > hopeCost) return t('Il contributo dell’alleato non può superare la Speranza richiesta dall’azione.')
  if (!withinFar) return t('Conferma che il PG sia entro Lontana dall’alleato potente.')
  return amount > allyHopePool(campaign, pc) ? t('Riserva dell’alleato insufficiente o non utilizzabile (alleato incosciente, assente o scena conclusa).') : null
}
export function spendAllyHope<C extends Pick<Campaign, 'weredragon'>>(campaign: C, amount: number): C {
  const scene = campaign.weredragon?.scene
  return amount > 0 && scene ? { ...campaign, weredragon: { ...campaign.weredragon!, scene: { ...scene, allyHope: scene.allyHope - amount } } } : campaign
}
