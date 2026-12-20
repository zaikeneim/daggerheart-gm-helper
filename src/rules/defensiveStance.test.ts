import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { defensiveAttackAdvantage, defensiveStanceAvailable } from './defensiveStance.ts'

const martial = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Artista inventato', classId: 'brawler', subclass: 'Artista Marziale', level: 2, hf: { activeStance: 'defensive', stances: ['defensive'], focus: 2 }, ...patch })
const enemy = (patch: Partial<AdversaryInstance> = {}): AdversaryInstance => ({ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 3, atk: 0 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, activations: 0, tokens: 0, notes: '', ...patch })
const fight = (actor = enemy()): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [actor] })
const request = (patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: '8', confirmedTargets: false, melee: true, tableRolls: [17, 4], ...patch })

describe('Posa Difensiva: attacco avversario contro un solo PG', () => {
  it('richiede posa conosciuta e attiva, rango 2, Artista Marziale capace anche multiclassato', () => {
    expect(defensiveStanceAvailable(martial())).toBe(true)
    expect(defensiveStanceAvailable(martial({ classId: 'wizard', subclass: 'Scuola della Guerra', multiclass: { classId: 'brawler', subclass: 'Martial Artist', spellcastTrait: '' } }))).toBe(true)
    for (const pc of [martial({ level: 1 }), martial({ dead: true }), martial({ unconscious: true }), martial({ hpMarked: 6, hpMax: 6 }), martial({ subclass: 'Juggernaut' }), martial({ classId: 'warrior', subclass: 'Chiamata del Coraggio' }), martial({ hf: { activeStance: 'defensive', stances: [] } }), martial({ hf: { activeStance: null, stances: ['defensive'] } })]) expect(defensiveStanceAvailable(pc)).toBe(false)
    expect(defensiveStanceAvailable(martial({ coreRules: 'manual' }))).toBe(true)
  })

  it.each([-1, 0, 1] as const)('combina Difensiva con vantaggio %s senza sommare ulteriori dadi', (advantage) => {
    const effective = advantage === 1 ? 0 : -1
    expect(defensiveAttackAdvantage(martial(), advantage, true)).toBe(effective)
    const out = prepareAdversaryAttack(fight(), [martial()], 4, 'a', request({ advantage, tableRolls: effective === 0 ? [17] : [17, 4] }))
    expect(out.effectiveAdvantage).toBe(effective)
    expect(out.roll?.kept).toBe(effective === 0 ? 17 : 4)
    expect(out.roll?.rolls.length).toBe(effective === 0 ? 1 : 2)
    expect(out.defensiveStress).toBe(0)
  })

  it('ranged o posa non disponibile mantengono il modificatore dichiarato', () => {
    expect(defensiveAttackAdvantage(martial(), 1, false)).toBe(1)
    expect(defensiveAttackAdvantage(martial({ level: 1 }), 0, true)).toBe(0)
    expect(prepareAdversaryAttack(fight(), [martial()], 4, 'a', request({ melee: false, tableRolls: [17] })).effectiveAdvantage).toBe(0)
  })

  it('ignora Difensiva pagando un solo Stress insieme ai costi della caratteristica prima del tiro', () => {
    const c = fight(), p = martial(), before = structuredClone({ c, p })
    const out = prepareAdversaryAttack(c, [p], 4, 'a', request({ ignoreDefensiveStress: true, stress: 1, fear: 1, tableRolls: [17] }))
    expect(out).toMatchObject({ effectiveAdvantage: 0, defensiveStress: 1, fear: 3 })
    expect(out.combat?.adversaries[0]).toMatchObject({ stressMarked: 2, activations: 1 })
    expect({ c, p }).toEqual(before)
    expect(defensiveAttackAdvantage(p, 1, true, true)).toBe(1)
  })

  it('anche attacchi di reazione e danni magici rispettano Difensiva in Mischia', () => {
    const a = enemy(), c = fight({ ...a, template: { ...a.template, damageType: 'mag' } })
    const out = prepareAdversaryAttack(c, [martial()], 4, 'a', request({ mode: 'reaction', ignoreDefensiveStress: true, tableRolls: [17] }))
    expect(out.effectiveAdvantage).toBe(0)
    expect(out.combat?.adversaries[0]).toMatchObject({ stressMarked: 1, activations: 0, acted: false })
    expect(prepareAdversaryAttack(c, [martial()], 4, 'a', request({ mode: 'reaction' })).effectiveAdvantage).toBe(-1)
  })

  it('costituisce un costo atomico: Stress totale insufficiente non spende Paura, non attiva e non tira', () => {
    const c = fight(enemy({ stressMarked: 2 })), rng = vi.fn(() => 0.9)
    const out = prepareAdversaryAttack(c, [martial()], 4, 'a', request({ stress: 1, fear: 2, ignoreDefensiveStress: true, tableRolls: undefined }), rng)
    expect(out.problem).toMatch(/Stress/)
    expect(out.combat).toBeUndefined()
    expect(c.adversaries[0]).toMatchObject({ stressMarked: 2, activations: 0 })
    expect(rng).not.toHaveBeenCalled()
  })

  it('non trasforma costi Stress malformati in un totale valido aggiungendo il costo di Difensiva', () => {
    const c = fight(), rng = vi.fn(() => 0.9)
    for (const stress of [-1, NaN, Infinity, '1', Number.MAX_SAFE_INTEGER]) {
      const out = prepareAdversaryAttack(c, [martial()], 4, 'a', request({ stress, ignoreDefensiveStress: true, tableRolls: undefined } as unknown as Partial<AdversaryAttackRequest>), rng)
      expect(out.combat).toBeUndefined()
      expect(out.problem).toMatch(/Costi/)
    }
    expect(rng).not.toHaveBeenCalled()
    expect(c.adversaries[0].stressMarked).toBe(0)
  })

  it('valida i dadi fisici in base al modificatore effettivo e al d12 di Prosciugato', () => {
    const rng = vi.fn(() => 0.9), c = fight()
    expect(prepareAdversaryAttack(c, [martial()], 4, 'a', request({ tableRolls: [17] }), rng).problem).toMatch(/due valori/)
    expect(prepareAdversaryAttack(c, [martial()], 4, 'a', request({ advantage: 1 }), rng).problem).toMatch(/un valore/)
    const drained = fight(enemy({ marks: [{ kind: 'drained', pcId: 'other' }] }))
    expect(prepareAdversaryAttack(drained, [martial()], 4, 'a', request({ tableRolls: [12, 3] }), rng).roll?.kept).toBe(3)
    expect(prepareAdversaryAttack(drained, [martial()], 4, 'a', request({ tableRolls: [17, 3] }), rng).problem).toMatch(/d12/)
    expect(rng).not.toHaveBeenCalled()
  })

  it('rifiuta scelte malformate o il pagamento senza Difensiva applicabile prima dei costi e del RNG', () => {
    const rng = vi.fn(() => 0.9), c = fight()
    for (const patch of [{ melee: 'yes' }, { ignoreDefensiveStress: 1 }, { ignoreDefensiveStress: true, melee: false }]) {
      const out = prepareAdversaryAttack(c, [martial()], 4, 'a', request({ ...patch, tableRolls: undefined } as unknown as Partial<AdversaryAttackRequest>), rng)
      expect(out.combat).toBeUndefined()
      expect(out.problem).toMatch(/Difensiva|Mischia/)
    }
    expect(prepareAdversaryAttack(c, [martial({ level: 1 })], 4, 'a', request({ ignoreDefensiveStress: true, tableRolls: undefined }), rng).combat).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })

  it('rifiuta il tiro condiviso in Mischia con Difensiva senza penalizzare silenziosamente gli altri bersagli', () => {
    const rng = vi.fn(() => 0.9), pcs = [martial(), martial({ id: 'q', hf: {} })], c = fight()
    for (const ignoreDefensiveStress of [false, true]) {
      const out = prepareAdversaryAttack(c, pcs, 4, 'a', request({ targets: ['p', 'q'], confirmedTargets: true, ignoreDefensiveStress, tableRolls: undefined }), rng)
      expect(out.problem).toBe('Difensiva richiede una risoluzione assistita per bersagli multipli: risolvi i tiri al tavolo.')
      expect(out.combat).toBeUndefined()
    }
    expect(prepareAdversaryAttack(c, pcs, 4, 'a', request({ targets: ['p', 'q'], confirmedTargets: true, melee: false, tableRolls: [17] })).targets).toHaveLength(2)
    expect(rng).not.toHaveBeenCalled()
  })

  it('Attacco in Massa conserva lo svantaggio ma non paga lo Stress solo per il capogruppo', () => {
    const a = enemy(), template = { ...a.template, type: 'Minion' as const }
    const c = { ...fight(), adversaries: [{ ...a, template }, { ...a, id: 'b', template }] }, rng = vi.fn(() => 0.9)
    const shared = request({ groupIds: ['a', 'b'], confirmed: true, damage: '3' })
    const ignored = prepareAdversaryAttack(c, [martial()], 4, 'a', { ...shared, ignoreDefensiveStress: true, tableRolls: undefined }, rng)
    expect(ignored.problem).toMatch(/Stress di ogni attaccante al tavolo/)
    expect(ignored.combat).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    const disadvantaged = prepareAdversaryAttack(c, [martial()], 4, 'a', shared, rng)
    expect(disadvantaged).toMatchObject({ effectiveAdvantage: -1, defensiveStress: 0, count: 2, damage: '6' })
    expect(disadvantaged.roll?.kept).toBe(4)
    expect(disadvantaged.combat?.adversaries.map((actor) => actor.stressMarked)).toEqual([0, 0])
  })

  it('Non Questa Volta conserva lo svantaggio effettivo catturato e non ripaga Stress o attivazioni', () => {
    const p = martial(), wizard = { ...newPc(), id: 'w', name: 'Mago inventato', classId: 'wizard' as const, subclass: 'Scuola della Guerra', hope: 3 }
    const out = prepareAdversaryAttack(fight(), [p, wizard], 4, 'a', request({ ignoreDefensiveStress: true, tableRolls: [17] }))
    const context: AttackDefenseContext = { id: 'event', combatId: 'c', enemyId: 'a', roll: out.roll!, targets: out.targets!, damageExpr: '8', damageInst: enemy(), advantage: out.effectiveAdvantage!, attackSides: 20, meleeTargets: [p.id], appliedIds: [] }
    const rerolled = resolveAttackDefense([p, wizard], out.combat!, context, { ownerId: 'w', kind: 'wizard-attack', confirmed: true, tableAttack: [12] })
    expect(rerolled.context?.roll.rolls).toEqual([12])
    expect(rerolled.combat?.adversaries[0]).toMatchObject({ stressMarked: 1, activations: 1 })
    expect(rerolled.pcs?.find((pc) => pc.id === 'w')?.hope).toBe(0)
    const disadvantaged = prepareAdversaryAttack(fight(), [p, wizard], 4, 'a', request())
    const again = resolveAttackDefense([p, wizard], disadvantaged.combat!, { ...context, roll: disadvantaged.roll!, advantage: disadvantaged.effectiveAdvantage!, targets: disadvantaged.targets! }, { ownerId: 'w', kind: 'wizard-attack', confirmed: true, tableAttack: [20, 2] })
    expect(again.context?.roll).toMatchObject({ kept: 2, crit: false })
    expect(again.combat?.adversaries[0].stressMarked).toBe(0)
  })
})
