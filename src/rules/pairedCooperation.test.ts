import { expect, it, vi } from 'vitest'
import type { AdversaryInstance, Campaign, Combat, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor, type CooperationMode } from './cooperation.ts'
import { pcStats, weaponAttack } from './equipment.ts'

const fixed = (bonus: number) => `Accoppiato: +${bonus} al danno dell'arma primaria contro bersagli entro distanza di Mischia.`
const formula = "Accoppiato: Ottenete un bonus pari a 1 + il vostro rango al danno dell'arma primaria contro i bersagli entro distanza di Mischia."
const weapon = (id: string, patch: Partial<Weapon> = {}): Weapon => ({ id, name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '', ...patch })
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, classId: 'guardian', coreRules: 'manual', level: 8, proficiency: 3, hpMax: 6, hpMarked: 0, hope: 5, scars: 0, stressMax: 6, stressMarked: 3, primaryWeapon: weapon(`${id}-primary`), secondaryWeapon: weapon(`${id}-secondary`, { category: 'secondary', feature: fixed(2) }), inventoryWeapons: [], traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const actor = (id: string, patch: Partial<CooperativeActor> = {}): CooperativeActor => ({ id, trait: 'strength', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 10, fear: 2 }, ...patch })
const request = (actors: CooperativeActor[], mode: CooperationMode = 'tag') => ({ mode, actors, difficulty: 5, confirmed: true })
const pair = (id: string, patch: Partial<CooperativeActor> = {}) => actor(id, { pairedWeaponId: `${id}-primary`, ...patch })
const brawler = (id: string) => hero(id, { classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery' })

it.each([2, 3, 4, 5])('congela la base primaria con il bonus esplicito +%s senza alterare le statistiche', (bonus) => {
  const pcs = [hero('a', { secondaryWeapon: weapon('a-secondary', { category: 'secondary', feature: fixed(bonus) }) }), hero('b')], before = structuredClone(pcs)
  const stats = pcStats(pcs[0]), rng = vi.fn(() => 0)
  const prepared = prepareCooperation(pcs, request([pair('a'), actor('b')]), rng)
  expect(prepared.problem).toBeUndefined()
  expect(prepared.draft?.pairedDamage).toEqual([{ pcId: 'a', damage: `3d8+${2 + bonus}`, type: 'phy' }])
  expect(prepared.draft?.pcs.map((p) => p.hope)).toEqual([2, 5])
  expect(prepared.draft?.costs).toHaveLength(1)
  const result = settleCooperation(prepared.draft!, pcs, 0, rng)
  expect(result.pairedDamage).toEqual(prepared.draft!.pairedDamage)
  expect(result.pcs?.map((p) => p.proficiency)).toEqual([3, 3])
  expect(pcStats(pcs[0])).toEqual(stats)
  expect(weaponAttack(pcs[0], pcs[0].primaryWeapon!).damage).toBe('3d8+2')
  expect(pcs).toEqual(before)
  expect(rng).not.toHaveBeenCalled()
})

it('usa 1 + rango del PG e conserva il tipo del danno primario', () => {
  const pcs = [hero('a', { primaryWeapon: weapon('a-primary', { damageType: 'mag' }), secondaryWeapon: weapon('a-secondary', { category: 'secondary', feature: formula, tier: 1 }) }), hero('b')]
  expect(prepareCooperation(pcs, request([pair('a'), actor('b')])).draft?.pairedDamage).toEqual([{ pcId: 'a', damage: '3d8+7', type: 'mag' }])
})

it.each(['help', 'group'] as const)('%s: solo il leader può dichiarare Accoppiato', (mode) => {
  const pcs = [hero('a'), hero('b')], before = structuredClone(pcs), rng = vi.fn(() => 0)
  const valid = prepareCooperation(pcs, request([pair('a'), actor('b', { helpValue: 2 })], mode), rng)
  expect(valid.problem).toBeUndefined()
  expect(valid.draft?.pairedDamage).toEqual([{ pcId: 'a', damage: '3d8+4', type: 'phy' }])
  expect(valid.draft?.pcs.map((p) => p.hope)).toEqual([5, mode === 'help' ? 4 : 5])
  expect(prepareCooperation(pcs, request([actor('a'), pair('b')], mode), rng).problem).toMatch(/Accoppiato.*Aiuto/)
  expect(rng).not.toHaveBeenCalled()
  expect(pcs).toEqual(before)
})

it('Combinato: entrambi i veri attaccanti conservano soltanto il proprio bonus', () => {
  const pcs = [hero('a'), hero('b', { secondaryWeapon: weapon('b-secondary', { category: 'secondary', feature: fixed(5) }) })]
  const draft = prepareCooperation(pcs, request([pair('a'), pair('b')])).draft!
  expect(draft.pairedDamage).toEqual([{ pcId: 'a', damage: '3d8+4', type: 'phy' }, { pcId: 'b', damage: '3d8+7', type: 'phy' }])
  expect(settleCooperation(draft, pcs, 1).pairedDamage).toEqual(draft.pairedDamage)
})

it.each([
  { pairedWeaponId: 'a-secondary' }, { pairedWeaponId: 'missing' }, { pairedWeaponId: '' },
  { spell: true }, { euphoriaWeapon: 'secondary' }, { euphoriaWeapon: 'brawler' },
  { quickFire: { primaryId: 'different', secondaryId: 'a-secondary' } },
  { sixShotsWeaponId: 'different' }, { lineOfSightWeaponId: 'different' },
  { victoryKey: { weaponId: 'different', targetId: 'boss' } },
] satisfies Partial<CooperativeActor>[])('respinge un attacco non primario o dichiarazioni incoerenti prima di spese e dadi: %j', (patch) => {
  const pcs = [hero('a'), hero('b')], before = structuredClone(pcs), rng = vi.fn(() => 0)
  const result = prepareCooperation(pcs, request([pair('a', { table: undefined, ...patch }), actor('b', { table: undefined })]), rng)
  expect(result.draft).toBeUndefined()
  expect(result.problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
  expect(pcs).toEqual(before)
})

it('verifica la seconda dichiarazione prima del tiro e del costo Combinato del primo PG', () => {
  const pcs = [hero('a'), hero('b', { secondaryWeapon: weapon('b-secondary', { category: 'secondary', feature: '' }) })], before = structuredClone(pcs), rng = vi.fn(() => 0)
  const result = prepareCooperation(pcs, request([pair('a', { table: undefined }), pair('b', { table: undefined })]), rng)
  expect(result.problem).toContain('Accoppiato')
  expect(result.draft).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
  expect(pcs).toEqual(before)
})

it.each([true, false])('Ebrezza aggiunge Accoppiato alla propria base alternativa soltanto se il critico scelto lo attiva: %s', (crit) => {
  const pcs = [brawler('a'), hero('b')]
  const draft = prepareCooperation(pcs, request([pair('a', { euphoriaWeapon: 'primary', table: crit ? { hope: 6, fear: 6 } : { hope: 10, fear: 2 } }), actor('b')])).draft!
  expect(draft.pairedDamage).toEqual([{ pcId: 'a', damage: '3d8+4', type: 'phy' }])
  expect(draft.euphoria).toEqual([{ pcId: 'a', damage: '4d8+4', type: 'phy' }])
  const result = settleCooperation(draft, pcs)
  expect(result.pairedDamage).toEqual(draft.pairedDamage)
  expect(result.euphoria ?? []).toEqual(crit ? draft.euphoria : [])
  expect(result.pcs?.[0].proficiency).toBe(3)
})

const keyScene = (): { campaign: Campaign; combat: Combat } => {
  const boss: AdversaryInstance = { id: 'boss', label: 'Nemico inventato', template: { id: 'boss-template', name: 'Nemico inventato', tier: 4, type: 'Solo', hp: 11, stress: 8, difficulty: 20, major: 40, severe: 80, atk: 8, attackName: 'Attacco', range: 'Melee', damage: 'd8', damageType: 'phy', experiences: [], features: [], motives: '', description: '', source: 'custom' }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }
  return {
    campaign: { ...emptyCampaign(), frame: { id: 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Modello inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }, weredragon: { version: 1, revision: 1, weapons: [{ pcId: 'a', weaponId: 'a-primary' }], scene: { id: 'scene', combatId: 'combat', bossIds: ['boss'], allyHope: 3, allyReady: true, appearance: 1, rewarded: [] } } },
    combat: { id: 'combat', name: 'Scontro inventato', adversaries: [boss], environment: null, startedAt: 1 },
  }
}

it.each([true, false])('Chiave ed Ebrezza includono il bonus una sola volta nelle proprie basi alternative: critico %s', (crit) => {
  const pcs = [brawler('a'), hero('b')], { campaign, combat } = keyScene(), before = structuredClone({ pcs, campaign, combat })
  const draft = prepareCooperation(pcs, request([pair('a', { victoryKey: { weaponId: 'a-primary', targetId: 'boss' }, euphoriaWeapon: 'primary', table: crit ? { hope: 6, fear: 6 } : { hope: 10, fear: 2 } }), actor('b')]), () => 0, campaign, combat).draft!
  expect(draft.pairedDamage?.[0].damage).toBe('3d8+4')
  expect(draft.keyDamage?.[0].damage).toBe('4d8+4')
  expect(draft.euphoria?.[0].damage).toBe('5d8+4')
  const result = settleCooperation(draft, pcs, 0, () => 0, {}, campaign, combat)
  expect(result.keyDamage?.[0].damage).toBe('4d8+4')
  expect(result.euphoria?.[0]?.damage).toBe(crit ? '5d8+4' : undefined)
  expect(result.pairedDamage?.[0].damage).toBe('3d8+4')
  expect(result.pcs?.[0].proficiency).toBe(3)
  expect({ pcs, campaign, combat }).toEqual(before)
})

it('la base congela gli effetti prima delle scadenze di attacco e colpo senza modificare input o danni ordinari', () => {
  const effects: NonNullable<PC['effects']> = [
    { id: 'attack', name: 'Bonus inventato', source: 'GM', expires: 'attack', conditions: [], modifiers: { proficiency: 1, damage: 2 } },
    { id: 'hit', name: 'Bonus inventato', source: 'GM', expires: 'hit', conditions: [], modifiers: { damage: 3 } },
  ]
  const pcs = [hero('a', { effects }), hero('b')], before = structuredClone(pcs)
  const draft = prepareCooperation(pcs, request([pair('a'), actor('b')])).draft!, snapshot = structuredClone(draft.pairedDamage)
  const result = settleCooperation(draft, pcs)
  expect(snapshot).toEqual([{ pcId: 'a', damage: '4d8+9', type: 'phy' }])
  expect(result.pairedDamage).toEqual(snapshot)
  expect(draft.pairedDamage).toEqual(snapshot)
  expect(result.pcs?.[0].effects).toEqual([])
  expect(result.pcs?.[0].proficiency).toBe(3)
  expect(weaponAttack(result.pcs![0], result.pcs![0].primaryWeapon!).damage).toBe('3d8+2')
  expect(pcs).toEqual(before)
})

it('il timbro rifiuta una secondaria cambiata prima di applicare il danno congelato o consumare risorse', () => {
  const pcs = [hero('a'), hero('b')], draft = prepareCooperation(pcs, request([pair('a'), actor('b')])).draft!, rng = vi.fn(() => 0)
  const current = [{ ...pcs[0], secondaryWeapon: { ...pcs[0].secondaryWeapon!, feature: fixed(5) } }, pcs[1]], before = structuredClone(current)
  expect(settleCooperation(draft, current, 0, rng).problem).toContain('cambiate')
  expect(rng).not.toHaveBeenCalled()
  expect(current).toEqual(before)
})

it('senza dichiarazione mantiene il normale percorso cooperativo anche con una secondaria Accoppiata equipaggiata', () => {
  const pcs = [hero('a'), hero('b')], draft = prepareCooperation(pcs, request([actor('a'), actor('b')])).draft!
  expect(draft.pairedDamage).toBeUndefined()
  expect(settleCooperation(draft, pcs).pairedDamage).toBeUndefined()
})
