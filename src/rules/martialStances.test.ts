import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, MartialStanceId, PC } from '../types.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
import { martialStanceActive } from './martialHit.ts'
import { prepareCooperation, settleCooperation } from './cooperation.ts'
import { cooperativeAttackMoments, cooperativeMomentContext, resolveCooperativeAttackMoment } from './cooperativeAssassin.ts'

/** Artista Marziale, compagno e avversari inventati. */
const traits = { agility: 0, strength: 2, finesse: 0, instinct: -1, presence: 0, knowledge: 0 }
const artist = (stance: MartialStanceId, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'm', name: 'Artista', classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'mastery', level: 8, coreRules: 'manual', hope: 4, stressMax: 6, stressMarked: 0, traits, effects: [], hf: { stances: [stance], activeStance: stance, focus: 2 }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['e', 'f'].map((id) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 8, stress: 4, difficulty: 10, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) })
const context = (stance: MartialStanceId, patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'atk', ownerId: 'm', combatId: 'c', targetId: 'e', roll: { hope: 8, fear: 2, total: 12, modifier: 2, extra: 0, advantageDice: [], advantageApplied: 0, withHope: true, crit: false, success: true }, damage: { expr: '2d8+2', rolls: [1, 5], modifier: 2, bonusFromCrit: 0, total: 8 }, magic: false, damageType: 'phy', meleeWeapon: true, weaponDice: 2, used: [], martialStance: stance, ...patch })
const use = (pc: PC, ctx: AttackMomentContext, request: Partial<AttackMomentRequest> & Pick<AttackMomentRequest, 'kind'>, combat: Combat | null = fight()) => resolveAttackMoment([pc], combat, ctx, { confirmed: true, hitConfirmed: true, ...request })

describe('pose sul colpo riuscito', () => {
  it('Favorita aggiunge un tratto positivo come bonus fisso, non raddoppiato dal critico', () => {
    const pc = artist('favored'), done = use(pc, context('favored'), { kind: 'stance-favored', trait: 'strength' })
    expect(done.context?.damage).toMatchObject({ total: 10, modifier: 4, rolls: [1, 5] })
    expect(use(pc, context('favored'), { kind: 'stance-favored', trait: 'instinct' }).problem).toContain('positivo')
    // posa cambiata dopo il tiro: nessun beneficio retroattivo
    expect(availableAttackMoments(pc, context('reliable')).some((c) => c.id === 'stance-favored')).toBe(false)
  })
  it('Aggressiva tira un dado dell’arma in più e scarta il più basso', () => {
    const pc = artist('aggressive')
    expect(use(pc, context('aggressive'), { kind: 'stance-aggressive', values: [6] }).context?.damage).toMatchObject({ rolls: [6, 5], total: 13 })
    expect(use(pc, context('aggressive'), { kind: 'stance-aggressive', values: [1] }).context?.damage.total).toBe(8)
    expect(use(pc, context('aggressive'), { kind: 'stance-aggressive', values: [9] }).problem).toBeTruthy()
  })
  it('Stringente conta gli 1 come massimo del dado, solo sui dadi con 1', () => {
    const pc = artist('exacting')
    expect(use(pc, context('exacting'), { kind: 'stance-exacting' }).context?.damage).toMatchObject({ rolls: [8, 5], total: 15 })
    expect(use(pc, context('exacting'), { kind: 'stance-exacting', indices: [1] }).problem).toContain('1')
    expect(availableAttackMoments(pc, context('exacting', { damage: { expr: '2d8', rolls: [3, 5], modifier: 0, bonusFromCrit: 0, total: 8 } })).some((c) => c.id === 'stance-exacting')).toBe(false)
  })
  it('Ultraterrena sceglie il tipo di danno senza cambiare l’importo', () => {
    const done = use(artist('otherworldly'), context('otherworldly'), { kind: 'stance-otherworldly', damageType: 'mag' })
    expect(done.context).toMatchObject({ damageType: 'mag', magic: true }); expect(done.context?.damage.total).toBe(8)
  })
  it('Uncinante in Mischia: 1 Stress o 1 Focus, Immobilizza o getta il bersaglio', () => {
    const pc = artist('grappling')
    const stress = use(pc, context('grappling'), { kind: 'stance-grappling', grapple: 'restrained' })
    expect(stress.pcs?.[0].stressMarked).toBe(1)
    expect(stress.combat?.adversaries[0].effects?.[0].conditions).toEqual(['restrained'])
    const focus = use(pc, context('grappling'), { kind: 'stance-grappling', grapple: 'thrown', comboFocus: true })
    expect(focus.pcs?.[0]).toMatchObject({ stressMarked: 0, hf: { focus: 1 } }); expect(focus.combat?.adversaries[0].effects ?? []).toEqual([])
    expect(availableAttackMoments(pc, context('grappling', { meleeWeapon: false })).some((c) => c.id === 'stance-grappling')).toBe(false)
  })
  it('Rapida: stesso tiro e danno contro un’altra creatura, pagando 1 Focus o 1 Stress', () => {
    const pc = artist('quick'), done = use(pc, context('quick'), { kind: 'stance-quick', targets: ['f'], comboFocus: true })
    expect(done.problem).toBeUndefined()
    expect(done.combat?.adversaries[1].hpMarked).toBe(2)
    expect(done.pcs?.[0]).toMatchObject({ stressMarked: 0, hf: { focus: 1 } })
    expect(use(artist('quick', { hf: { stances: ['quick'], activeStance: 'quick', focus: 0 } }), context('quick'), { kind: 'stance-quick', targets: ['f'], comboFocus: true }).problem).toContain('Focus')
  })
})

describe('pose prima del tiro e rango', () => {
  it('Affinata e Isolante richiedono posa conosciuta, attiva e del rango raggiunto', () => {
    expect(martialStanceActive(artist('honed'), 'honed')).toBe(true)
    expect(martialStanceActive(artist('honed', { level: 5 }), 'honed')).toBe(false)
    expect(martialStanceActive(artist('isolating', { hf: { stances: [], activeStance: 'isolating', focus: 1 } }), 'isolating')).toBe(false)
    expect(martialStanceActive(artist('isolating', { subclass: 'Juggernaut' }), 'isolating')).toBe(false)
  })
})

describe('pose sul contributo cooperativo', () => {
  it('Favorita modifica soltanto i dadi dell’Artista nel Combinato', () => {
    const partner: PC = { ...newPc(), id: 'b', name: 'Compagno', coreRules: 'manual', hope: 5, traits }
    const pcs = [artist('favored', { hope: 6 }), partner]
    const actors = ['m', 'b'].map((id) => ({ id, trait: 'agility' as const, modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 3 }, ...(id === 'm' ? { attack: true } : {}) }))
    const draft = prepareCooperation(pcs, { id: 'coop', mode: 'tag', difficulty: 10, confirmed: true, actors }).draft!
    const settled = settleCooperation(draft, pcs, 0)
    const ctx = cooperativeMomentContext(draft, settled.pcs![0], settled.roll!, { expr: '1d8', rolls: [4], modifier: 0, bonusFromCrit: 0, total: 4 }, 'phy')!
    expect(cooperativeAttackMoments(settled.pcs![0], ctx, settled.pcs!).map((c) => c.id)).toContain('stance-favored')
    expect(resolveCooperativeAttackMoment(settled.pcs!, null, ctx, { kind: 'stance-favored', trait: 'strength', confirmed: true, hitConfirmed: true }).context?.damage.total).toBe(6)
    expect(cooperativeMomentContext(draft, settled.pcs![1], settled.roll!, { expr: '1d6', rolls: [2], modifier: 0, bonusFromCrit: 0, total: 2 }, 'phy')).toBeUndefined()
  })
})
