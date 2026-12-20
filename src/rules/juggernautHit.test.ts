import { expect, it } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { availableAttackMoments, resolveAttackMoment } from './attackMoments.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { distanceBetween, newStage, rangeKey, setDistance } from './stage.ts'
import { resolveJuggernautHit } from './juggernautHit.ts'

const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'foundation', hope: 3, ...patch })
const ctx = () => ({ id: 'hit', ownerId: 'p', combatId: 'c', roll: rollDuality({ modifier: 3, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 2 } }), damage: rollDamage('d6', false, () => 0)!, magic: true, weaponDice: 0, targetId: 'a', used: [], brawlerSubclass: 'Juggernaut' })
const fight = (): Combat => {
  let n = 0
  const stage = newStage(['p', 'other'], ['a', 'b'], () => `z${n++}`)
  return { id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, stage: setDistance(stage, 'p', 'a', 'Melee'), adversaries: ['a', 'b'].map((id) => ({ id, label: `Creatura ${id} inventata`, template: { ...blankAdversary(), id: `t${id}`, hp: 5, stress: 1 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })) }
}

it('Sopraffare è disponibile dalla Base su qualsiasi attacco riuscito, anche senza arma', () => {
  expect(availableAttackMoments(pc(), ctx()).map((c) => String(c.id))).toContain('juggernaut-overwhelm')
})

const request = (overwhelm: 'stress' | 'push' = 'stress') => ({ kind: 'juggernaut-overwhelm' as const, overwhelm, confirmed: true, hitConfirmed: true, primaryId: 'a', pushConfirmed: true })
it('Stress: paga una Speranza e non ripete il danno ordinario o modifica gli altri PG', () => {
  const owner = pc(), other = { ...newPc(), id: 'other' }, combat = fight(), context = ctx()
  const out = resolveAttackMoment([owner, other], combat, context, request())
  expect(out.pcs![0].hope).toBe(2); expect(out.pcs![1]).toEqual(other)
  expect(out.combat!.adversaries[0]).toMatchObject({ hpMarked: 0, stressMarked: 1 }); expect(out.combat!.adversaries[1]).toEqual(combat.adversaries[1]); expect(out.combat!.stage).toEqual(combat.stage)
  expect(out.context!.damage).toEqual(context.damage); expect(owner.hope).toBe(3); expect(combat.adversaries[0].stressMarked).toBe(0)
})
it('Stress pieno trabocca in un solo PF', () => {
  const combat = fight(); combat.adversaries[0].stressMarked = 1
  const out = resolveAttackMoment([pc()], combat, ctx(), request())
  expect(out.combat!.adversaries[0]).toMatchObject({ hpMarked: 1, stressMarked: 1 }); expect(out.pcs![0].hope).toBe(2)
})
it('spinta: distanza simmetrica, ingaggio di quella coppia sciolto, altri rapporti e volo intatti', () => {
  const combat = fight(); combat.stage!.airborne = ['a']; combat.stage!.engaged.push(['other', 'b']); combat.stage!.ranges![rangeKey('other', 'a')] = 'Far'
  const before = structuredClone(combat), out = resolveAttackMoment([pc()], combat, ctx(), request('push')), stage = out.combat!.stage!
  expect(distanceBetween(stage, 'p', 'a')).toBe('Close'); expect(distanceBetween(stage, 'a', 'p')).toBe('Close')
  expect(stage.engaged).toEqual([['other', 'b']]); expect(stage.airborne).toEqual(['a']); expect(stage.ranges![rangeKey('other', 'a')]).toBe('Far')
  expect(stage.where).toEqual(before.stage!.where); expect(stage.zones).toEqual(before.stage!.zones)
  expect(out.combat!.adversaries).toEqual(before.adversaries); expect(out.pcs![0].hope).toBe(2); expect(combat).toEqual(before)
})
it('senza Teatro la spinta è annotata senza inventare zone', () => {
  const combat = { ...fight(), stage: undefined }, out = resolveAttackMoment([pc()], combat, ctx(), request('push'))
  expect(out.pcs![0].hope).toBe(2); expect(out.combat!.stage).toBeUndefined(); expect(out.note).toContain('da rappresentare al tavolo')
})
it('la spinta richiede conferma distinta e posizioni coerenti prima del costo', () => {
  const combat = fight(), owner = pc(), before = structuredClone(combat)
  expect(resolveAttackMoment([owner], combat, ctx(), { ...request('push'), pushConfirmed: false }).pcs).toBeUndefined()
  delete combat.stage!.where.a
  expect(resolveAttackMoment([owner], combat, ctx(), request('push')).problem).toContain('posizioni')
  expect(owner.hope).toBe(3); expect(before.adversaries).toEqual(combat.adversaries)
})
it.each(['stress', 'push'] as const)('Speranza insufficiente non applica metà conseguenza: %s', (mode) => {
  const combat = fight(), owner = pc({ hope: 0 }), before = structuredClone(combat)
  expect(resolveAttackMoment([owner], combat, ctx(), request(mode)).pcs).toBeUndefined(); expect(combat).toEqual(before); expect(owner.hope).toBe(0)
})
it('non si può scegliere Stress e poi pagare di nuovo la spinta sullo stesso attacco', () => {
  const context = ctx(), out = resolveAttackMoment([pc()], fight(), context, request())
  expect(resolveAttackMoment(out.pcs!, out.combat!, context, request('push')).pcs).toBeUndefined()
  expect(resolveAttackMoment(out.pcs!, out.combat!, out.context!, request('push')).pcs).toBeUndefined()
  expect(out.pcs![0].hope).toBe(2)
})
it('non inventa un limite per riposo o scena: un altro attacco può pagare di nuovo', () => {
  const first = resolveAttackMoment([pc()], fight(), ctx(), request())
  const second = resolveAttackMoment(first.pcs!, first.combat!, { ...ctx(), id: 'second' }, request('push'))
  expect(second.pcs![0].hope).toBe(1); expect(distanceBetween(second.combat!.stage!, 'p', 'a')).toBe('Close')
})
it('Base in multiclasse e alias italiano precedente mantengono la capacità', () => {
  for (const owner of [pc({ subclass: 'Colosso' }), pc({ classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'mastery', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } })]) expect(resolveAttackMoment([owner], fight(), ctx(), request()).pcs![0].hope).toBe(2)
})
it('non attribuisce la sottoclasse retroattivamente né a un PG incapace', () => {
  for (const owner of [pc({ subclass: 'Artista Marziale' }), pc({ dead: true }), pc({ unconscious: true }), pc({ hpMarked: 6, hpMax: 6 })]) expect(availableAttackMoments(owner, ctx()).map((c) => c.id)).not.toContain('juggernaut-overwhelm')
  expect(availableAttackMoments(pc(), { ...ctx(), brawlerSubclass: undefined }).map((c) => c.id)).not.toContain('juggernaut-overwhelm')
})
it('mancato, consenso assente o Difficoltà ignota non spendono senza conferma del colpo', () => {
  const context = ctx()
  expect(resolveAttackMoment([pc()], fight(), { ...context, roll: { ...context.roll, success: false } }, request()).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], fight(), context, { ...request(), confirmed: false }).pcs).toBeUndefined()
  const unknown = { ...context, roll: { ...context.roll, success: undefined, crit: false } }
  expect(resolveAttackMoment([pc()], fight(), unknown, { ...request(), hitConfirmed: false }).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], fight(), unknown, request()).pcs![0].hope).toBe(2)
})
it('rifiuta cambio di scontro o bersaglio e bersaglio già sconfitto', () => {
  const combat = fight()
  expect(resolveAttackMoment([pc()], { ...combat, id: 'different' }, ctx(), request()).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], combat, ctx(), { ...request(), primaryId: 'b' }).pcs).toBeUndefined()
  combat.adversaries[0].defeated = true
  expect(resolveAttackMoment([pc()], combat, ctx(), request()).pcs).toBeUndefined()
})
it('valori corrotti di PF o Stress bloccano prima della Speranza', () => {
  const owner = pc()
  for (const patch of [{ stressMarked: -1 }, { stressMarked: 2 }, { hpMarked: 5 }, { hpMarked: 0.5 }]) {
    const combat = fight(); Object.assign(combat.adversaries[0], patch)
    expect(resolveAttackMoment([owner], combat, ctx(), request()).pcs).toBeUndefined(); expect(owner.hope).toBe(3)
  }
})

it('rifiuta riserve Speranza non numeriche, frazionarie o infinite', () => {
  for (const hope of [Number.NaN, Number.POSITIVE_INFINITY, -1, 0.5]) expect(resolveAttackMoment([pc({ hope })], fight(), ctx(), request()).pcs).toBeUndefined()
})
it('il risolutore specifico non accetta richieste di un’altra capacità', () => {
  expect(resolveJuggernautHit([pc()], fight(), ctx(), { ...request(), kind: 'volatile' }).pcs).toBeUndefined()
})

it('la prima scelta esplicita fissa il bersaglio anche per le capacità successive', () => {
  const out = resolveAttackMoment([pc()], fight(), { ...ctx(), targetId: undefined }, request())
  expect(out.context!.targetId).toBe('a')
})
