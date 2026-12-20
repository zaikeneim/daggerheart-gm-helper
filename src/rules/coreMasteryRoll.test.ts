import { describe, expect, it, vi } from 'vitest'
import type { PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { rollDuality, type DualityResult } from './dice.ts'
import { applyPcEvent } from './effects.ts'
import { hfOutcomeTracks, type HfFailureContext } from './hfHopeFeatures.ts'
import { resolveCoreMasteryArcana } from './coreMasteryRoll.ts'

const card = (id: string, name = 'Carta inventata'): PcDomainCard => ({ id, inLoadout: true, exhausted: false, tokens: 0, card: { id: `library:${id}`, name, domain: 'Arcana', type: 'Ability', level: name.startsWith('Padronanza') ? 7 : 1, recallCost: 0, text: 'Testo di prova inventato.', source: 'custom' } })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Personaggio inventato', level: 7, classId: 'sorcerer', coreRules: 'manual', hope: 3, stressMarked: 2, stressMax: 6, hpMax: 6, hpMarked: 0, domainCards: [card('arcana', "Padronanza dell'Arcano"), card('a'), card('b'), card('c')], effects: [], resources: [], ...patch })
const makeRoll = (hope = 8, fear = 3, difficulty: number | undefined = 10): DualityResult => rollDuality({ modifier: 2, advantage: 1, disadvantage: 0, difficulty, table: { hope, fear, advantageDie: 4, extra: 3 } })
function context(before: PC, roll = makeRoll(), reaction = false): { pc: PC; context: HfFailureContext } {
  const hope = !reaction && roll.withHope ? Math.min(6 - before.scars, before.hope + 1) : before.hope
  const stress = !reaction ? Math.max(0, before.stressMarked + Number(!!before.hf?.wolfForm && roll.withHope) - Number(roll.crit && before.stressMarked > 0)) : before.stressMarked
  const pc = { ...before, hope, stressMarked: stress }
  return { pc, context: { id: 'roll', actorId: before.id, rollStamp: 1, applied: true, reaction, roll, outcomeBefore: hfOutcomeTracks(before), outcomeAfter: hfOutcomeTracks(pc), fearGained: !reaction && !roll.withHope ? 1 : 0 } }
}
const resolve = (fixture = context(hero()), fear = fixture.context.fearGained) => resolveCoreMasteryArcana([fixture.pc], fear, fixture.context, 'command', true)

describe('Padronanza dell’Arcano, stesso tiro e sole conseguenze ordinarie', () => {
  it.each([10, 30])('inverte Speranza in Paura conservando successo/fallimento (Difficoltà %s)', (difficulty) => {
    const fixture = context(hero(), makeRoll(8, 3, difficulty)), before = structuredClone(fixture)
    const result = resolve(fixture, 2)
    expect(result.problem).toBeUndefined()
    expect(result.roll).toMatchObject({ hope: 3, fear: 8, total: fixture.context.roll.total, success: fixture.context.roll.success, withHope: false, crit: false, modifier: 2, extra: 3, advantageApplied: 4 })
    expect(result.roll!.outcome).toBe(difficulty === 10 ? 'successFear' : 'failFear')
    expect(result.pcs![0].hope).toBe(3)
    expect(result.pcs![0].stressMarked).toBe(2)
    expect(result.fear).toBe(3)
    expect(fixture).toEqual(before)
  })

  it('inverte Paura in Speranza sottraendo solo Paura realmente guadagnata', () => {
    const fixture = context(hero(), makeRoll(3, 8)), result = resolve(fixture, 5)
    expect(result.pcs![0].hope).toBe(4)
    expect(result.fear).toBe(4)
    expect(result.roll).toMatchObject({ hope: 8, fear: 3, withHope: true, success: true, outcome: 'successHope' })
    fixture.context.fearGained = 0
    expect(resolve(fixture, 12).fear).toBe(12)
  })

  it('rispetta i limiti di Speranza e Paura senza revocare premi mai ricevuti', () => {
    const fixture = context(hero({ hope: 6 })), result = resolve(fixture, 12)
    expect(result.pcs![0].hope).toBe(6)
    expect(result.fear).toBe(12)
    const scarred = context(hero({ hope: 3, scars: 3 }), makeRoll(3, 8))
    expect(resolve(scarred).pcs![0].hope).toBe(3)
  })

  it('conserva i costi già pagati e revoca solo il Coraggio registrato', () => {
    const fixture = context(hero({ hope: 1, stressMarked: 4 }), makeRoll(3, 8, 30))
    fixture.pc = { ...fixture.pc, hope: 2 }
    fixture.context.courageGain = 1
    const result = resolve(fixture)
    expect(result.pcs![0]).toMatchObject({ hope: 2, stressMarked: 4 })
    expect(result.pcs![0].resources!.find((resource) => resource.id === 'core:cards:use:MasteryArcanaSwap')).toMatchObject({ current: 0, refresh: 'rest' })
  })

  it('non assegna risorse ordinarie a reazioni, anche critiche', () => {
    for (const roll of [makeRoll(8, 3), makeRoll(3, 8), makeRoll(6, 6)]) {
      const fixture = context(hero(), roll, true), result = resolve(fixture, 5)
      expect(result.pcs![0]).toMatchObject({ hope: 3, stressMarked: 2, hpMarked: 0 })
      expect(result.fear).toBe(5)
    }
  })

  it('lascia immutato il critico e il recupero Stress già applicato', () => {
    const fixture = context(hero(), makeRoll(6, 6, 99)), result = resolve(fixture, 4)
    expect(result.roll).toEqual(fixture.context.roll)
    expect(result.pcs![0]).toMatchObject({ hope: fixture.pc.hope, stressMarked: fixture.pc.stressMarked })
    expect(result.fear).toBe(4)
    const extra = context(hero(), makeRoll(6, 6, 99))
    extra.pc.hope++; extra.pc.stressMarked = 0
    extra.context.outcomeAfter = hfOutcomeTracks(extra.pc)
    expect(resolve(extra, 4).pcs![0]).toMatchObject({ hope: extra.pc.hope, stressMarked: 0 })
  })

  it('mantiene assenza di Difficoltà e ogni bonus già conservato nel tiro', () => {
    const roll = rollDuality({ modifier: 2, advantage: 1, disadvantage: 0, table: { hope: 8, fear: 3, advantageDie: 4, extra: 3 } })
    const fixture = context(hero(), roll), result = resolve(fixture)
    expect(result.roll!.success).toBeUndefined()
    expect(result.roll!.outcome).toBeUndefined()
    expect(result.roll!.total).toBe(fixture.context.roll.total)
    expect(result.roll!.advantageDice).toEqual([4])
  })

  it('conserva spese di Speranza successive e gestisce il d20 Paura originale', () => {
    const fixture = context(hero())
    fixture.pc.hope--
    expect(resolve(fixture).pcs![0].hope).toBe(2)
    const vampireRoll = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 10, fearDie: 20, table: { hope: 3, fear: 19 } })
    const result = resolve(context(hero(), vampireRoll))
    expect(result.roll).toMatchObject({ hope: 19, fear: 3, total: 22, withHope: true, fearSides: 20 })
  })

  it('non riemette eventi azione né consuma una seconda volta effetti o gettoni', () => {
    const fixture = context(hero({ effects: [{ id: 'unrelated-action', name: 'Fonte inventata', source: 'Manuale', expires: 'action', conditions: [], modifiers: { evasion: 1 } }] }), makeRoll(3, 8))
    const result = resolve(fixture)
    expect(result.pcs![0].effects).toContainEqual(fixture.pc.effects![0])
  })

  it('il nuovo esito rispetta Nauseato e rimuove Scosso senza regalare Speranza', () => {
    for (const prefix of ['terra:nausea:', 'colossus:shaken:']) {
      const effect = { id: `${prefix}inventato`, name: 'Fonte inventata', source: 'Manuale', expires: 'manual' as const, conditions: [] }
      const fixture = context(hero({ effects: [effect] }), makeRoll(3, 8)), result = resolve(fixture)
      expect(result.pcs![0].hope).toBe(3)
      expect(result.pcs![0].effects!.some((entry) => entry.id === effect.id)).toBe(prefix === 'terra:nausea:')
    }
  })
})

describe('ricevute e disponibilità della Padronanza', () => {
  it('rifiuta copie insufficienti, riserva, utilizzo già speso e risorse duplicate', () => {
    const base = hero()
    for (const pc of [
      { ...base, domainCards: base.domainCards.slice(0, 3) },
      { ...base, domainCards: base.domainCards.map((owned) => ({ ...owned, inLoadout: false })) },
      { ...base, resources: [{ id: 'core:cards:use:MasteryArcanaSwap', name: 'Uso', source: 'Carta dominio', current: 0, max: 1, refresh: 'rest' as const }] },
      { ...base, resources: [0, 1].map(() => ({ id: 'same', name: 'Risorsa inventata', source: 'Manuale', current: 1, max: 1, refresh: 'manual' as const })) },
    ]) expect(resolve(context(pc)).pcs).toBeUndefined()
    expect(resolve(context(hero({ hope: 0 }), makeRoll(3, 8))).pcs).toBeTruthy()
  })

  it('deduplica lo stesso tiro anche dopo riposo, cambiando l’id del comando', () => {
    const fixture = context(hero()), first = resolve(fixture), refreshed = applyPcEvent(first.pcs![0], 'shortRest')
    // Ripresentare anche una fotografia nuova non deve permettere un secondo scambio dello stesso tiro.
    const repeated = { ...fixture.context, roll: first.roll!, outcomeBefore: hfOutcomeTracks(refreshed), outcomeAfter: hfOutcomeTracks(refreshed), fearGained: 1 }
    const result = resolveCoreMasteryArcana([refreshed], first.fear!, repeated, 'different-command', true)
    expect(result.problem).toBeTruthy()
    expect(result.pcs).toBeUndefined()
  })

  it('rifiuta una rettifica HF già registrata prima di consumare l’uso', () => {
    const fixture = context(hero())
    fixture.pc.effects!.push({ id: 'hf:hope-feature:roll', name: 'Tiro già rettificato', source: 'Inventato', expires: 'manual', conditions: [] })
    expect(resolve(fixture).problem).toContain('già stato rettificato')
  })
})

describe('validazione del contesto storico', () => {
  it('rifiuta tracce cambiate o non coerenti senza modificare input e senza RNG', () => {
    const fixture = context(hero()), rng = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('RNG non consentito') })
    try {
      for (const patch of [{ stressMarked: 3 }, { hpMarked: 1 }, { hope: NaN }, { dead: true }, { unconscious: true }, { effects: [null] as never }]) expect(resolveCoreMasteryArcana([{ ...fixture.pc, ...patch }], 0, fixture.context, 'command', true).pcs).toBeUndefined()
      const before = structuredClone(fixture)
      expect(resolve(fixture).pcs).toBeTruthy()
      expect(fixture).toEqual(before)
      expect(rng).not.toHaveBeenCalled()
    } finally { rng.mockRestore() }
  })

  it('rifiuta dati di dadi/esito falsificati, eventi e Paura non validi', () => {
    const fixture = context(hero())
    for (const roll of [
      { ...fixture.context.roll, total: 999 }, { ...fixture.context.roll, crit: true },
      { ...fixture.context.roll, withHope: false }, { ...fixture.context.roll, hope: 13 },
      { ...fixture.context.roll, modifier: NaN }, { ...fixture.context.roll, advantageApplied: 6 },
      { ...fixture.context.roll, success: false }, { ...fixture.context.roll, outcome: 'failHope' as const },
    ]) expect(resolveCoreMasteryArcana([fixture.pc], 0, { ...fixture.context, roll }, 'command', true).pcs).toBeUndefined()
    for (const fear of [-1, 13, 1.5, NaN]) expect(resolve(fixture, fear).pcs).toBeUndefined()
    expect(resolveCoreMasteryArcana([fixture.pc], 0, fixture.context, '', true).pcs).toBeUndefined()
    expect(resolveCoreMasteryArcana([fixture.pc], 0, fixture.context, 'command', false).pcs).toBeUndefined()
    expect(resolveCoreMasteryArcana([fixture.pc, fixture.pc], 0, fixture.context, 'command', true).pcs).toBeUndefined()
    expect(resolveCoreMasteryArcana(null as never, 0, fixture.context, 'command', true).pcs).toBeUndefined()
    expect(resolveCoreMasteryArcana([fixture.pc], 0, null as never, 'command', true).pcs).toBeUndefined()
  })

  it('rifiuta premi o conseguenze extra senza inventare un ripristino', () => {
    const fixture = context(hero())
    expect(resolve({ ...fixture, context: { ...fixture.context, fearGained: 1 } }).pcs).toBeUndefined()
    const noReward = context(hero())
    noReward.pc.hope = 3; noReward.context.outcomeAfter.hope = 3
    expect(resolve(noReward).problem).toContain('Scosso')
    const staleFear = context(hero(), makeRoll(3, 8))
    expect(resolve(staleFear, 0).pcs).toBeUndefined()
  })

  it('Lupo: applica o revoca soltanto lo Stress ordinario; nessun dado Furia implicito', () => {
    const wolf = hero({ hf: { transformation: 'werewolf', wolfForm: true } })
    const gained = resolve(context(wolf, makeRoll(3, 8)))
    expect(gained.pcs![0].stressMarked).toBe(3)
    const removed = resolve(context(wolf, makeRoll(8, 3)))
    expect(removed.pcs![0].stressMarked).toBe(2)
    const danger = context({ ...wolf, stressMarked: 5 }, makeRoll(3, 8))
    expect(resolve(danger).problem).toContain('Furia Ululante')
    expect(danger.pc.resources).toEqual([])
  })
})
