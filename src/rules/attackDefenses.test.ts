import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { newCompanion } from './companion.ts'
import { attackEvasion } from './attackDefenseMath.ts'
import { availableAttackDefenses, resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { adversaryConditions, adversaryConditionSources, markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { prepareAdversaryAttack } from './adversaryAttack.ts'
import { corePower } from './corePowers.ts'
import { classAction } from './classActions.ts'
import { pcStats } from './equipment.ts'
import { rollD20, rollDamage } from './dice.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'sorcerer', subclass: 'Potere Elementale', subclassStage: 'specialization', hope: 3, ...patch })
const actor = (): AdversaryInstance => ({ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 3, atk: 0 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: true, activations: 1, tokens: 0, notes: '' })
const fight = (): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [actor()], gmActivations: 1 })
const context = (p: PC, patch: Partial<AttackDefenseContext> = {}): AttackDefenseContext => ({ id: 'attack', combatId: 'c', enemyId: 'a', targets: [{ id: p.id, name: p.name, evasion: pcStats(p).evasion, hit: true }], roll: { ...rollD20({ modifier: 0, advantage: 0 }, () => 0.675), success: true }, damageExpr: 'd6', damageInst: actor(), advantage: 0, attackSides: 20, meleeTargets: ['p'], appliedIds: [], ...patch })

describe('difese condizionali dell’attacco', () => {
  it('Focus difensivo solo contro quel bersaglio e dallo stadio corretto, mai raddoppiato in manuale', () => {
    const pc = hero({ classId: 'ranger', subclass: 'Apripista', classState: { rangerFocus: { targetId: 'a', label: 'Inventato' } } })
    expect(attackEvasion(pc, 'a').evasion).toBe(pcStats(pc).evasion + 2)
    expect(attackEvasion(pc, 'b').evasion).toBe(pcStats(pc).evasion)
    expect(attackEvasion({ ...pc, coreRules: 'manual' }, 'a').evasion).toBe(pcStats(pc).evasion)
    expect(attackEvasion({ ...pc, coreRules: 'manual' }, 'a', { focus: true }).evasion).toBe(pcStats(pc).evasion + 2)
    expect(attackEvasion({ ...pc, subclassStage: 'foundation' }, 'a').evasion).toBe(pcStats(pc).evasion)
  })
  it('Ferale richiede il compagno disponibile e la conferma della Mischia, non un bonus permanente', () => {
    const pc = hero({ classId: 'ranger', subclass: 'Ferale', companion: newCompanion() })
    expect(attackEvasion(pc, 'a').evasion).toBe(pcStats(pc).evasion)
    expect(attackEvasion(pc, 'a', { companion: true }).evasion).toBe(pcStats(pc).evasion + 2)
    expect(attackEvasion({ ...pc, companion: { ...pc.companion!, away: true } }, 'a', { companion: true }).evasion).toBe(pcStats(pc).evasion)
  })
  it('prepara il tiro condiviso con Evasione contestuale, senza modificarla sulla scheda', () => {
    const pc = hero({ classId: 'ranger', subclass: 'Apripista', classState: { rangerFocus: { targetId: 'a', label: 'Inventato' } } })
    const r = prepareAdversaryAttack(fight(), [pc], 4, 'a', { mode: 'action', overrideReason: 'Attacco successivo inventato', targets: ['p'], advantage: 0, experienceIndex: -1, damage: 'd6', confirmedTargets: false, tableRolls: [13] })
    expect(r.targets?.[0]).toMatchObject({ evasion: 14, hit: false }); expect(pc.evasionBonus).toBe(0)
  })
})

describe('reazioni di classe: costo e conseguenza atomici', () => {
  it('Scudo cambia soltanto questa Evasione e si paga una sola volta per attacco', () => {
    const pc = hero(), c = fight(), ctx = context(pc), req = { ownerId: pc.id, kind: 'nature-shield' as const, confirmed: true, value: 5 }
    const r = resolveAttackDefense([pc], c, ctx, req)
    expect(r.context?.targets[0]).toMatchObject({ evasion: 15, hit: false })
    expect(r.pcs![0]).toMatchObject({ stressMarked: 1, evasionBonus: 0, hope: 3 })
    expect(resolveAttackDefense(r.pcs!, r.combat!, ctx, req).problem).toMatch(/già/)
    expect(c.adversaries[0].hpMarked).toBe(0); expect(pc.stressMarked).toBe(0)
  })
  it('d6 non valido, Stress pieno o presupposti mancanti non pagano e non tirano', () => {
    const rng = vi.fn(() => 0.5), pc = hero({ stressMarked: 3, stressMax: 3 }), req = { ownerId: pc.id, kind: 'nature-shield' as const, confirmed: true }
    expect(resolveAttackDefense([pc], fight(), context(pc), req, rng).pcs).toBeUndefined()
    expect(resolveAttackDefense([hero()], fight(), context(hero()), { ...req, value: 7 }, rng).pcs).toBeUndefined()
    expect(resolveAttackDefense([hero()], fight(), context(hero()), { ...req, confirmed: false }, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('il critico resta un colpo anche dopo Scudo, senza un evento azione', () => {
    const pc = hero(), ctx = context(pc, { roll: { ...rollD20({ modifier: 0, advantage: 0 }, () => 0.99), success: true } })
    const r = resolveAttackDefense([pc], fight(), ctx, { ownerId: 'p', kind: 'nature-shield', confirmed: true, value: 6 })
    expect(r.context?.targets[0].hit).toBe(true); expect(r.combat?.gmActivations).toBe(1)
  })
  it('ultimo Stress volontario in Lupo: Furia, uscita dalla forma, nessun PF di traboccamento', () => {
    const pc = hero({ stressMax: 3, stressMarked: 2, hf: { transformation: 'werewolf', wolfForm: true } })
    const r = resolveAttackDefense([pc], fight(), context(pc), { ownerId: 'p', kind: 'nature-shield', confirmed: true, value: 4 }, () => 0.3)
    expect(r.pcs?.[0]).toMatchObject({ stressMarked: 3, hpMarked: 0, hf: { wolfForm: false } }); expect(r.note).toContain('Furia Ululante')
  })
  it('Vendetta richiede un colpo in Mischia, non PF subiti, e infligge un PF diretto', () => {
    const pc = hero({ classId: 'guardian', subclass: 'Vendicatore' }), ctx = context(pc), req = { ownerId: 'p', kind: 'vendetta' as const, confirmed: true }
    expect(resolveAttackDefense([pc], fight(), { ...ctx, meleeTargets: [] }, req).pcs).toBeUndefined()
    const r = resolveAttackDefense([pc], fight(), ctx, req)
    expect(r.pcs?.[0].stressMarked).toBe(2); expect(r.combat?.adversaries[0].hpMarked).toBe(1)
    expect(r.combat?.gmActivations).toBe(1)
  })
  it('Dominio di Acqua aggiunge una fonte, senza cancellare Vulnerabile manuale o di un Bardo', () => {
    const pc = hero({ classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'mastery', classState: { channel: { element: 'water', aura: false, allies: [] } } }), c = fight()
    c.adversaries[0] = withAdversaryEffect({ ...c.adversaries[0], conditions: ['vulnerable'] }, { id: 'song', name: 'Canto inventato', source: 'Alleato inventato', conditions: ['vulnerable'] })
    const r = resolveAttackDefense([pc], c, context(pc), { ownerId: 'p', kind: 'water-guard', confirmed: true })
    expect(r.pcs?.[0].stressMarked).toBe(1); expect(r.combat?.adversaries[0].effects).toHaveLength(2)
    expect(adversaryConditions({ ...r.combat!.adversaries[0], effects: [] })).toEqual(['vulnerable'])
  })
  it('Mago ripete l’attacco senza una nuova attivazione e rivaluta Evoca Scudo dopo il costo', () => {
    const pc = hero({ classId: 'wizard', subclass: 'Scuola della Guerra', hope: 3, proficiency: 2 }), ctx = context(pc)
    expect(ctx.targets[0].evasion).toBe(13)
    const r = resolveAttackDefense([pc], fight(), ctx, { ownerId: 'p', kind: 'wizard-attack', confirmed: true, tableAttack: [12] })
    expect(r.pcs?.[0].hope).toBe(0); expect(r.context?.targets[0]).toMatchObject({ evasion: 11, hit: true })
    expect(r.context?.roll.rolls).toEqual([12]); expect(r.combat?.gmActivations).toBe(1)
  })
  it('Mago ripete il danno condiviso; dopo un’applicazione non può riscrivere il passato', () => {
    const pc = hero({ classId: 'wizard', subclass: 'Scuola della Guerra' }), ctx = context(pc, { damage: rollDamage('d6', false, () => 0.8)! })
    const r = resolveAttackDefense([pc], fight(), ctx, { ownerId: 'p', kind: 'wizard-damage', confirmed: true }, () => 0)
    expect(r.context?.damage?.total).toBe(1); expect(r.context?.targets).toEqual(ctx.targets)
    expect(r.pcs?.[0].hope).toBe(0)
    expect(availableAttackDefenses([pc], { ...ctx, appliedIds: ['p'] })).toHaveLength(0)
  })
})

describe('fonti e Stress degli avversari', () => {
  it('due canzoni, annotazione e Stress pieno rimangono cause distinte', () => {
    const a = actor(), c = { ...fight(), adversaries: [{ ...a, conditions: ['vulnerable' as const], stressMarked: 3 }] }
    const bards = ['one', 'two'].map((id) => hero({ id, name: `Bardo inventato ${id}`, classId: 'bard', subclass: 'Trovatore', subclassStage: 'foundation' }))
    const first = corePower(bards, 'one', { powerId: 'song-vulnerable', confirmed: true, enemyId: 'a' }, Math.random, c)
    const second = corePower(first.pcs!, 'two', { powerId: 'song-vulnerable', confirmed: true, enemyId: 'a' }, Math.random, first.combat)
    const enemy = second.combat!.adversaries[0]
    expect(adversaryConditionSources(enemy)).toHaveLength(4)
    expect(adversaryConditions({ ...enemy, effects: [], conditions: [] })).toEqual(['vulnerable'])
    expect(adversaryConditions({ ...enemy, effects: [], stressMarked: 0 })).toEqual(['vulnerable'])
  })
  it('Stress forzato oltre le caselle segna un PF, un costo non può usare questo percorso', () => {
    const a = { ...actor(), stressMarked: 3, hpMarked: 4 }, next = markAdversaryStress(a, 2)
    expect(next).toMatchObject({ stressMarked: 3, hpMarked: 5, defeated: true }); expect(a.hpMarked).toBe(4)
  })
  it('Focus usa lo stesso percorso di conseguenza e non perde la fonte di Stress pieno', () => {
    const pc = hero({ classId: 'ranger', subclass: 'Apripista', classState: { rangerFocus: { targetId: 'a', label: 'Inventato' } } }), c = fight()
    c.adversaries[0].stressMarked = 3
    const r = classAction([pc], pc.id, { kind: 'focusHit', targetId: 'a', hitId: 'hit' }, () => 'id', Math.random, c)
    expect(r.combat?.adversaries[0]).toMatchObject({ hpMarked: 1, stressMarked: 3 })
  })
})
