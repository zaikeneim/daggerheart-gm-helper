import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { availableAssassinPoisons, clearAttackPoison } from './assassinPoisons.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { adversaryConditions } from './adversaryEffects.ts'
import { effectiveThresholds } from './hopeFear.ts'
import { hfPoolValue } from './hopeFearPools.ts'
import { resolveEnemyExperience } from './combatReactions.ts'
import { restExpansion } from './hopeFear.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'assassin', subclass: 'Gilda degli Avvelenatori', hope: 4, hf: { toxins: 3 }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Prova originale', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Sentinella ${id} inventata`, template: { ...blankAdversary(), hp: 5, stress: 3, major: 18, severe: 27, experiences: [{ name: 'Esperienza inventata', bonus: 2 }] }, hpMarked: 0, stressMarked: 0, defeated: false, acted: false, tokens: 0, conditions: [], notes: '' })) })
const context = (patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'attack', ownerId: 'p', combatId: 'c', targetId: 'a', roll: rollDuality({ modifier: 2, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 3 } }), damage: rollDamage('d6+2', false, () => 0)!, magic: false, weaponId: 'w', weaponDice: 1, used: [], ...patch })
const req = (ids: string[], patch: Partial<AttackMomentRequest> = {}): AttackMomentRequest => ({ kind: 'assassin-poison', confirmed: true, hitConfirmed: true, poisonable: true, primaryId: 'a', poisonIds: ids, ...patch })
const run = (ids: string[], pc = hero(), ctx = context(), c = fight(), patch: Partial<AttackMomentRequest> = {}, rng = vi.fn(() => 0.5)) => resolveAttackMoment([pc, { ...newPc(), id: 'out' }], c, ctx, req(ids, patch), rng)

it('disponibilità 3/5/8 dai veri stadi; livello e Maestria della primaria non promuovono la multiclasse', () => {
  expect(availableAssassinPoisons(hero({ level: 10 }))).toHaveLength(3)
  expect(availableAssassinPoisons(hero({ subclassStage: 'specialization' }))).toHaveLength(5)
  expect(availableAssassinPoisons(hero({ subclassStage: 'mastery' }))).toHaveLength(8)
  expect(availableAssassinPoisons(hero({ classId: 'witch', subclass: 'Strega Liminale', subclassStage: 'mastery', multiclass: { classId: 'assassin', subclass: 'Gilda degli Avvelenatori', spellcastTrait: 'knowledge' } }))).toHaveLength(3)
  expect(availableAssassinPoisons(hero({ subclass: 'Gilda dei Carnefici' }))).toHaveLength(0)
})
it('nessuna capacità senza un attacco con arma o dopo conseguenze confermate', () => {
  for (const patch of [{ weaponId: undefined }, { committed: true }, { roll: { ...context().roll, success: false } }]) expect(availableAttackMoments(hero(), context(patch)).some((p) => p.id === 'assassin-poison')).toBe(false)
})
describe.each([['petal', 'vulnerable'], ['root', 'restrained']] as const)('%s', (id, condition) => {
  it('aggiunge una fonte separata senza cancellare annotazioni o altre cause', () => {
    const c = fight(); c.adversaries[0].conditions = ['hidden']; c.adversaries[0].effects = [{ id: 'other', name: 'Causa inventata', source: 'GM', conditions: [condition] }]
    const r = run([id], hero({ subclassStage: 'specialization' }), context(), c)
    expect(hfPoolValue(r.pcs![0], 'toxins')).toBe(2)
    expect(adversaryConditions(r.combat!.adversaries[0])).toEqual(expect.arrayContaining(['hidden', condition]))
    expect(r.combat!.adversaries[0].effects).toHaveLength(2)
    expect(r.combat!.adversaries[0].hpMarked).toBe(0); expect(c.adversaries[0].effects).toHaveLength(1)
  })
})
it('Spora: Stress forzato pieno infligge un PF, senza riapplicare il danno ordinario', () => {
  const c = fight(); c.adversaries[0].stressMarked = 3
  const r = run(['spore'], hero(), context(), c)
  expect(r.combat!.adversaries[0]).toMatchObject({ hpMarked: 1, stressMarked: 3 })
  expect(r.context!.damage.total).toBe(3); expect(r.pcs![0].hope).toBe(4)
})
it('Erba aggiunge un solo d6 e il proprio massimo critico, non raddoppia i modificatori', () => {
  const ctx = context(); ctx.roll = { ...ctx.roll, crit: true }; ctx.damage = rollDamage('d6+2', true, () => 0)!
  const r = run(['leech'], hero(), ctx, fight(), { values: [4] })
  expect(r.context!.damage).toMatchObject({ rolls: [1, 4], modifier: 2, bonusFromCrit: 12, total: 19 })
  expect(r.combat!.adversaries[0].hpMarked).toBe(0)
})
it('Erba nell’app tira un solo dado, non ritira attacco o danni precedenti', () => {
  const rng = vi.fn(() => 0.5), r = run(['leech'], hero(), context(), fight(), {}, rng)
  expect(rng).toHaveBeenCalledTimes(1); expect(r.context!.damage.rolls).toEqual([1, 4])
})
it('Foglia usa il Dado Paura originale anche con Speranza, senza massimo critico o RNG', () => {
  const rng = vi.fn(), r = run(['leaf'], hero({ subclassStage: 'mastery' }), context(), fight(), {}, rng)
  expect(r.context!.damage).toMatchObject({ modifier: 5, total: 6, bonusFromCrit: 0 })
  expect(rng).not.toHaveBeenCalled()
})
it('Foglia conserva il d20 Paura del Vampiro registrato sul tiro, senza ricondurlo al d12', () => {
  const ctx = context({ roll: rollDuality({ modifier: 2, advantage: 0, disadvantage: 0, difficulty: 5, fearDie: 20, table: { hope: 10, fear: 19 } }) })
  expect(run(['leaf'], hero({ subclassStage: 'mastery' }), ctx).context?.damage.total).toBe(22)
})
it('Seme non somma −3 per ciascuna fonte e conserva i modelli del compendio', () => {
  const c = fight(); c.adversaries[0].marks = [{ kind: 'blighted', pcId: 'other' }]
  const r = run(['seed'], hero({ subclassStage: 'mastery' }), context(), c)
  expect(effectiveThresholds(r.combat!.adversaries[0])).toEqual({ major: 15, severe: 24 })
  expect(r.combat!.adversaries[0].template).toBe(c.adversaries[0].template)
  expect(r.combat!.adversaries[0].marks).toHaveLength(2)
})
it('Zanne Gemelle: due veleni diversi e due tossine solo sul proprio Marchio', () => {
  const p = hero({ subclassStage: 'specialization' }), c = fight()
  for (const owner of [undefined, 'other']) { c.adversaries[0].marks = owner ? [{ kind: 'markedForDeath', pcId: owner }] : []; expect(run(['vine', 'root'], p, context(), c).pcs).toBeUndefined() }
  c.adversaries[0].marks = [{ kind: 'markedForDeath', pcId: 'p' }]
  const r = run(['vine', 'root'], p, context(), c)
  expect(hfPoolValue(r.pcs![0], 'toxins')).toBe(1)
  expect(r.combat!.adversaries[0].marks).toContainEqual({ kind: 'attackPoison', pcId: 'p' })
  expect(adversaryConditions(r.combat!.adversaries[0])).toContain('restrained')
  expect(r.pcs![1].id).toBe('out')
})
it('tossine e talismano restano separati; lungo cancella soltanto la riserva prevista', () => {
  const p = hero({ multiclass: { classId: 'witch', subclass: 'Strega Liminale', spellcastTrait: 'knowledge' }, hf: { toxins: 3, talismanTokens: 5 } })
  const r = run(['petal'], p).pcs![0]
  expect(hfPoolValue(r, 'toxins')).toBe(2); expect(hfPoolValue(r, 'talisman')).toBe(5)
  expect(hfPoolValue(restExpansion(r, 'short', []), 'toxins')).toBe(2)
  expect(hfPoolValue(restExpansion(r, 'long', []), 'toxins')).toBe(0)
})
it('costi, valori, stadio e consensi invalidi non pagano e non tirano', () => {
  const rng = vi.fn(), p = hero(), c = fight(), ctx = context()
  for (const request of [req([]), req(['missing']), req(['petal', 'petal']), req(['vine']), req(['leech'], { values: [7] }), req(['leech'], { values: [2, 3] }), req(['petal'], { poisonable: false }), req(['petal'], { confirmed: false }), req(['petal'], { primaryId: 'b' })]) expect(resolveAttackMoment([p], c, ctx, request, rng).pcs).toBeUndefined()
  expect(run(['leech'], hero({ hf: { toxins: 0 } }), ctx, c, {}, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled(); expect(p.hf!.toxins).toBe(3); expect(c.adversaries[0].hpMarked).toBe(0)
})
it('nessun pagamento parziale per Zanne, bersaglio sconfitto o personaggio incapace', () => {
  const c = fight(); c.adversaries[0].marks = [{ kind: 'markedForDeath', pcId: 'p' }]
  expect(run(['petal', 'leech'], hero({ subclassStage: 'specialization', hf: { toxins: 1 } }), context(), c).pcs).toBeUndefined()
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 99 }]) expect(run(['petal'], hero(patch)).pcs).toBeUndefined()
  c.adversaries[0].defeated = true; expect(run(['petal'], hero(), context(), c).pcs).toBeUndefined()
})
it('senza Difficoltà richiede conferma distinta del colpo e non spende senza di essa', () => {
  const ctx = context(); ctx.roll = { ...ctx.roll, success: undefined, crit: false }
  expect(run(['petal'], hero(), ctx, fight(), { hitConfirmed: false }).pcs).toBeUndefined()
  expect(run(['petal'], hero(), ctx).pcs).toBeDefined()
})
it('stesso attacco non risolvibile due volte, anche ricostruendo il contesto precedente', () => {
  const first = run(['leech'], hero(), context(), fight(), { values: [4] })
  expect(resolveAttackMoment(first.pcs!, first.combat!, context(), req(['leech']), vi.fn()).pcs).toBeUndefined()
  expect(availableAttackMoments(first.pcs![0], first.context!).some((p) => p.id === 'assassin-poison')).toBe(false)
  expect(first.context!.committed).toBe(true)
})
it('Viticcio: un costo volontario, fonte scelta rimossa, nessun traboccamento in PF', () => {
  const c = fight(); c.adversaries[0].marks = [{ kind: 'attackPoison', pcId: 'p' }, { kind: 'attackPoison', pcId: 'other' }]
  const out = clearAttackPoison(c, 'a', 'p').combat!
  expect(out.adversaries[0]).toMatchObject({ stressMarked: 1, hpMarked: 0, marks: [{ kind: 'attackPoison', pcId: 'other' }] })
  out.adversaries[0].stressMarked = 3
  expect(clearAttackPoison(out, 'a', 'other').combat).toBeUndefined()
  expect(clearAttackPoison(out, 'a', 'missing').combat).toBeUndefined()
})
it('Spina con dadi fisici richiede entrambi prima di spendere Paura; usa il minore una volta', () => {
  const c = fight(); c.adversaries[0].marks = [{ kind: 'reactionPoison' }]
  const request = { eventId: 'e', enemyId: 'a', experienceIndex: 0, purpose: 'reaction' as const, confirmed: true, difficulty: 10, tableDie: 19 }, rng = vi.fn()
  for (const second of [undefined, 0, 21, 1.5]) expect(resolveEnemyExperience([], c, 4, { ...request, tableSecondDie: second }, rng).combat).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
  const out = resolveEnemyExperience([], c, 4, { ...request, tableSecondDie: 3 }, rng)
  expect(out.roll).toMatchObject({ rolls: [19, 3], kept: 3, total: 5, modifier: 2 }); expect(out.fear).toBe(3)
  expect(resolveEnemyExperience([], out.combat!, out.fear!, { ...request, tableSecondDie: 3 }, rng).combat).toBeUndefined()
})
it('Spina applicata dal colpo conserva il Marchio e la fonte della Maestria', () => {
  const c = fight(); c.adversaries[0].marks = [{ kind: 'markedForDeath', pcId: 'p' }]
  const out = run(['thorn'], hero({ subclassStage: 'mastery' }), context(), c)
  expect(out.combat!.adversaries[0].marks).toEqual([{ kind: 'markedForDeath', pcId: 'p' }, { kind: 'reactionPoison', pcId: 'p' }])
  expect(hfPoolValue(out.pcs![0], 'toxins')).toBe(2)
})
it('contesti di scontro diversi, Paura fuori dal dado e Stress malformato non applicano effetti', () => {
  expect(run(['petal'], hero(), context({ combatId: 'old' })).pcs).toBeUndefined()
  const ctx = context(); ctx.roll = { ...ctx.roll, fear: 19 }
  expect(run(['leaf'], hero({ subclassStage: 'mastery' }), ctx).pcs).toBeUndefined()
  for (const stress of [-1, NaN, 0.5]) {
    const c = fight(); c.adversaries[0].stressMarked = stress; c.adversaries[0].marks = [{ kind: 'attackPoison' }]
    expect(clearAttackPoison(c, 'a').combat).toBeUndefined()
  }
})
