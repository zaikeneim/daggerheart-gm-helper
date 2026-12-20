import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC, Weapon } from '../types.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
import { versatileProfile, weaponProperty, weaponPropertyStatus } from './weaponProperties.ts'
import { consumablePlan } from './consumableChoices.ts'

/** Armi, avversari e testi inventati; solo i titoli delle proprietà vengono dal manuale. */
const weapon = (feature: string, damage = 'd8'): Weapon => ({ id: 'w', name: 'Arma inventata', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage, damageType: 'phy', burden: 1, feature, source: 'custom' })
const hero = (feature: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe', coreRules: 'manual', hope: 4, stressMax: 6, stressMarked: 2, hpMax: 6, hpMarked: 2, effects: [], primaryWeapon: weapon(feature), ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['e', 'f', 'g'].map((id) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 8, stress: 4, difficulty: 10, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) })
const context = (rolls: number[], patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'atk', ownerId: 'p', combatId: 'c', targetId: 'e', weaponId: 'w', roll: { hope: 8, fear: 2, total: 12, modifier: 2, extra: 0, advantageDice: [], advantageApplied: 0, withHope: true, crit: false, success: true }, damage: { expr: `${rolls.length}d8+1`, rolls, modifier: 1, bonusFromCrit: 0, total: rolls.reduce((a, b) => a + b, 1) }, magic: false, damageType: 'phy', meleeWeapon: true, weaponDice: rolls.length, used: [], ...patch })
const use = (pc: PC, ctx: AttackMomentContext, request: Partial<AttackMomentRequest> & Pick<AttackMomentRequest, 'kind'>, combat: Combat | null = fight()) => resolveAttackMoment([pc], combat, ctx, { confirmed: true, hitConfirmed: true, ...request })

describe('riconoscimento delle proprietà', () => {
  it('solo dal titolo della caratteristica, IT/EN; il resto è segnalato da risolvere al tavolo', () => {
    expect(weaponProperty(weapon('Massiccio: testo inventato'))).toBe('massive')
    expect(weaponProperty(weapon('Brutal: invented text'))).toBe('brutal')
    expect(weaponProperty(weapon('Testo che parla di colpi letali'))).toBeUndefined()
    expect(weaponPropertyStatus(weapon('Esplosivo: testo inventato'), false)).toEqual({ name: 'Esplosivo', automated: false })
    expect(weaponPropertyStatus(weapon('Pesante: −1 all’Evasione'), true)).toEqual({ name: 'Pesante', automated: true })
  })
  it('Versatile: secondo profilo tratto, portata e danno', () => {
    expect(versatileProfile(weapon('Versatile: testo inventato — Presenza, Mischia, d8.'))).toEqual({ trait: 'Presence', range: 'Melee', damage: 'd8' })
    expect(versatileProfile(weapon('Versatile: invented — Knowledge, Close, d10+2'))).toEqual({ trait: 'Knowledge', range: 'Close', damage: 'd10+2' })
    expect(versatileProfile(weapon('Versatile: profilo incompleto'))).toBeUndefined()
  })
})

describe('proprietà sul danno già tirato', () => {
  it('Massiccio/Potente: dado aggiunto, scartato il più basso', () => {
    const pc = hero('Potente: testo inventato')
    expect(use(pc, context([2, 6]), { kind: 'weapon-massive', values: [7] }).context?.damage).toMatchObject({ rolls: [7, 6], total: 14 })
    expect(use(pc, context([2, 6]), { kind: 'weapon-massive', values: [1] }).context?.damage.total).toBe(9)
  })
  it('Brutale aggiunge un dado per ogni massimo senza ricorsione; Ricorsivo continua sui nuovi massimi', () => {
    const brutal = use(hero('Brutale: testo inventato'), context([8, 3]), { kind: 'weapon-brutal', values: [8] })
    expect(brutal.context?.damage).toMatchObject({ rolls: [8, 3, 8], total: 20 })
    const recursive = use(hero('Ricorsivo: testo inventato'), context([8, 3]), { kind: 'weapon-brutal', values: [8, 8, 2] })
    expect(recursive.context?.damage).toMatchObject({ rolls: [8, 3, 8, 8, 2], total: 30 })
    expect(use(hero('Ricorsivo: testo inventato'), context([8, 3]), { kind: 'weapon-brutal', values: [8] }).problem).toBeTruthy()
    expect(availableAttackMoments(hero('Brutale: testo inventato'), context([7, 3])).some((c) => c.id === 'weapon-brutal')).toBe(false)
  })
  it('Seghettato e Tracciante: gli 1 dei dadi dell’arma valgono 8 o 6', () => {
    expect(use(hero('Seghettato: testo inventato'), context([1, 4]), { kind: 'weapon-serrated' }).context?.damage.total).toBe(13)
    expect(use(hero('Tracciante: testo inventato'), context([1, 1]), { kind: 'weapon-serrated' }).context?.damage.total).toBe(13)
  })
  it('Letale: 1 PF aggiuntivo solo dopo danno Grave confermato; Spaventosa: 1 Stress al bersaglio', () => {
    const pc = hero('Letale: testo inventato')
    expect(use(pc, context([5, 5]), { kind: 'weapon-deadly' }).problem).toContain('Grave')
    expect(use(pc, context([5, 5]), { kind: 'weapon-deadly', severeConfirmed: true }).combat?.adversaries[0].hpMarked).toBe(1)
    expect(use(hero('Spaventosa: testo inventato'), context([5, 5]), { kind: 'weapon-scary' }).combat?.adversaries[0].stressMarked).toBe(1)
  })
  it('Rapido e Rimbalzo: bersagli aggiuntivi con lo stesso tiro, uno Stress ciascuno', () => {
    const quick = use(hero('Rapido: testo inventato'), context([3, 4]), { kind: 'weapon-quick', targets: ['f'] })
    expect(quick.pcs?.[0].stressMarked).toBe(3); expect(quick.combat?.adversaries[1].hpMarked).toBe(2)
    const bounce = use(hero('Rimbalzo: testo inventato'), context([3, 4]), { kind: 'weapon-bouncing', targets: ['f', 'g'] })
    expect(bounce.pcs?.[0].stressMarked).toBe(4); expect(bounce.combat?.adversaries.map((a) => a.hpMarked)).toEqual([0, 2, 2])
  })
  it('Doloroso costa Stress a chi attacca; Rinvigorente e Risucchio Vitale recuperano col massimo del dado', () => {
    expect(use(hero('Doloroso: testo inventato'), context([3, 4]), { kind: 'weapon-painful' }).pcs?.[0].stressMarked).toBe(3)
    expect(use(hero('Rinvigorente: testo inventato'), context([3, 4]), { kind: 'weapon-invigorating', values: [4] }).pcs?.[0].stressMarked).toBe(1)
    expect(use(hero('Rinvigorente: testo inventato'), context([3, 4]), { kind: 'weapon-invigorating', values: [3] }).pcs?.[0].stressMarked).toBe(2)
    expect(use(hero('Risucchio Vitale: testo inventato'), context([3, 4]), { kind: 'weapon-lifesteal', values: [6], heal: 'hp' }).pcs?.[0].hpMarked).toBe(1)
    expect(use(hero('Risucchio Vitale: testo inventato'), context([3, 4]), { kind: 'weapon-lifesteal', values: [6] }).problem).toBeTruthy()
  })
  it('solo con l’arma usata nel tiro', () => {
    expect(availableAttackMoments(hero('Spaventosa: testo inventato'), context([3, 4], { weaponId: 'altra' })).some((c) => c.id.startsWith('weapon-'))).toBe(false)
  })
})

describe('consumabili', () => {
  it('recupero immediato, alternativa esplicita da scegliere, condizioni come promemoria', () => {
    expect(consumablePlan('Libera 1d4 PF').kind).toBe('immediate')
    const choice = consumablePlan('Libera 1d4 PF o 1d4 Stress')
    expect(choice).toEqual({ kind: 'choice', options: [[{ track: 'hp', sign: -1, amount: '1d4' }], [{ track: 'stress', sign: -1, amount: '1d4' }]] })
    expect(consumablePlan('Quando entri in combattimento libera 1 PF').kind).toBe('assisted')
    expect(consumablePlan('').kind).toBe('none')
  })
})
