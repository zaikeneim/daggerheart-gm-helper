import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC } from '../types.ts'
import { pcStats } from './equipment.ts'
import { prepareAdversaryAttack } from './adversaryAttack.ts'
import { prepareCooperation, settleCooperation } from './cooperation.ts'
import { resolveAttackMoment, type AttackMomentContext } from './attackMoments.ts'
import { consumeWitchCircle, glamourStoppedEvent, hfClassCommands, hfClassDamageTrigger, hfClassIrePending, hfSpellcastAuraBonus, herbalRemedyBonus, patronFuryDamage, patronWeaponRange, finishPatronWeaponHit, recordHfIncomingDamage, recordHfOutgoingDamage, resolveHfClassCommand, type HfClassCommandRequest } from './witchWarlock.ts'

/** Streghe, Warlock, alleati e avversari inventati. */
const traits = { agility: 0, strength: 0, finesse: 0, instinct: 2, presence: 0, knowledge: 2 }
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, coreRules: 'manual', level: 5, hope: 6, stressMax: 6, stressMarked: 2, hpMax: 6, hpMarked: 0, traits, effects: [], resources: [], ...patch })
const witch = (subclass: string, stage: PC['subclassStage'] = 'mastery', id = 'w') => hero(id, { classId: 'witch', subclass, subclassStage: stage, spellcastTrait: subclass === 'Strega Liminale' ? 'knowledge' : 'instinct' })
const warlock = (subclass: string, stage: PC['subclassStage'] = 'mastery', favor = 5) => hero('k', { classId: 'warlock', subclass, subclassStage: stage, spellcastTrait: 'presence', hf: { favor } })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['e', 'f'].map((id) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 8, stress: 4, difficulty: 10, major: 5, severe: 10, atk: 0 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) })
const command = (pcs: PC[], kind: HfClassCommandRequest['kind'], patch: Partial<HfClassCommandRequest> = {}, combat: Combat | null = null, rng = () => 0) =>
  resolveHfClassCommand(pcs, pcs, combat, { kind, pcId: pcs[0].id, eventId: `ev-${kind}`, confirmed: true, rangeConfirmed: true, targetIds: [], ...patch }, rng)

describe('Strega Liminale', () => {
  it('Camminare Tra i Mondi: Tiro Incantesimo 13; sul successo 1 Stress, uso per riposo e risposte pari al tratto', () => {
    const w = witch('Strega Liminale', 'specialization')
    const failed = command([w], 'worlds', { table: { hope: 3, fear: 5 } })
    expect(failed.roll?.success).toBe(false); expect(failed.pcs?.[0].stressMarked).toBe(2)
    const done = command([w], 'worlds', { eventId: 'ev-2', table: { hope: 8, fear: 4 } })
    expect(done.roll?.success).toBe(true); expect(done.pcs?.[0].stressMarked).toBe(3)
    expect(done.pcs?.[0].resources?.find((r) => r.id === 'hf:classes:worlds-tokens')?.current).toBe(2)
    expect(command(done.pcs!, 'worlds', { eventId: 'ev-3', table: { hope: 8, fear: 4 } }).problem).toContain('Utilizzo esaurito')
  })
  it('Cerchio di Potere: +2 a soglie, attacchi ed Evasione; un gettone per tiro attacco o attacco avversario mancato', () => {
    const w = witch('Strega Liminale'), ally = hero('a'), base = pcStats(ally)
    const done = command([w, ally], 'circle', { targetIds: ['a'] })
    const a = done.pcs!.find((p) => p.id === 'a')!
    expect(pcStats(a)).toMatchObject({ major: base.major + 2, severe: base.severe + 2, evasion: base.evasion + 2, attackBonus: base.attackBonus + 2 })
    const tokens = (pcs: PC[]) => pcs[0].resources?.find((r) => r.id.startsWith('hf:classes:circle-tokens:'))?.current
    expect(tokens(done.pcs!)).toBe(2)
    const attacked = consumeWitchCircle(done.pcs!, ['a'], 'atk-1', 'attack')
    expect(tokens(attacked)).toBe(1)
    expect(consumeWitchCircle(attacked, ['a'], 'atk-1', 'attack')).toBe(attacked)
    // un attacco avversario che manca la Strega toglie l'ultimo gettone e termina il cerchio
    const combat = fight(), missed = prepareAdversaryAttack(combat, attacked, 0, 'e', { mode: 'action', targets: ['w'], advantage: 0, experienceIndex: -1, damage: '1d6', confirmedTargets: true, tableRolls: [1] })
    expect(missed.targets?.[0].hit).toBe(false)
    expect(tokens(missed.pcs!)).toBe(0)
    expect(missed.pcs!.find((p) => p.id === 'a')!.effects?.some((e) => e.id.startsWith('hf:classes:circle:'))).toBe(false)
  })
  it('Cerchio nel Combinato: un solo gettone per il tiro attacco, nessuno senza attacco', () => {
    const w = witch('Strega Liminale'), ally = hero('a')
    const pcs = command([w, ally], 'circle', { targetIds: ['a'] }).pcs!
    const actors = (attack: boolean) => ['w', 'a'].map((id) => ({ id, trait: 'agility' as const, modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 4 }, ...(attack ? { attack: true } : {}) }))
    const tokens = (list: PC[]) => list[0].resources?.find((r) => r.id.startsWith('hf:classes:circle-tokens:'))?.current
    const plain = prepareCooperation(pcs, { id: 'p', mode: 'tag', difficulty: 10, confirmed: true, actors: actors(false) }).draft!
    expect(tokens(settleCooperation(plain, pcs, 0).pcs!)).toBe(2)
    const attack = prepareCooperation(pcs, { id: 'q', mode: 'tag', difficulty: 10, confirmed: true, actors: actors(true) }).draft!
    expect(tokens(settleCooperation(attack, pcs, 0).pcs!)).toBe(1)
  })
  it('Erbe Officinali: +1 solo con una Strega Liminale disponibile e un recupero reale', () => {
    const w = witch('Strega Liminale', 'foundation')
    expect(herbalRemedyBonus([w], 'w', 2)).toBe(1)
    expect(herbalRemedyBonus([w], 'w', 0)).toBe(0)
    expect(herbalRemedyBonus([{ ...w, unconscious: true }], 'w', 2)).toBe(0)
    expect(herbalRemedyBonus([witch('Strega Lunare', 'foundation')], 'w', 2)).toBe(0)
  })
})

describe('Strega Lunare', () => {
  it('Incanto Notturno svanisce con PF subiti o danni inflitti; mantenerlo costa 1 Stress e vale solo per quell’evento', () => {
    const w = witch('Strega Lunare', 'foundation')
    const on = command([w], 'night-glamour', { table: { hope: 8, fear: 4 } }).pcs!
    expect(on[0].effects?.some((e) => e.id === 'hf:classes:glamour')).toBe(true)
    const hit = recordHfIncomingDamage(on, 'w', 'dmg-1', 'e', 1, 6)
    expect(hit[0].effects?.some((e) => e.id === 'hf:classes:glamour')).toBe(false)
    expect(glamourStoppedEvent(hit[0])).toBe('dmg-1')
    expect(command(hit, 'glamour-maintain', { eventId: 'altro' }).problem).toBeTruthy()
    const kept = command(hit, 'glamour-maintain', { eventId: 'dmg-1' })
    expect(kept.pcs?.[0].stressMarked).toBe(3); expect(kept.pcs?.[0].effects?.some((e) => e.id === 'hf:classes:glamour')).toBe(true)
    expect(glamourStoppedEvent(recordHfOutgoingDamage(kept.pcs!, 'w', 'atk-1', false, 4)[0])).toBe('atk-1')
  })
  it('Chiaro di Luna: +1 ai Tiri Incantesimo nella luce, una volta per sessione', () => {
    const w = witch('Strega Lunare', 'specialization'), ally = hero('a')
    const done = command([w, ally], 'moonbeam', { targetIds: ['a'] })
    expect(done.pcs!.map(hfSpellcastAuraBonus)).toEqual([1, 1])
    expect(command(done.pcs!, 'moonbeam', { eventId: 'ev-2', targetIds: ['a'] }).problem).toContain('esaurito')
  })
  it('Ira della Pallida Luce: solo su una creatura Maledetta da questa Strega', () => {
    const w = witch('Strega Lunare', 'specialization'), combat = fight()
    expect(command([w], 'pale-ire', { targetIds: ['e'] }, combat).problem).toContain('Maledetta')
    combat.adversaries[0].marks = [{ kind: 'hexed', pcId: 'w' }]
    expect(command([w], 'pale-ire', { targetIds: ['e'] }, combat).combat?.adversaries[0].stressMarked).toBe(1)
  })
})

describe('Warlock', () => {
  it('Invocazione Straziante: svantaggio al prossimo attacco dell’avversario e 1 Stress se fallisce', () => {
    const k = warlock("Patto dell'Infinito", 'specialization'), combat = fight()
    const marked = command([k], 'harrowing', { targetIds: ['e'] }, combat)
    expect(marked.pcs?.[0].hf?.favor).toBe(4)
    const attack = prepareAdversaryAttack(marked.combat!, marked.pcs!, 0, 'e', { mode: 'action', targets: ['k'], advantage: 0, experienceIndex: -1, damage: '1d6', confirmedTargets: true, tableRolls: [2, 3] })
    expect(attack.effectiveAdvantage).toBe(-1)
    expect(attack.combat?.adversaries[0]).toMatchObject({ stressMarked: 1 })
    expect(attack.combat?.adversaries[0].effects?.some((e) => e.id.startsWith('hf:classes:harrowing:'))).toBe(false)
  })
  it('Prosciugare: Stress all’avversario, uno rimosso dal Warlock, d12 finché non fallisce', () => {
    const k = warlock("Patto dell'Infinito"), done = command([k], 'draining-bane', { targetIds: ['e'] }, fight())
    expect(done.pcs?.[0].stressMarked).toBe(1)
    expect(done.combat?.adversaries[0]).toMatchObject({ stressMarked: 1, marks: [{ kind: 'drained', pcId: 'k' }] })
  })
  it('Furia del Patrono e Portata Minacciosa: un Favore, durata fino all’evento che le termina', () => {
    const blade = { id: 'blade', name: 'Lama inventata', category: 'primary' as const, tier: 1 as const, trait: 'Presence', range: 'Melee' as const, damage: 'd8', damageType: 'phy' as const, burden: 1 as const, feature: '', source: 'custom' as const }
    const k = { ...warlock("Patto dell'Ira", 'specialization'), primaryWeapon: blade }
    const fury = command([k], 'patron-fury').pcs!
    // livello 5: rango 3, tre Dadi del Patrono
    expect(patronFuryDamage(fury[0])).toMatch(/^3d\d+$/)
    expect(patronFuryDamage(command(fury, 'patron-fury-end').pcs![0])).toBeUndefined()
    const reach = command([k], 'menacing-reach').pcs![0]
    expect(patronWeaponRange(reach, blade)).toBe('Very Close')
    expect(patronWeaponRange(finishPatronWeaponHit(reach, 'blade', false), blade)).toBe('Very Close')
    expect(patronWeaponRange(finishPatronWeaponHit(reach, 'blade', true), blade)).toBe('Melee')
  })
  it('Vendetta Letale: un Dado del Patrono per Favore dopo PF da un attacco; 4+ toglie 1 PF all’attaccante', () => {
    const k = warlock("Patto dell'Ira", 'foundation'), combat = fight()
    expect(command([k], 'deadly-vengeance', { eventId: 'hit', favor: 2 }, combat).problem).toBeTruthy()
    const hurt = recordHfIncomingDamage([k], 'k', 'hit', 'e', 2, 8)
    expect(hfClassDamageTrigger(hurt[0])).toMatchObject({ eventId: 'hit', enemyId: 'e', hp: 2 })
    const done = command(hurt, 'deadly-vengeance', { eventId: 'hit', favor: 2, values: [4, 2] }, combat)
    expect(done.problem).toBeUndefined(); expect(done.pcs?.[0].hf?.favor).toBe(3)
    expect(done.combat?.adversaries[0].hpMarked).toBe(1)
    expect(command(done.pcs!, 'deadly-vengeance', { eventId: 'hit', favor: 1, values: [6] }, done.combat!).problem).toBeTruthy()
  })
  it('Ira dell’Oltremondo: tira, conserva i risultati e risolve fino al massimo dei bersagli, una volta per riposo', () => {
    const k = warlock("Patto dell'Ira"), combat = fight(), ally = hero('a')
    const hurt = recordHfIncomingDamage([k, ally], 'k', 'hit', 'e', 1, 6)
    const begun = command(hurt, 'ire-begin', { eventId: 'hit', favor: 2, values: [2, 1] }, combat)
    expect(hfClassIrePending(begun.pcs![0])).toMatchObject({ rolls: [2, 1], maxTargets: 2 })
    expect(command(begun.pcs!, 'ire-resolve', { eventId: 'hit', targetIds: ['e', 'f', 'a'] }, combat).problem).toBeTruthy()
    const done = command(begun.pcs!, 'ire-resolve', { eventId: 'hit', targetIds: ['e', 'a'] }, combat)
    expect(done.combat?.adversaries.map((a) => a.hpMarked)).toEqual([1, 0])
    expect(done.pcs?.[1].hpMarked).toBe(1)
    expect(hfClassIrePending(done.pcs![0])).toBeUndefined()
  })
  it('Attacco Terrificante: 1 Favore per rilanciare i dadi scelti, ripetibile sullo stesso tiro', () => {
    const k = warlock("Patto dell'Ira", 'mastery', 2)
    const context: AttackMomentContext = { id: 'atk', ownerId: 'k', roll: { hope: 8, fear: 2, total: 12, modifier: 2, extra: 0, advantageDice: [], advantageApplied: 0, withHope: true, crit: false, success: true }, damage: { expr: '2d8+2', rolls: [1, 2], modifier: 2, bonusFromCrit: 0, total: 5 }, magic: false, weaponDice: 2, used: [] }
    const first = resolveAttackMoment([k], null, context, { kind: 'warlock-terrifying', confirmed: true, hitConfirmed: true, indices: [0], values: [8] })
    expect(first.problem).toBeUndefined(); expect(first.context?.damage.total).toBe(12)
    const second = resolveAttackMoment(first.pcs!, null, first.context!, { kind: 'warlock-terrifying', confirmed: true, hitConfirmed: true, indices: [1], values: [7] })
    expect(second.context?.damage.total).toBe(17); expect(second.pcs?.[0].hf?.favor).toBe(0)
    expect(resolveAttackMoment(second.pcs!, null, second.context!, { kind: 'warlock-terrifying', confirmed: true, hitConfirmed: true, indices: [0] }).problem).toBeTruthy()
  })
  it('comandi soltanto per la sottoclasse e lo stadio acquisiti', () => {
    expect(hfClassCommands(warlock("Patto dell'Ira", 'foundation'))).toEqual(['patron-fury', 'patron-fury-end', 'deadly-vengeance'])
    expect(hfClassCommands(witch('Strega Liminale', 'foundation'))).toEqual([])
    expect(hfClassCommands(hero('x'))).toEqual([])
    // multiclasse: solo i privilegi base della sottoclasse scelta
    expect(hfClassCommands(hero('m', { classId: 'warrior', subclassStage: 'mastery', multiclass: { classId: 'witch', subclass: 'Strega Lunare', spellcastTrait: 'instinct' } }))).toEqual(['night-glamour', 'glamour-maintain', 'glamour-end'])
    expect(hfClassCommands(hero('m', { classId: 'warrior', subclassStage: 'mastery', multiclass: { classId: 'warlock', subclass: "Patto dell'Ira", spellcastTrait: 'presence' } }))).toEqual(['patron-fury', 'patron-fury-end', 'deadly-vengeance'])
  })
})
