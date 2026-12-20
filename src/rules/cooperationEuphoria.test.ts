import { expect, it, vi } from 'vitest'
import type { Campaign, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { combinedDamage, prepareCooperation, settleCooperation, type CooperativeActor, type CooperationMode } from './cooperation.ts'

const weapon = (patch: Partial<Weapon> = {}): Weapon => ({ id: 'invented', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '', ...patch })
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', coreRules: 'manual', level: 8, proficiency: 3, hope: 4, scars: 0, stressMax: 6, stressMarked: 3, primaryWeapon: weapon(), secondaryWeapon: null, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const actor = (id: string, slot?: CooperativeActor['euphoriaWeapon'], crit = true): CooperativeActor => ({ id, trait: 'strength', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: crit ? 6 : 10, fear: crit ? 6 : 2 }, ...(slot ? { euphoriaWeapon: slot } : {}) })
const prepare = (pcs: PC[], mode: CooperationMode = 'tag', actors = [actor('a', 'primary'), actor('b')]) => prepareCooperation(pcs, { mode, actors: actors as CooperativeActor[], difficulty: 5, confirmed: true })

it('Combinato: il critico scelto concede il privilegio a ciascun vero attaccante dichiarato', () => {
  const pcs = [hero('a'), hero('b')], before = structuredClone(pcs)
  const draft = prepare(pcs, 'tag', [actor('a', 'primary', false), actor('b', 'primary')]).draft!
  expect(pcs).toEqual(before)
  expect(draft.pcs.map((p) => p.hope)).toEqual([1, 4])
  const result = settleCooperation(draft, pcs, 1)
  expect(result.pcs!.map((p) => [p.hope, p.stressMarked, p.proficiency])).toEqual([[3, 1, 3], [6, 1, 3]])
  expect((result as { euphoria?: unknown }).euphoria).toEqual([
    { pcId: 'a', damage: '4d8+2', type: 'phy' }, { pcId: 'b', damage: '4d8+2', type: 'phy' },
  ])
  expect(result.notes?.filter((s) => s.includes('Ebrezza della Lotta'))).toHaveLength(2)
  expect(result.fear).toBe(0)
})

it('un critico scartato non concede premi o Competenza; una dichiarazione assente conserva il percorso manuale', () => {
  const pcs = [hero('a'), hero('b')], draft = prepare(pcs, 'tag', [actor('a', 'primary', false), actor('b', 'primary')]).draft!
  expect(settleCooperation(draft, pcs, 0).pcs!.map((p) => [p.hope, p.stressMarked])).toEqual([[2, 3], [5, 3]])
  expect((settleCooperation(draft, pcs, 0) as { euphoria?: unknown[] }).euphoria ?? []).toEqual([])
  const manual = settleCooperation(prepare(pcs, 'tag', [actor('a'), actor('b')]).draft!, pcs)
  expect(manual.pcs!.map((p) => [p.hope, p.stressMarked])).toEqual([[2, 2], [5, 2]])
})

it.each(['help', 'group'] as const)('%s: premio soltanto al leader, mai ad aiutanti o reazioni alleate', (mode) => {
  const pcs = [hero('a'), hero('b')], actors = [actor('a', 'primary'), { ...actor('b'), helpValue: 2 }]
  const result = settleCooperation(prepare(pcs, mode, actors).draft!, pcs)
  expect(result.pcs![0]).toMatchObject({ hope: 6, stressMarked: 1, proficiency: 3 })
  expect(result.pcs![1]).toMatchObject({ hope: mode === 'help' ? 3 : 4, stressMarked: 3, proficiency: 3 })
  const rng = vi.fn(() => { throw new Error('Dadi non previsti') })
  expect(prepareCooperation(pcs, { mode, actors: [actor('a'), actor('b', 'primary')] as CooperativeActor[], difficulty: 5, confirmed: true }, rng).problem).toMatch(/Ebrezza/)
  expect(rng).not.toHaveBeenCalled()
})

it.each([
  { subclassStage: 'foundation' }, { subclassStage: 'specialization' },
  { classId: 'wizard', subclass: '', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } },
  { primaryWeapon: weapon({ range: 'Far' }) },
  { beastform: { name: 'Forma inventata' } as PC['beastform'] },
  { proficiency: Infinity }, { hope: NaN }, { scars: 1.5 }, { stressMarked: -1 },
] satisfies Partial<PC>[])('presupposti non validi respinti prima dei dadi: %j', (patch) => {
  const pcs = [hero('a', patch), hero('b')], before = structuredClone(pcs), rng = vi.fn(() => 0)
  const result = prepareCooperation(pcs, { mode: 'tag', actors: [actor('a', 'primary'), actor('b')] as CooperativeActor[], difficulty: 5, confirmed: true }, rng)
  expect(result.problem).toMatch(/Ebrezza/)
  expect(rng).not.toHaveBeenCalled()
  expect(pcs).toEqual(before)
})

it('incantesimi, fonti inesistenti e dichiarazioni di armi diverse non attivano il privilegio', () => {
  for (const patch of [{ spell: true }, { euphoriaWeapon: 'beastform' }, { euphoriaWeapon: 'secondary' }, { sixShotsWeaponId: 'different' }]) {
    const pcs = [hero('a'), hero('b')], rng = vi.fn(() => 0)
    expect(prepareCooperation(pcs, { mode: 'tag', actors: [{ ...actor('a', 'primary'), ...patch }, actor('b')] as CooperativeActor[], difficulty: 5, confirmed: true }, rng).problem).toMatch(/Ebrezza/)
    expect(rng).not.toHaveBeenCalled()
  }
})

it('arma magica secondaria e Colpo aumentano soltanto i propri dadi; bonus effettivi congelati prima delle scadenze', () => {
  const bonus: NonNullable<PC['effects']>[number] = { id: 'once', name: 'Bonus inventato', source: 'GM', expires: 'action', conditions: [], modifiers: { proficiency: 1, damage: 3 } }
  const a = hero('a', { secondaryWeapon: weapon({ id: 'second', category: 'secondary', damageType: 'mag' }), effects: [bonus], spellcastTrait: 'knowledge' })
  const b = hero('b', { primaryWeapon: null })
  const result = settleCooperation(prepare([a, b], 'tag', [actor('a', 'secondary'), actor('b', 'brawler')]).draft!, [a, b])
  expect((result as { euphoria?: unknown }).euphoria).toEqual([
    { pcId: 'a', damage: '5d8+5', type: 'mag' }, { pcId: 'b', damage: '4d8+4d6', type: 'phy' },
  ])
  expect(result.pcs![0].effects).toEqual([])
})

it('premi rispettano Cicatrici, Stress zero e ordine del costo del Lupo', () => {
  const pcs = [hero('a', { hope: 3, scars: 3, stressMarked: 0 }), hero('b', { hf: { transformation: 'werewolf', wolfForm: true }, stressMarked: 3 })]
  // in Forma di Lupo l'attacco dichiarato aggiunge il d10 della forma, tirato al tavolo
  const wolfAttack = { ...actor('b', 'primary'), table: { hope: 6, fear: 6, extra: 5 } }
  const result = settleCooperation(prepare(pcs, 'tag', [actor('a', 'primary'), wolfAttack]).draft!, pcs)
  expect(result.pcs![0]).toMatchObject({ hope: 2, stressMarked: 0, scars: 3 })
  expect(result.pcs![1]).toMatchObject({ hope: 6, stressMarked: 2, hf: { wolfForm: true } })
})

it('scheda cambiata o seconda conferma rifiutate prima di premi e RNG', () => {
  const pcs = [hero('a'), hero('b')], draft = prepare(pcs).draft!, rng = vi.fn(() => 0)
  expect(settleCooperation(draft, [{ ...pcs[0], stressMarked: 2 }, pcs[1]], 0, rng).problem).toMatch(/cambiate/)
  const result = settleCooperation(draft, pcs)
  expect(settleCooperation(draft, result.pcs!, 0, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it.each([true, false])('attacco dichiarato: scadenze indipendenti dal critico %s e danno conservato', (crit) => {
  const effects: NonNullable<PC['effects']> = [
    { id: 'attack', name: 'Bonus attacco inventato', source: 'GM', expires: 'attack', conditions: [], modifiers: { damage: 2 } },
    { id: 'hit', name: 'Bonus colpo inventato', source: 'GM', expires: 'hit', conditions: [], modifiers: { damage: 3 } },
  ]
  const pcs = [hero('a', { effects }), hero('b')], actors = [actor('a', 'primary', crit), actor('b')]
  const draft = prepare(pcs, 'tag', actors).draft!
  const success = settleCooperation(draft, pcs)
  expect(success.pcs![0].effects).toEqual([])
  if (crit) expect(success.euphoria?.[0].damage).toBe('4d8+7')
  const missed = prepareCooperation(pcs, { mode: 'tag', actors, difficulty: 100, confirmed: true }).draft!
  expect(settleCooperation(missed, pcs).pcs![0].effects).toHaveLength(crit ? 0 : 1)
})

it('danno singolo cooperativo riusa critico e Cicatrici senza attribuire bonus ad altri PG', () => {
  const campaign = { frame: { id: 'the-age-of-umbra' } } as Campaign, pc = hero('a', { scars: 2 })
  expect(combinedDamage(['4d8+2+1d6'], true, 'phy', () => 0, [pc], campaign)).toMatchObject({ total: 47, scarBonuses: [2] })
  const rng = vi.fn(() => 0)
  expect(combinedDamage(['4d8+non valido'], true, 'phy', rng, [pc], campaign)).toBeNull()
  expect(rng).not.toHaveBeenCalled()
})
