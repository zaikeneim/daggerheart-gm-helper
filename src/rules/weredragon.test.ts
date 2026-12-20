import { expect, it, vi } from 'vitest'
import type { AdversaryInstance, Campaign, Combat, PC, Weapon } from '../types.ts'
import { emptyCampaign } from './campaign.ts'
import { newPc } from '../store/core.ts'
import { endWeredragonScene, emptyWeredragon, resolveWeredragon, victoryKeyBonus, weredragonProblem, type WeredragonRequest, type WeredragonState } from './weredragon.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor } from './cooperation.ts'
import { pcStats } from './equipment.ts'

const weapon = (id = 'weapon'): Weapon => ({ id, name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' })
const pc = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, hope: 4, scars: 0, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 3, level: 8, proficiency: 3, coreRules: 'manual', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', primaryWeapon: weapon(), secondaryWeapon: null, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const enemy = (id: string): AdversaryInstance => ({ id, label: `Avversario ${id}`, template: { id: `template-${id}`, name: 'Forlorne omonima inventata', tier: 4, type: 'Solo', hp: 11, stress: 8, difficulty: 20, major: 40, severe: 80, atk: 8, attackName: 'Attacco', range: 'Melee', damage: 'd8', damageType: 'phy', experiences: [], features: [], motives: '', description: '', source: 'custom' }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })
const combat = (): Combat => ({ id: 'combat', name: 'Scontro inventato', adversaries: [enemy('boss'), enemy('other')], environment: null, startedAt: 1 })
const state = (): WeredragonState => ({ version: 1, revision: 1, weapons: [{ pcId: 'p', weaponId: 'weapon' }], scene: { id: 'scene', combatId: 'combat', bossIds: ['boss'], allyHope: 3, allyReady: true, appearance: 1, rewarded: [] } })
const campaign = (weredragon: WeredragonState = state()): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Modello inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }, weredragon })
const pay = (patch: Partial<Extract<WeredragonRequest, { kind: 'pay' }>> = {}): WeredragonRequest => ({ kind: 'pay', confirmed: true, pcId: 'p', cost: 3, ally: 2, withinFar: true, purpose: 'Costo inventato già concordato', ...patch })
const reward = (patch: Partial<Extract<WeredragonRequest, { kind: 'reward' }>> = {}): WeredragonRequest => ({ kind: 'reward', confirmed: true, ownsKeys: true, pcIds: ['p'], table: [4], ...patch })

it('riserva condivisa paga parte del costo, senza trasferire o creare Speranze', () => {
  const c = campaign(), pcs = [pc(), pc('other')], before = structuredClone({ c, pcs }), result = resolveWeredragon(c, pcs, combat(), pay())
  expect(result.state?.scene?.allyHope).toBe(1); expect(result.pcs?.[0].hope).toBe(3); expect(result.pcs?.[1]).toEqual(pcs[1])
  expect({ c, pcs }).toEqual(before)
  expect(resolveWeredragon(campaign(result.state), result.pcs!, combat(), pay()).state).toBeUndefined()
  const paidByAlly = resolveWeredragon(campaign(), [pc('p', { hope: 0 })], combat(), pay({ cost: 3, ally: 3 }))
  expect(paidByAlly.pcs?.[0].hope).toBe(0); expect(paidByAlly.state?.scene?.allyHope).toBe(0)
})
it.each([{ cost: 0 }, { cost: 1.5 }, { ally: 4 }, { ally: -1 }, { ally: 0 }, { ally: 2, cost: 1 }, { cost: 9, ally: 3 }, { purpose: '' }, { withinFar: false }, { confirmed: false }])('costo non pagabile o conferma assente non lascia spese: %j', (patch) => {
  const c = campaign(), pcs = [pc()], before = structuredClone({ c, pcs }), rng = vi.fn(() => 0)
  expect(resolveWeredragon(c, pcs, combat(), pay(patch), rng).problem).toBeTruthy()
  expect({ c, pcs }).toEqual(before); expect(rng).not.toHaveBeenCalled()
})
it.each([{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hf: { curse: 'petrified' } }, { hf: { curse: 'weredrake' } }] satisfies Partial<PC>[])('il PG incapace non spende la riserva: %j', (patch) => {
  expect(resolveWeredragon(campaign(), [pc('p', patch)], combat(), pay()).problem).toContain('capace')
})
it('alleato privo di sensi non paga; tornare cosciente conserva soltanto la riserva residua', () => {
  const spent = resolveWeredragon(campaign(), [pc()], combat(), pay()).state!
  const sleeping = resolveWeredragon(campaign(spent), [pc()], combat(), { kind: 'ally', confirmed: true, ready: false }).state!
  expect(resolveWeredragon(campaign(sleeping), [pc()], combat(), pay({ cost: 1, ally: 1 })).problem).toContain('cosciente')
  const waking = resolveWeredragon(campaign(sleeping), [pc()], combat(), { kind: 'ally', confirmed: true, ready: true }).state!
  expect(waking.scene?.allyHope).toBe(1)
})
it('nuova apparizione riabilita solo il premio; una nuova scena effettiva riporta a tre', () => {
  const spent = resolveWeredragon(campaign(), [pc()], combat(), pay()).state!, c = campaign(spent)
  const appeared = resolveWeredragon(c, [pc()], combat(), { kind: 'appearance', confirmed: true, reason: 'Ritorno dopo una scomparsa' }).state!
  expect(appeared.scene).toMatchObject({ allyHope: 1, appearance: 2, rewarded: [] })
  expect(resolveWeredragon(c, [pc()], combat(), { kind: 'scene', confirmed: true, id: 'new', bossIds: ['boss'], reason: '', allyReady: true }).problem).toContain('nuova scena')
  const next = resolveWeredragon(c, [pc()], combat(), { kind: 'scene', confirmed: true, id: 'new', bossIds: ['boss'], reason: 'Scena successiva confermata', allyReady: true })
  expect(next.state?.scene).toMatchObject({ allyHope: 3, appearance: 1 })
  expect(resolveWeredragon(c, [pc()], combat(), { kind: 'scene', confirmed: true, id: 'scene', bossIds: ['boss'], reason: 'Doppione', allyReady: true }).problem).toBeTruthy()
})
it('scena assente, scontro diverso, identità mancanti o sconfitte non utilizzano la vecchia riserva', () => {
  for (const fight of [null, { ...combat(), id: 'different' }, { ...combat(), adversaries: [enemy('other')] }, { ...combat(), adversaries: [{ ...enemy('boss'), defeated: true }] }]) expect(resolveWeredragon(campaign(), [pc()], fight, pay()).problem).toContain('scena corrente')
  const ended = endWeredragonScene(campaign())
  expect(ended.weredragon?.scene).toBeNull(); expect(ended.weredragon?.weapons).toEqual(state().weapons)
  expect(resolveWeredragon(ended, [pc()], combat(), pay()).problem).toBeTruthy()
})
it('scena narrativa senza scontro: riserva disponibile, arma senza bersaglio non potenziata', () => {
  const c = campaign(emptyWeredragon()), result = resolveWeredragon(c, [pc()], null, { kind: 'scene', confirmed: true, id: 'narrative', bossIds: [], allyReady: true, reason: '' })
  expect(resolveWeredragon(campaign(result.state), [pc()], null, pay()).state?.scene?.allyHope).toBe(1)
  expect(victoryKeyBonus(pc(), campaign(result.state), null, 'weapon', 'boss').bonus).toBe(0)
})
it('premio per portatore, non per oggetto; capienza e Cicatrici, senza costo del Lupo', () => {
  const pcs = [pc('p', { hope: 4, scars: 2, hf: { transformation: 'werewolf', wolfForm: true } }), pc('b', { hope: 0 })]
  const result = resolveWeredragon(campaign(), pcs, combat(), reward({ pcIds: ['p', 'b'], table: [4, 2] }))
  expect(result.pcs!.map((p) => p.hope)).toEqual([4, 2]); expect(result.pcs![0].stressMarked).toBe(3)
  expect(result.state?.scene?.rewarded).toEqual(['p', 'b'])
  const rng = vi.fn(() => 0)
  expect(resolveWeredragon(campaign(result.state), result.pcs!, combat(), reward(), rng).problem).toContain('già premiati')
  expect(rng).not.toHaveBeenCalled()
})
it('più portatori con dadi virtuali: tutti convalidati prima del primo dado', () => {
  const rng = vi.fn(() => 0.99), pcs = [pc('p', { hope: 0 }), pc('b', { hope: 1 })]
  const result = resolveWeredragon(campaign(), pcs, combat(), reward({ pcIds: ['p', 'b'], table: undefined }), rng)
  expect(rng).toHaveBeenCalledTimes(2); expect(result.pcs!.map((p) => p.hope)).toEqual([4, 5])
  rng.mockClear()
  expect(resolveWeredragon(campaign(), [pcs[0], { ...pcs[1], scars: 1.5 }], combat(), reward({ pcIds: ['p', 'b'], table: undefined }), rng).problem).toContain('Cicatrici')
  expect(rng).not.toHaveBeenCalled()
})
it.each([{ ownsKeys: false }, { pcIds: ['p', 'p'], table: [2, 2] }, { pcIds: ['absent'] }, { table: [0] }, { table: [5] }, { table: [1.5] }, { table: [] }])('premio invalido non consuma apparizione né tira dadi: %j', (patch) => {
  const rng = vi.fn(() => 0), c = campaign(), before = structuredClone(c)
  expect(resolveWeredragon(c, [pc()], combat(), reward(patch), rng).problem).toBeTruthy()
  expect(c).toEqual(before); expect(rng).not.toHaveBeenCalled()
})
it('bonus limitato a arma, proprietario, bersaglio e scena dichiarati', () => {
  const c = campaign(), p = pc(), fight = combat(), before = structuredClone(p)
  expect(victoryKeyBonus(p, c, fight, 'weapon', 'boss').bonus).toBe(1)
  for (const [owner, w, target] of [[pc('other'), 'weapon', 'boss'], [p, 'different', 'boss'], [p, 'weapon', 'other']] as const) expect(victoryKeyBonus(owner, c, fight, w, target).bonus).toBe(0)
  expect(victoryKeyBonus(p, endWeredragonScene(c), fight, 'weapon', 'boss').bonus).toBe(0)
  expect(victoryKeyBonus(p, c, { ...fight, id: 'new' }, 'weapon', 'boss').problem).toBeTruthy()
  expect(p).toEqual(before); expect(pcStats(p).proficiency).toBe(3)
})
it('nome omonimo non attiva la regola e i collegamenti richiedono armi realmente equipaggiate', () => {
  const c = campaign(); c.frame!.id = 'custom-unrelated'; c.frame!.name = 'Il Regno del Drago Mannaro'
  expect(victoryKeyBonus(pc(), c, combat(), 'weapon', 'boss').bonus).toBe(0)
  expect(resolveWeredragon(c, [pc()], combat(), reward()).problem).toContain('modello')
  expect(resolveWeredragon(campaign(), [pc()], combat(), { kind: 'weapons', confirmed: true, weapons: [{ pcId: 'p', weaponId: 'invented' }] }).problem).toContain('equipaggiata')
})
it.each([{ proficiency: Infinity }, { proficiency: NaN }, { dead: true }, { unconscious: true }, { primaryWeapon: null }] satisfies Partial<PC>[])('Chiave non disponibile con dati o arma non validi: %j', (patch) => {
  expect(victoryKeyBonus(pc('p', patch), campaign(), combat(), 'weapon', 'boss').problem).toBeTruthy()
})
it.each([null, {}, { ...state(), weapons: [{ pcId: 'p', weaponId: 'w' }, { pcId: 'p', weaponId: 'w2' }] }, { ...state(), scene: { ...state().scene!, allyHope: 4 } }])('dati importati incoerenti non diventano una nuova riserva: %j', (value) => {
  expect(weredragonProblem(value)).toBeTruthy()
  const c = { ...campaign(), weredragon: value } as Campaign, rng = vi.fn(() => 0)
  expect(resolveWeredragon(c, [pc()], combat(), { kind: 'scene', confirmed: true, id: 'new', bossIds: ['boss'], reason: 'Non cancellare dati', allyReady: true }, rng).problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
})

const actor = (id: string, key = false): CooperativeActor => ({ id, trait: 'strength', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 6, fear: 6 }, ...(key ? { victoryKey: { weaponId: 'weapon', targetId: 'boss' } } : {}) })
it('cooperazione: base con +1 e critico di Ebrezza si compongono senza modificare il PG', () => {
  const pcs = [pc(), pc('b')], c = campaign(), fight = combat(), request = { mode: 'tag' as const, actors: [{ ...actor('p', true), euphoriaWeapon: 'primary' as const }, actor('b')], difficulty: 5, confirmed: true }
  const draft = prepareCooperation(pcs, request, () => 0, c, fight).draft!
  expect(draft.keyDamage).toEqual([{ pcId: 'p', damage: '4d8+2', type: 'phy' }])
  const result = settleCooperation(draft, pcs, 0, () => 0, {}, c, fight)
  expect(result.euphoria?.[0].damage).toBe('5d8+2'); expect(result.keyDamage?.[0].damage).toBe('4d8+2')
  expect(result.pcs![0].proficiency).toBe(3)
})
it.each(['help', 'group'] as const)('Chiave non utilizzabile da aiutanti o reazioni: %s', (mode) => {
  const c = campaign({ ...state(), weapons: [{ pcId: 'b', weaponId: 'weapon' }] }), rng = vi.fn(() => 0)
  expect(prepareCooperation([pc(), pc('b')], { mode, actors: [actor('p'), actor('b', true)], difficulty: 5, confirmed: true }, rng, c, combat()).problem).toContain('Aiuto')
  expect(rng).not.toHaveBeenCalled()
})
