import { cursedActionProblem } from './pcAction.ts'
import { spendPcCosts } from './pcCosts.ts'
import type { PC, TraitKey } from '../types.ts'
import type { DowntimeMove } from './downtime.ts'
import { addGold, goldToHandfuls, pcStats } from './equipment.ts'
import { rollDie } from './dice.ts'
import { tierOfLevel } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { t } from '../i18n/i18n.ts'

export const FLAVORS = { sweet: { name: t('Dolce'), die: 4 }, salty: { name: t('Salato'), die: 6 }, bitter: { name: t('Amaro'), die: 8 }, sour: { name: t('Acido'), die: 10 }, savory: { name: t('Saporito'), die: 12 }, weird: { name: t('Bizzarro'), die: 20 } } as const
export type Flavor = keyof typeof FLAVORS
export interface FeastIngredient { id: string; ownerId: string; name: string; quantity: number; flavors: Partial<Record<Flavor, number>>; special?: { trait?: TraitKey; lastDie?: boolean; spicy?: boolean; risky?: boolean } }
export interface FeastMeal {
  id: string; name: string; method: string; cooks: string[]; profile: string
  ingredients: { ingredient: FeastIngredient; quantity: number }[]
  dice: { id: string; sides: number; value?: number }[]; groups: number[]; value: number; tokens: number
  phase: 'roll' | 'discard' | 'served' | 'consumed'; rounds: number; spicyBlocked?: boolean; riskFailed?: boolean
}
export interface FeastState { enabled: boolean; ingredients: FeastIngredient[]; recipes: { id: string; name: string; method: string; profile: string; value: number }[]; meal?: FeastMeal }
export const emptyFeast = (): FeastState => ({ enabled: false, ingredients: [], recipes: [] })
export function ingredientProblem(i: FeastIngredient): string | null {
  const flavors = Object.entries(i.flavors)
  if (!i.id || !i.ownerId || !i.name.trim() || !Number.isSafeInteger(i.quantity) || i.quantity < 1 || i.quantity > 100 || !flavors.length || flavors.length > 3 || flavors.some(([f, n]) => !(f in FLAVORS) || !Number.isInteger(n) || n < 1 || n > 3)) return t('Ingrediente: nome, proprietario, quantità 1–100 e da uno a tre sapori di intensità 1–3.')
  if (i.special?.trait && !['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'].includes(i.special.trait)) return t('Tratto speciale non valido.')
  return null
}
/** Il valore 11 non è specificato nella tabella italiana: nessuna interpolazione nascosta. */
export const beastYield = (hp: number): number | null => !Number.isSafeInteger(hp) || hp < 1 || hp === 11 ? null : hp <= 4 ? 1 : hp <= 7 ? 2 : hp <= 10 ? 3 : 4
export function gatherSpice(pc: PC, state: FeastState, id: string, table?: number, rng: () => number = Math.random): { pc?: PC; state?: FeastState; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  const counter = 'feast:spice'
  if (!state.enabled || pc.dead || pc.unconscious || pc.hope < 1 || (pc.resources?.find((r) => r.id === counter)?.current ?? 1) < 1) return { problem: t('Servono 1 Speranza e la raccolta disponibile prima del prossimo riposo.') }
  if (table !== undefined && (!Number.isInteger(table) || table < 1 || table > 12)) return { problem: t('Il dado delle spezie deve essere 1–12.') }
  const paid = spendPcCosts(pc, { hope: 1 }, 0)
  if (!paid.pc) return { problem: paid.problem }
  const value = table ?? rollDie(12, rng), flavor = (Object.keys(FLAVORS) as Flavor[])[Math.floor((value - 1) / 2)]
  const ingredient: FeastIngredient = { id, ownerId: pc.id, name: t('Spezie · {name}', { name: FLAVORS[flavor].name }), quantity: 1, flavors: { [flavor]: 1 } }
  return { pc: { ...paid.pc, resources: [...(paid.pc.resources ?? []).filter((r) => r.id !== counter), { id: counter, name: t('Raccolta spezie'), source: 'Banchetto', max: 1, current: 0, refresh: 'rest' }] }, state: { ...state, ingredients: [...state.ingredients, ingredient] } }
}
export function startFeast(state: FeastState, pcs: PC[], id: string, name: string, method: string, cooks: string[], selected: Record<string, number>): { state?: FeastState; problem?: string } {
  for (const cook of cooks) {
    const pc = pcs.find((p) => p.id === cook), blocked = pc && cursedActionProblem(pc)
    if (blocked) return { problem: blocked }
  }
  if (!state.enabled || !id || !name.trim() || !method.trim() || !cooks.length || new Set(cooks).size !== cooks.length || cooks.some((key) => !pcs.some((p) => p.id === key && !p.dead && !p.unconscious))) return { problem: t('Scegli cuochi presenti, nome del piatto e preparazione.') }
  if (state.meal && state.meal.phase !== 'consumed') return { problem: t('Completa o annulla prima il pasto in corso.') }
  const contributions = Object.entries(selected).filter(([, n]) => n !== 0)
  if (!contributions.length || contributions.some(([key, n]) => !Number.isSafeInteger(n) || n < 1 || !state.ingredients.some((i) => i.id === key && cooks.includes(i.ownerId) && !ingredientProblem(i) && i.quantity >= n))) return { problem: t('Scegli quantità disponibili di ingredienti posseduti dai cuochi.') }
  for (const cook of cooks) {
    const p = pcs.find((p) => p.id === cook)!, count = contributions.filter(([id]) => state.ingredients.find((i) => i.id === id)!.ownerId === cook).reduce((n, [, q]) => n + q, 0)
    if (count < 1 || count > Math.max(0, ...Object.values(pcStats(p).traits))) return { problem: t('{name}: da 1 ingrediente al valore del tratto più alto.', { name: p.name }) }
  }
  const ingredients = contributions.map(([id, quantity]) => ({ ingredient: structuredClone(state.ingredients.find((i) => i.id === id)!), quantity }))
  const profileCounts: Partial<Record<Flavor, number>> = {}
  for (const { ingredient, quantity } of ingredients) for (const [f, n] of Object.entries(ingredient.flavors)) profileCounts[f as Flavor] = (profileCounts[f as Flavor] ?? 0) + n! * quantity
  const profile = Object.entries(profileCounts).sort(([a], [b]) => a.localeCompare(b)).map(([f, n]) => `${f}:${n}`).join('|')
  const dice = Object.entries(profileCounts).flatMap(([f, n]) => Array.from({ length: n }, (_, i) => ({ id: `${f}-${i}`, sides: FLAVORS[f as Flavor].die })))
  if (dice.length > 200) return { problem: t('Troppi dadi per una singola preparazione (massimo 200).') }
  const familiar = state.recipes.some((r) => r.profile === profile), tokens = familiar ? cooks.reduce((n, key) => n + tierOfLevel(pcs.find((p) => p.id === key)!.level), 0) : 0
  const meal: FeastMeal = { id, name: name.trim(), method: method.trim(), cooks, profile, ingredients, dice, groups: [], value: 0, tokens, phase: dice.length <= 1 && !ingredients.some((i) => i.ingredient.special?.lastDie) ? 'served' : 'roll', rounds: 0 }
  return { state: { ...state, ingredients: state.ingredients.map((i) => ({ ...i, quantity: i.quantity - (selected[i.id] ?? 0) })).filter((i) => i.quantity > 0), meal } }
}
export function cancelFeast(state: FeastState): FeastState {
  if (!state.meal || state.meal.phase === 'consumed') return state
  const ingredients = [...state.ingredients]
  for (const { ingredient, quantity } of state.meal.ingredients) { const i = ingredients.findIndex((x) => x.id === ingredient.id); if (i < 0) ingredients.push({ ...ingredient, quantity }); else ingredients[i] = { ...ingredients[i], quantity: ingredients[i].quantity + quantity } }
  return { ...state, ingredients, meal: undefined }
}
export function cookFeast(state: FeastState, values?: number[], discardId?: string, token = false, rng: () => number = Math.random, lastValue?: number): { state?: FeastState; problem?: string } {
  const m = state.meal
  if (!state.enabled || !m || !['roll', 'discard'].includes(m.phase)) return { problem: t('Nessuna cottura da proseguire.') }
  if (lastValue !== undefined && (!values || !Number.isInteger(lastValue) || lastValue < 1 || lastValue > 20)) return { problem: t('Per l’ultimo dado manuale, inserisci anche i risultati del round.') }
  let dice = m.dice, tokens = m.tokens
  if (m.phase === 'discard') {
    if (token) { if (tokens < 1) return { problem: t('Gettoni ricetta finiti.') }; tokens-- }
    else { if (!dice.some((d) => d.id === discardId)) return { problem: t('Scegli un dado da scartare, oppure un gettone.') }; dice = dice.filter((d) => d.id !== discardId) }
  }
  if (dice.length <= 1 && !m.ingredients.some((i) => i.ingredient.special?.lastDie)) {
    return { state: { ...state, meal: { ...m, tokens, dice, phase: 'served', ...(m.ingredients.some((i) => i.ingredient.special?.risky) && m.groups.length ? { value: 0, riskFailed: true } : {}) } } }
  }
  if (values && (values.length !== dice.length || values.some((v, i) => !Number.isInteger(v) || v < 1 || v > dice[i].sides))) return { problem: t('Inserisci un risultato valido per ciascun dado rimasto.') }
  let meal: FeastMeal = { ...m, tokens, rounds: m.rounds + 1 }
  const rolled = dice.map((d, i) => ({ ...d, value: values?.[i] ?? rollDie(d.sides, rng) }))
  const matches = [...new Set(rolled.map((d) => d.value))].filter((v) => rolled.filter((d) => d.value === v).length >= 2)
  const remaining = rolled.filter((d) => !matches.includes(d.value))
  meal = { ...meal, dice: remaining, groups: [...m.groups, ...matches], value: m.value + matches.reduce((a, b) => a + b, 0), phase: remaining.length <= 1 ? 'served' : matches.length ? 'roll' : 'discard', spicyBlocked: m.spicyBlocked || rolled.some((d) => d.value >= 8) }
  if (meal.phase === 'served') {
    if (meal.ingredients.some((i) => i.ingredient.special?.lastDie) && remaining.length === 1) {
      if (lastValue !== undefined && lastValue > remaining[0].sides) return { problem: t('Il risultato dell’ultimo dado supera le sue facce.') }
      const final = dice.length === 1 ? remaining[0].value : lastValue ?? rollDie(remaining[0].sides, rng)
      meal.value += final; meal.dice = [{ ...remaining[0], value: final }]
    }
    if (meal.ingredients.some((i) => i.ingredient.special?.risky) && meal.groups.length) { meal.value = 0; meal.riskFailed = true }
  }
  return { state: { ...state, meal } }
}
export type MealAllocation = Record<string, { hp: number; stress: number; hope: number }>
export function feastRestPreflight(state: FeastState, pcs: PC[], restingIds: string[], moves: Record<string, DowntimeMove[]>, restaurant: boolean): { pcs?: PC[]; problem?: string } {
  if (!state.enabled) return { pcs }
  const active = pcs.filter((p) => restingIds.includes(p.id) && !p.dead), m = state.meal
  for (const p of active) {
    const selected = moves[p.id] ?? [], recovery = selected.filter((x) => ['wounds', 'stress', 'prepare', 'prepareTogether'].includes(x.key))
    if (recovery.length && (!restaurant || recovery.length > 2 || goldToHandfuls(p.gold) < recovery.length)) return { problem: t('{name}: il Banchetto sostituisce i recuperi; il ristorante aperto richiede 1 manciata per mossa, massimo 2.', { name: p.name }) }
    const count = selected.filter((x) => x.key === 'feast').length
    if (count && (count !== 1 || m?.phase !== 'served' || !m.cooks.includes(p.id))) return { problem: t('{name}: Preparare un Banchetto richiede il piatto pronto e una sola mossa.', { name: p.name }) }
  }
  if (m?.phase === 'served' && m.cooks.some((key) => !active.some((p) => p.id === key && moves[key]?.some((x) => x.key === 'feast')))) return { problem: t('Ogni cuoco del piatto deve riposare e scegliere Preparare un Banchetto.') }
  return { pcs: pcs.map((p) => active.includes(p) ? { ...p, gold: addGold(p.gold, -(moves[p.id] ?? []).filter((x) => ['wounds', 'stress', 'prepare', 'prepareTogether'].includes(x.key)).length) } : p) }
}
export function consumeFeast(state: FeastState, pcs: PC[], allocation: MealAllocation): { state?: FeastState; pcs?: PC[]; notes?: string[]; problem?: string } {
  const m = state.meal, entries = Object.entries(allocation)
  if (!state.enabled || !m || m.phase !== 'served') return entries.length ? { problem: t('Nessun pasto pronto da consumare.') } : { state, pcs, notes: [] }
  if (!entries.length || entries.some(([key, a]) => !pcs.some((p) => p.id === key && !p.dead) || Object.values(a).some((n) => !Number.isSafeInteger(n) || n < 0) || a.hp + a.stress + a.hope > m.value || (a.stress > 0 && m.spicyBlocked && m.ingredients.some((i) => i.ingredient.special?.spicy)))) return { problem: t('Scegli commensali presenti e assegna a ciascuno al massimo il Valore Pasto; verifica i vincoli degli ingredienti.') }
  const risky = m.ingredients.some((i) => i.ingredient.special?.risky), notes: string[] = []
  const updated = pcs.map((p) => {
    const a = allocation[p.id]; if (!a) return p
    if (m.riskFailed) { notes.push(t('{name}: piatto rischioso, mossa finale da risolvere al tavolo', { name: p.name })); return p }
    const recovery = risky && !m.groups.length ? { hp: p.hpMarked, stress: p.stressMarked, hope: 3 } : a
    const traits = m.ingredients.flatMap((i) => i.ingredient.special?.trait ? [i.ingredient.special.trait] : [])
    notes.push(t('{name}: {name2}, {hp} PF / {stress} Stress / {hope} Speranza (entro i massimi)', { name: p.name, name2: m.name, hp: recovery.hp, stress: recovery.stress, hope: recovery.hope }))
    return { ...p, hpMarked: Math.max(0, p.hpMarked - recovery.hp), stressMarked: Math.max(0, p.stressMarked - recovery.stress), hope: Math.min(Math.max(0, 6 - p.scars) + companionHopeBonus(p), p.hope + recovery.hope), ...(recovery.hp > 0 ? { unconscious: false } : {}), effects: [...(p.effects ?? []).filter((e) => e.id !== `feast:${m.id}`), ...(traits.length ? [{ id: `feast:${m.id}`, name: m.name, source: 'Banchetto', expires: 'shortRest' as const, conditions: [], modifiers: { traits: Object.fromEntries(traits.map((t) => [t, 1])) } }] : [])] }
  })
  const recipe = { id: m.id, name: m.name, method: m.method, profile: m.profile, value: m.value }
  return { pcs: updated, state: { ...state, meal: { ...m, phase: 'consumed' }, recipes: [...state.recipes.filter((r) => r.id !== m.id), recipe] }, notes }
}
