import { describe, expect, it } from 'vitest'
import type { AdversaryTemplate, Countdown } from '../types.ts'
import { tickCountdown, dynamicTicks } from './countdown.ts'
import { markStress, minionsDefeated, hordeIsWeakened, resolveDamage, severityOf } from './damage.ts'
import { parseDice, rollD20, rollDamage, rollDuality, withProficiency } from './dice.ts'
import { baseBattlePoints, computeBudget, entryCost } from './encounter.ts'

/** RNG che restituisce in sequenza i valori dei dadi desiderati */
function scripted(values: { value: number; sides: number }[]) {
  let i = 0
  return () => {
    const v = values[i++ % values.length]
    return (v.value - 1) / v.sides + 1e-9
  }
}

const adv = (over: Partial<AdversaryTemplate>): AdversaryTemplate => ({
  id: over.id ?? 'x',
  name: 'Test',
  tier: 1,
  type: 'Standard',
  description: '',
  motives: '',
  difficulty: 12,
  major: 5,
  severe: 10,
  hp: 4,
  stress: 2,
  atk: 1,
  attackName: 'Colpo',
  range: 'Melee',
  damage: '1d6+1',
  damageType: 'phy',
  experiences: [],
  features: [],
  source: 'custom',
  ...over,
})

describe('dadi', () => {
  it('interpreta espressioni di danno', () => {
    expect(parseDice('2d8+3')).toEqual({ dice: [{ count: 2, sides: 8 }], modifier: 3 })
    expect(parseDice('d20')).toEqual({ dice: [{ count: 1, sides: 20 }], modifier: 0 })
    expect(parseDice('7')).toEqual({ dice: [], modifier: 7 })
    expect(parseDice('1d4+2d6−1')).toEqual({ dice: [{ count: 1, sides: 4 }, { count: 2, sides: 6 }], modifier: -1 })
    expect(parseDice('abc')).toBeNull()
  })

  it('danno critico: massimo dei dadi + tiro normale', () => {
    // esempio del manuale: 2d8+2 critico, tiro 5 e 7 -> 16 + 12 + 2 = 30
    const r = rollDamage('2d8+2', true, scripted([{ value: 5, sides: 8 }, { value: 7, sides: 8 }]))
    expect(r?.total).toBe(30)
  })

  it('applica la Competenza ai dadi arma', () => {
    expect(withProficiency('d8+2', 3)).toBe('3d8+2')
    expect(withProficiency('1d10', 2)).toBe('2d10')
  })

  it('distingue gli esiti dei Dadi della Dualità', () => {
    const roll = (hope: number, fear: number, difficulty: number) =>
      rollDuality({ modifier: 2, advantage: 0, disadvantage: 0, difficulty }, scripted([{ value: hope, sides: 12 }, { value: fear, sides: 12 }]))
    expect(roll(3, 6, 15).outcome).toBe('failFear')
    expect(roll(6, 3, 15).outcome).toBe('failHope')
    expect(roll(5, 9, 15).outcome).toBe('successFear')
    expect(roll(10, 6, 15).outcome).toBe('successHope')
    // doppio: critico anche sotto la Difficoltà
    expect(roll(2, 2, 15).outcome).toBe('crit')
  })

  it('vantaggio e svantaggio si annullano', () => {
    const r = rollDuality({ modifier: 0, advantage: 1, disadvantage: 1 }, scripted([{ value: 4, sides: 12 }, { value: 5, sides: 12 }]))
    expect(r.advantageDice).toHaveLength(0)
    expect(r.total).toBe(9)
  })

  it('il 20 naturale del GM è sempre un successo', () => {
    const r = rollD20({ modifier: -4, advantage: 0, target: 30 }, scripted([{ value: 20, sides: 20 }]))
    expect(r.crit).toBe(true)
    expect(r.success).toBe(true)
  })

  it('vantaggio del GM: tiene il d20 più alto', () => {
    const r = rollD20({ modifier: 1, advantage: 1 }, scripted([{ value: 4, sides: 20 }, { value: 15, sides: 20 }]))
    expect(r.kept).toBe(15)
    expect(r.total).toBe(16)
  })
})

describe('danni', () => {
  it('confronta con le soglie (esempio guardiano 8/16)', () => {
    expect(severityOf(16, 8, 16)).toBe('severe')
    expect(severityOf(8, 8, 16)).toBe('major')
    expect(severityOf(7, 8, 16)).toBe('minor')
    expect(severityOf(0, 8, 16)).toBe('none')
    expect(severityOf(32, 8, 16, true)).toBe('massive')
  })

  it('lo Slot Armatura riduce di una soglia, ma non il danno diretto', () => {
    expect(resolveDamage({ amount: 9, major: 8, severe: 16, useArmor: true }).hp).toBe(1)
    expect(resolveDamage({ amount: 9, major: 8, severe: 16, useArmor: true, direct: true }).hp).toBe(2)
    expect(resolveDamage({ amount: 3, major: 8, severe: 16, useArmor: true }).hp).toBe(0)
  })

  it('la resistenza dimezza prima delle soglie', () => {
    const r = resolveDamage({ amount: 26, major: 10, severe: 20, resistance: 'resistant' })
    expect(r.effectiveDamage).toBe(13)
    expect(r.severity).toBe('major')
    expect(resolveDamage({ amount: 26, major: 10, severe: 20, resistance: 'immune' }).hp).toBe(0)
  })

  it('Stress in eccesso diventa 1 PF', () => {
    expect(markStress({ marked: 5, max: 6 }, 1)).toEqual({ stressMarked: 6, hpOverflow: 0 })
    expect(markStress({ marked: 5, max: 6 }, 2)).toEqual({ stressMarked: 6, hpOverflow: 1 })
    expect(markStress({ marked: 6, max: 6 }, 3)).toEqual({ stressMarked: 6, hpOverflow: 1 })
  })

  it('Gregari e Orde', () => {
    expect(minionsDefeated(6, 3)).toBe(3)
    expect(minionsDefeated(2, 3)).toBe(1)
    expect(hordeIsWeakened(3, 6)).toBe(true)
    expect(hordeIsWeakened(2, 5)).toBe(false)
    expect(hordeIsWeakened(3, 5)).toBe(true)
  })
})

describe('battle points', () => {
  it('budget base = 3 × PG + 2', () => {
    expect(baseBattlePoints(3)).toBe(11)
    expect(baseBattlePoints(5)).toBe(17)
  })

  it('costi per tipo, Gregari a gruppi', () => {
    expect(entryCost(adv({ type: 'Solo' }), 1, 4)).toBe(5)
    expect(entryCost(adv({ type: 'Minion' }), 8, 4)).toBe(2)
    expect(entryCost(adv({ type: 'Minion' }), 5, 4)).toBe(2)
  })

  it('esempio del manuale: 4 PG, scontro più facile', () => {
    const lib = new Map([
      ['b', adv({ id: 'b', type: 'Bruiser' })],
      ['s', adv({ id: 's', type: 'Standard' })],
      ['m', adv({ id: 'm', type: 'Minion' })],
    ])
    const b = computeBudget(4, 1, ['easier'], [
      { templateId: 'b', count: 2 },
      { templateId: 's', count: 2 },
      { templateId: 'm', count: 4 },
    ], (id) => lib.get(id))
    expect(b.budget).toBe(13)
    expect(b.spent).toBe(13)
    expect(b.remaining).toBe(0)
  })
})

describe('countdown', () => {
  const base: Countdown = {
    id: 'c', name: 'Test', start: 3, current: 3, mode: 'standard', kind: 'normal',
    longTerm: false, trigger: '', beats: {}, triggeredTimes: 0,
  }

  it('scatta a 0', () => {
    const r = tickCountdown({ ...base, current: 1 }, 1)
    expect(r.triggered).toBe(true)
    expect(r.countdown.current).toBe(0)
  })

  it('loop, crescente e decrescente ripartono', () => {
    expect(tickCountdown({ ...base, mode: 'loop', current: 1 }, 1).countdown.current).toBe(3)
    expect(tickCountdown({ ...base, mode: 'increasing', current: 1 }, 1).countdown.start).toBe(4)
    const dec = tickCountdown({ ...base, mode: 'decreasing', start: 1, current: 1 }, 1)
    expect(dec.finished).toBe(true)
  })

  it('avanzamento dinamico progresso/conseguenza', () => {
    expect(dynamicTicks({ ...base, kind: 'progress' }, 'crit')).toBe(3)
    expect(dynamicTicks({ ...base, kind: 'consequence' }, 'failFear')).toBe(3)
    expect(dynamicTicks({ ...base, kind: 'consequence' }, 'successHope')).toBe(0)
  })
})

describe('dadi tirati al tavolo', () => {
  const noRng = () => {
    throw new Error('con i dadi del tavolo non si tira')
  }

  it('usa i valori inseriti: esito, Speranza o Paura, critico', () => {
    const fear = rollDuality({ modifier: 1, advantage: 0, disadvantage: 0, difficulty: 12, table: { hope: 4, fear: 9 } }, noRng)
    expect(fear).toMatchObject({ hope: 4, fear: 9, total: 14, withHope: false, outcome: 'successFear' })
    const crit = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 30, table: { hope: 6, fear: 6 } }, noRng)
    expect(crit).toMatchObject({ crit: true, withHope: true, outcome: 'crit' })
  })

  it('d6 di vantaggio o svantaggio e dadi extra inseriti a mano', () => {
    const adv = rollDuality({ modifier: 0, advantage: 2, disadvantage: 0, extraDice: 'd6', table: { hope: 3, fear: 2, advantageDie: 5, extra: 4 } }, noRng)
    expect(adv).toMatchObject({ advantageDice: [5], advantageApplied: 5, extra: 4, total: 14 })
    const dis = rollDuality({ modifier: 0, advantage: 0, disadvantage: 1, table: { hope: 3, fear: 2, advantageDie: 5 } }, noRng)
    expect(dis).toMatchObject({ advantageApplied: -5, total: 0 })
  })
})
