import { expect, it, vi } from 'vitest'
import type { Combat, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'

const weapon = (patch: Partial<Weapon> = {}): Weapon => ({ id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd6+2', damageType: 'mag', burden: 1, feature: '', ...patch })
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'mastery', hope: 3, stressMax: 3, primaryWeapon: weapon(), ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, gmActivations: 1, adversaries: ['a', 'b', 'c'].map((id) => ({ id, label: `Avversario ${id} inventato`, template: { ...blankAdversary(), id: `t${id}`, hp: 5, stress: 1, difficulty: id === 'b' ? 14 : 13, major: 3, severe: 6 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })) })
const ctx = (patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'hit', ownerId: 'p', combatId: 'c', roll: rollDuality({ modifier: 2, advantage: 0, disadvantage: 0, difficulty: 12, table: { hope: 8, fear: 3 } }), damage: rollDamage('2d6+4', false, () => 0.2)!, magic: true, weaponId: 'w', weaponDice: 2, targetId: 'a', used: [], ...patch })
const req = (kind: AttackMomentRequest['kind'], patch: Partial<AttackMomentRequest> = {}): AttackMomentRequest => ({ kind, confirmed: true, hitConfirmed: true, primaryId: 'a', ...patch })
const run = (p: PC, context: AttackMomentContext, request: AttackMomentRequest, combat = fight()) => resolveAttackMoment([p], combat, context, request, () => 0.2)

it('Magia Volatile rilancia soltanto i dadi scelti, conserva massimo critico e bonus fissi', () => {
  const context = ctx({ damage: rollDamage('2d6+4', true, () => 0)!, roll: { ...ctx().roll, crit: true } })
  const result = run(pc(), context, req('volatile', { indices: [0], values: [6] }))
  expect(result.pcs![0].hope).toBe(0)
  expect(result.context!.damage).toMatchObject({ rolls: [6, 1], modifier: 4, bonusFromCrit: 12, total: 23 })
  expect(context.damage.rolls).toEqual([1, 1])
})
it('valori, selezioni, costo e colpo non validi non spendono nulla né tirano', () => {
  const rng = vi.fn(), p = pc(), c = ctx()
  for (const request of [req('volatile', { indices: [] }), req('volatile', { indices: [9] }), req('volatile', { indices: [0], values: [7] }), req('volatile', { indices: [0], confirmed: false })]) expect(resolveAttackMoment([p], fight(), c, request, rng).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc({ hope: 2 })], fight(), c, req('volatile', { indices: [0] }), rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})
it('Manipolare raddoppia un risultato e condivide la scelta con il bersaglio ulteriore', () => {
  const result = run(pc(), ctx(), req('primal-double', { indices: [0] }))
  expect(result.pcs![0].stressMarked).toBe(1)
  expect(result.context!.damage.total).toBe(10)
  expect(availableAttackMoments(result.pcs![0], result.context!).some((c) => c.id.startsWith('primal-'))).toBe(false)
})
it('un rilancio successivo aggiorna il raddoppio sul nuovo risultato, senza bonus residui', () => {
  const doubled = run(pc(), ctx(), req('primal-double', { indices: [0] }))
  const rerolled = resolveAttackMoment(doubled.pcs!, doubled.combat!, doubled.context!, req('volatile', { indices: [0], values: [6] }))
  expect(rerolled.context!.damage).toMatchObject({ rolls: [6, 2], modifier: 10, total: 18 })
})
it('Prosperare nel Caos forza solo un PF aggiuntivo, non riapplica il danno ordinario', () => {
  const p = pc({ classId: 'wizard', subclass: 'Scuola della Guerra' }), c = fight()
  c.adversaries[0].hpMarked = 2
  const result = run(p, ctx(), req('chaos'), c)
  expect(result.combat!.adversaries[0].hpMarked).toBe(3)
  expect(result.pcs![0]).toMatchObject({ stressMarked: 1, hope: 3 })
  expect(resolveAttackMoment(result.pcs!, result.combat!, ctx(), req('chaos')).pcs).toBeUndefined()
})
it('Specialista usa un solo dado secondario, non tutti i suoi dadi o il +99', () => {
  const p = pc({ classId: 'warrior', subclass: 'Chiamata dello Sterminatore', subclassStage: 'specialization', secondaryWeapon: weapon({ id: 'sec', category: 'secondary', damage: 'd8+99', damageType: 'phy' }), hope: 1 })
  const c = ctx({ roll: { ...ctx().roll, crit: true } }), result = run(p, c, req('secondary', { values: [5] }))
  expect(result.pcs![0].hope).toBe(0)
  expect(result.context!.damage.total).toBe(c.damage.total + 13)
})
it('Ali di Luce richiede volo e paga Speranza, d12 a maestria invece di d8', () => {
  const p = pc({ classId: 'seraph', subclass: 'Sentinella Alata', classState: { flying: true } })
  const result = run(p, ctx(), req('wings', { values: [12] }))
  expect(result.context!.damage.total).toBe(ctx().damage.total + 12)
  expect(result.pcs![0].hope).toBe(2)
  expect(run({ ...p, classState: { flying: false } }, ctx(), req('wings')).pcs).toBeUndefined()
})
it('Risonanza considera soltanto i dadi dell’Arma Animata, non extra e modificatori', () => {
  const p = pc({ classId: 'seraph', subclass: 'Emissario Divino' }), c = ctx({ damage: { expr: '3d6+d8+4', rolls: [2, 2, 2, 2], modifier: 4, bonusFromCrit: 0, total: 12 }, weaponDice: 3 })
  const result = run(p, c, req('resonance'))
  expect(result.context!.damage.total).toBe(18)
  expect(result.context!.damage.rolls).toEqual([2, 2, 2, 2])
  expect(result.pcs![0].hope).toBe(3)
})
it('Infusione aggiunge 10 fissi anche sul critico e si consuma una volta sola', () => {
  const p = pc({ classState: { infused: true } }), c = ctx({ damage: rollDamage('2d6+4', true, () => 0.2)!, roll: { ...ctx().roll, crit: true } })
  const result = run(p, c, req('infused-damage'))
  expect(result.context!.damage.total).toBe(c.damage.total + 10)
  expect(result.pcs![0].classState?.infused).toBe(false)
  expect(availableAttackMoments(result.pcs![0], result.context!).some((c) => c.id.startsWith('infused-'))).toBe(false)
})
it('la variante reazione di Infusione produce una Difficoltà contestuale, non riscrive l’avversario', () => {
  const p = pc({ classState: { infused: true } }), result = run(p, ctx(), req('infused-reaction', { reactionDifficulty: 15 }))
  expect(result.context?.reaction).toEqual({ enemyId: 'a', difficulty: 18 })
  expect(result.combat!.adversaries[0].template.difficulty).toBe(13)
  expect(result.pcs![0].classState?.infused).toBe(false)
})
it('Tienili a Bada confronta lo stesso attacco con ogni Difficoltà e non colpisce di nuovo il primo', () => {
  const result = run(pc({ classId: 'ranger' }), ctx(), req('ranger-extra', { targets: ['b', 'c'] }))
  expect(result.combat!.adversaries.map((a) => a.hpMarked)).toEqual([0, 0, 3])
  expect(result.pcs![0].hope).toBe(0); expect(result.combat!.gmActivations).toBe(1)
  expect(result.context!.committed).toBe(true)
})
it('il bersaglio ulteriore del Primordiale è uno solo e paga Stress, non Speranza', () => {
  expect(run(pc(), ctx(), req('primal-extra', { targets: ['b', 'c'] })).pcs).toBeUndefined()
  const result = run(pc(), ctx(), req('primal-extra', { targets: ['c'] }))
  expect(result.combat!.adversaries[2].hpMarked).toBe(3)
  expect(result.pcs![0]).toMatchObject({ stressMarked: 1, hope: 3 })
})
it('Acqua impone Stress agli altri Prossimi: il pieno diventa un solo PF', () => {
  const p = pc({ classId: 'druid', subclass: 'Custode degli Elementi', classState: { channel: { element: 'water' } } }), c = fight()
  c.adversaries[1].stressMarked = 1
  const result = run(p, ctx(), req('water-pulse', { targets: ['b', 'c'], melee: true }), c)
  expect(result.combat!.adversaries.map((a) => [a.hpMarked, a.stressMarked])).toEqual([[0, 0], [1, 1], [0, 1]])
  expect(run(p, ctx(), req('water-pulse', { targets: ['c'], melee: false })).pcs).toBeUndefined()
})
it('Aura di Fuoco richiede PF effettivi confermati e non applica di nuovo i danni', () => {
  const p = pc({ classId: 'druid', subclass: 'Custode degli Elementi', classState: { channel: { element: 'fire', aura: true } } })
  expect(run(p, ctx(), req('fire-aura')).pcs).toBeUndefined()
  const result = run(p, ctx(), req('fire-aura', { dealtHp: true }))
  expect(result.combat!.adversaries[0]).toMatchObject({ hpMarked: 0, stressMarked: 1 })
})
it('dopo una conseguenza non si riscrivono i dadi già applicati a un altro bersaglio', () => {
  expect(run(pc(), ctx({ committed: true }), req('volatile', { indices: [0] })).pcs).toBeUndefined()
  expect(run(pc(), ctx({ committed: true }), req('primal-double', { indices: [0] })).pcs).toBeUndefined()
})
it('ultimo Stress volontario dopo il danno: Furia senza traboccamento o riscrittura del danno tirato', () => {
  const p = pc({ classId: 'wizard', subclass: 'Scuola della Guerra', stressMarked: 2, hf: { transformation: 'werewolf', wolfForm: true } }), c = ctx(), result = run(p, c, req('chaos'))
  expect(result.pcs![0]).toMatchObject({ hpMarked: 0, stressMarked: 3, hf: { wolfForm: false } })
  expect(result.context!.damage.total).toBe(c.damage.total)
  expect(result.note).toContain('Furia Ululante')
})
it('danno misto: confronta i bersagli ma non inventa una resistenza unica', () => {
  const result = run(pc({ classId: 'ranger' }), ctx({ mixed: true }), req('ranger-extra', { targets: ['c'] }))
  expect(result.pcs![0].hope).toBe(0)
  expect(result.combat!.adversaries[2].hpMarked).toBe(0)
  expect(result.note).toContain('Nessun PF automatico')
})
it('il bersaglio aggiuntivo del Focus prende Stress solo se danneggiato', () => {
  const p = pc({ classId: 'ranger', subclass: 'Ferale', classState: { rangerFocus: { targetId: 'c', label: 'Inventato' } } })
  const result = run(p, ctx(), req('ranger-extra', { targets: ['c'] }))
  expect(result.combat!.adversaries[2].stressMarked).toBe(1)
  expect(run(p, ctx(), req('ranger-extra', { targets: ['c'], resistances: { c: 'immune' } })).combat!.adversaries[2].stressMarked).toBe(0)
})

it('Volatile non modifica i dadi fisici di un danno misto', () => {
  const result = run(pc(), ctx({ mixed: true }), req('volatile', { indices: [0], values: [6] }))
  expect(result.pcs).toBeUndefined()
})
it('Combinazione include il dado finale inferiore, senza massimo critico o dadi modificabili', () => {
  const p = pc({ classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'foundation' })
  const c = ctx({ meleeWeapon: true, roll: { ...ctx().roll, crit: true } })
  const done = run(p, c, req('brawler-combo', { comboRolls: [2, 4, 4, 1] }))
  expect(done.context?.damage).toMatchObject({ rolls: c.damage.rolls, modifier: c.damage.modifier + 11, bonusFromCrit: c.damage.bonusFromCrit, total: c.damage.total + 11 })
  expect(done.pcs?.[0].stressMarked).toBe(1)
  expect(resolveAttackMoment(done.pcs!, done.combat!, c, req('brawler-combo', { comboRolls: [1, 1, 1] })).pcs).toBeUndefined()
})
it('Combinazione controlla catena, Mischia, costo e alternativa Focus prima dei dadi', () => {
  const p = pc({ classId: 'brawler', subclass: 'Artista Marziale', hf: { focus: 1 }, stressMarked: 3 }), rng = vi.fn(() => 0)
  const c = ctx({ meleeWeapon: true })
  for (const request of [req('brawler-combo'), req('brawler-combo', { comboRolls: [3, 2, 1] }), req('brawler-combo', { comboRolls: [3, 4] })]) expect(resolveAttackMoment([p], fight(), c, request, rng).pcs).toBeUndefined()
  expect(run({ ...p, stressMarked: 0 }, ctx(), req('brawler-combo', { comboRolls: [4, 1] })).pcs).toBeUndefined()
  expect(run({ ...p, subclassStage: 'foundation' }, c, req('brawler-combo', { comboFocus: true, comboRolls: [4, 1] })).pcs).toBeUndefined()
  const done = run(p, c, req('brawler-combo', { comboFocus: true, comboRolls: [4, 1] }))
  expect(done.pcs?.[0]).toMatchObject({ hpMarked: 0, stressMarked: 3, hf: { focus: 0 } })
  expect(rng).not.toHaveBeenCalled()
})
it('un rilancio successivo lascia intatta la somma Combo; una catena ancora aperta non paga', () => {
  const p = pc({ multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: 'strength' } }), c = ctx({ meleeWeapon: true })
  const combo = run(p, c, req('brawler-combo', { comboRolls: [4, 2] }))
  const rerolled = resolveAttackMoment(combo.pcs!, combo.combat!, combo.context!, req('volatile', { indices: [0], values: [6] }))
  expect(rerolled.context?.damage).toMatchObject({ rolls: [6, 2], modifier: c.damage.modifier + 6, total: c.damage.total + 10 })
  const endless = resolveAttackMoment([p], fight(), c, req('brawler-combo'), () => 0.99)
  expect(endless.problem).toContain('limite di sicurezza')
  expect(endless.pcs).toBeUndefined()
  expect(p.stressMarked).toBe(0)
})
