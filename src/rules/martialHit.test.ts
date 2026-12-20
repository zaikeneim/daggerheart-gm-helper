import { expect, it, vi } from 'vitest'
import type { Combat, MartialStanceId, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { availableAttackMoments, resolveAttackMoment } from './attackMoments.ts'

const pc = (stance: MartialStanceId, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'foundation', level: 5, hf: { activeStance: stance, stances: [...new Set<MartialStanceId>(['invigorating', 'reliable', stance])], focus: 3 }, ...patch })
const ctx = (stance: MartialStanceId) => ({ id: 'attack', ownerId: 'p', combatId: 'c', roll: rollDuality({ modifier: 3, advantage: 0, disadvantage: 0, difficulty: 10, table: { hope: 10, fear: 2 } }), damage: rollDamage('d6+2', false, () => 0)!, magic: true, weaponDice: 0, used: [], martialStance: stance, targetId: 'a' })
const combat = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 1 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY' }] })

it('Rinvigorente propone il proprio d4 dopo un colpo riuscito, anche senza arma', () => {
  expect(availableAttackMoments(pc('invigorating'), ctx('invigorating')).map((c) => String(c.id))).toContain('stance-invigorating')
})
it('Spaventosa propone lo Stress del bersaglio dalla posa acquisita e attiva', () => {
  expect(availableAttackMoments(pc('scary'), ctx('scary')).map((c) => String(c.id))).toContain('stance-scary')
})

it('Rinvigorente: solo il 4 concede Focus, massimo 6, senza toccare il danno o gli altri PG', () => {
  const owner = pc('invigorating'), other = { ...newPc(), id: 'other' }, c = ctx('invigorating'), fight = combat()
  for (const value of [1, 2, 3, 4]) {
    const out = resolveAttackMoment([owner, other], fight, c, { kind: 'stance-invigorating', confirmed: true, hitConfirmed: true, values: [value] })
    expect(out.pcs![0].hf?.focus).toBe(value === 4 ? 4 : 3); expect(out.pcs![1]).toEqual(other)
    expect(out.context!.damage).toEqual(c.damage); expect(out.combat!.adversaries).toEqual(fight.adversaries)
  }
  expect(resolveAttackMoment([pc('invigorating', { hf: { ...owner.hf, focus: 6 } })], fight, c, { kind: 'stance-invigorating', confirmed: true, hitConfirmed: true, values: [4] }).pcs![0].hf?.focus).toBe(6)
  expect(owner.hf?.focus).toBe(3)
})
it('d4 fisico errato, Focus corrotto, mancato o consenso assente non tirano né mutano', () => {
  const rng = vi.fn(), c = ctx('invigorating'), owner = pc('invigorating'), request = { kind: 'stance-invigorating' as const, confirmed: true, hitConfirmed: true, values: [4] }
  for (const values of [[], [0], [5], [2.5], [2, 4]]) expect(resolveAttackMoment([owner], combat(), c, { ...request, values }, rng).pcs).toBeUndefined()
  for (const focus of [-1, 0.5, 7, Number.NaN]) expect(resolveAttackMoment([pc('invigorating', { hf: { ...owner.hf, focus } })], combat(), c, request, rng).pcs).toBeUndefined()
  expect(resolveAttackMoment([owner], combat(), { ...c, roll: { ...c.roll, success: false } }, request, rng).pcs).toBeUndefined()
  expect(resolveAttackMoment([owner], combat(), c, { ...request, confirmed: false }, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled(); expect(owner.hf?.focus).toBe(3)
})
it('senza Difficoltà serve conferma del colpo, non basta Paura o Speranza', () => {
  const c = ctx('invigorating'), request = { kind: 'stance-invigorating' as const, confirmed: true, hitConfirmed: false, values: [4] }
  const unknown = { ...c, roll: { ...c.roll, success: undefined, crit: false } }
  expect(resolveAttackMoment([pc('invigorating')], combat(), unknown, request).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc('invigorating')], combat(), unknown, { ...request, hitConfirmed: true }).pcs![0].hf?.focus).toBe(4)
})
it('non basta attivare o conoscere la posa dopo il tiro, né ereditarla da un vecchio contesto', () => {
  const c = ctx('scary')
  for (const owner of [pc('scary', { dead: true }), pc('scary', { unconscious: true }), pc('scary', { hpMarked: 6, hpMax: 6 }), pc('scary', { level: 1 }), pc('scary', { hf: { activeStance: 'scary', stances: ['invigorating', 'reliable'] } }), pc('scary', { hf: { activeStance: null, stances: ['scary'] } })]) expect(availableAttackMoments(owner, c)).toEqual([])
  expect(availableAttackMoments(pc('scary'), { ...c, martialStance: null })).toEqual([])
  expect(availableAttackMoments(pc('scary'), { ...c, martialStance: undefined })).toEqual([])
})
it('Spaventosa: Stress forzato, PF solo da traboccamento, senza danno ordinario ripetuto', () => {
  const fight = combat(), owner = pc('scary'), c = ctx('scary'), request = { kind: 'stance-scary' as const, confirmed: true, hitConfirmed: true, primaryId: 'a' }
  const first = resolveAttackMoment([owner], fight, c, request)
  expect(first.combat!.adversaries[0]).toMatchObject({ stressMarked: 1, hpMarked: 0 }); expect(first.pcs![0]).toEqual(owner)
  const second = resolveAttackMoment(first.pcs!, first.combat!, { ...c, id: 'another' }, request)
  expect(second.combat!.adversaries[0]).toMatchObject({ stressMarked: 1, hpMarked: 1 })
  expect(second.context!.damage).toEqual(c.damage); expect(second.context!.committed).toBe(true)
  expect(fight.adversaries[0].stressMarked).toBe(0)
})
it('ogni conseguenza è risolta una volta per attacco, anche ricostruendo il contesto precedente', () => {
  for (const [stance, kind] of [['invigorating', 'stance-invigorating'], ['scary', 'stance-scary']] as const) {
    const c = ctx(stance), request = { kind, confirmed: true, hitConfirmed: true, values: kind === 'stance-invigorating' ? [4] : undefined }
    const out = resolveAttackMoment([pc(stance)], combat(), c, request)
    expect(resolveAttackMoment(out.pcs!, out.combat!, c, request).pcs).toBeUndefined()
    expect(availableAttackMoments(out.pcs![0], out.context!).map((v) => v.id)).not.toContain(kind)
  }
})
it('un solo d4 virtuale, anche senza scontro; il contesto consumato blocca il secondo', () => {
  const c = { ...ctx('invigorating'), combatId: undefined }, rng = vi.fn(() => 0.99)
  const request = { kind: 'stance-invigorating' as const, confirmed: true, hitConfirmed: true }
  const out = resolveAttackMoment([pc('invigorating')], null, c, request, rng)
  expect(out.pcs![0].hf?.focus).toBe(4); expect(rng).toHaveBeenCalledTimes(1)
  expect(resolveAttackMoment(out.pcs!, null, out.context!, request, rng).pcs).toBeUndefined(); expect(rng).toHaveBeenCalledTimes(1)
})
it('Spaventosa rifiuta bersaglio diverso, sconfitto, dati invalidi o altro scontro', () => {
  const owner = pc('scary'), c = ctx('scary'), request = { kind: 'stance-scary' as const, confirmed: true, hitConfirmed: true, primaryId: 'a' }, fight = combat()
  expect(resolveAttackMoment([owner], fight, c, { ...request, primaryId: 'other' }).pcs).toBeUndefined()
  for (const patch of [{ defeated: true }, { stressMarked: -1 }, { stressMarked: 2 }, { hpMarked: 5 }]) expect(resolveAttackMoment([owner], { ...fight, adversaries: [{ ...fight.adversaries[0], ...patch }] }, c, request).pcs).toBeUndefined()
  expect(resolveAttackMoment([owner], { ...fight, id: 'different' }, c, request).pcs).toBeUndefined()
  expect(resolveAttackMoment([owner], fight, { ...c, combatId: undefined }, request).pcs).toBeUndefined()
})
it('la Base multiclasse conosce e usa le pose senza ereditare stadi superiori', () => {
  const owner = pc('scary', { classId: 'witch', subclass: 'Strega Liminale', subclassStage: 'mastery', multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } })
  expect(resolveAttackMoment([owner], combat(), ctx('scary'), { kind: 'stance-scary', confirmed: true, hitConfirmed: true }).combat!.adversaries[0].stressMarked).toBe(1)
})

it('rende leggibile anche un d4 che non recupera Focus, conservando i risultati precedenti', () => {
  const c = { ...ctx('invigorating'), notes: ['Risultato inventato precedente'] }
  const out = resolveAttackMoment([pc('invigorating')], combat(), c, { kind: 'stance-invigorating', confirmed: true, hitConfirmed: true, values: [3] })
  expect(out.context!.notes).toEqual(['Risultato inventato precedente', 'Posa Rinvigorente · d4 Focus: d4 3, Focus 3 → 3'])
})

it('Spaventosa fissa il primo bersaglio selezionato nelle conseguenze del medesimo attacco', () => {
  const out = resolveAttackMoment([pc('scary')], combat(), { ...ctx('scary'), targetId: undefined }, { kind: 'stance-scary', confirmed: true, hitConfirmed: true, primaryId: 'a' })
  expect(out.context!.targetId).toBe('a')
})

const devastatingPc = (patch: Partial<PC> = {}) => pc('crushing', { level: 8, hope: 3, ...patch })
const devastatingContext = () => ({ ...ctx('crushing'), damage: rollDamage('d6+30', false, () => 0)! })
const devastatingRequest = { kind: 'stance-crushing' as const, confirmed: true, hitConfirmed: true, primaryId: 'a', severeConfirmed: true }

it('Devastante richiede il rango 4 e la posa conosciuta, attiva al tiro e ancora disponibile', () => {
  const c = devastatingContext()
  expect(availableAttackMoments(devastatingPc(), c).map((choice) => String(choice.id))).toContain('stance-crushing')
  for (const owner of [devastatingPc({ level: 7 }), devastatingPc({ hf: { activeStance: 'crushing', stances: ['invigorating', 'reliable'] } }), devastatingPc({ hf: { activeStance: null, stances: ['crushing'] } }), devastatingPc({ dead: true }), devastatingPc({ unconscious: true }), devastatingPc({ hpMarked: 6, hpMax: 6 })]) {
    expect(resolveAttackMoment([owner], combat(), c, devastatingRequest).pcs).toBeUndefined()
  }
  expect(resolveAttackMoment([devastatingPc()], combat(), { ...c, martialStance: null }, devastatingRequest).pcs).toBeUndefined()
})

it('Devastante paga una Speranza e aggiunge un solo PF senza ripetere danno o premi', () => {
  const owner = devastatingPc(), other = { ...newPc(), id: 'other' }, c = devastatingContext(), fight = combat(), rng = vi.fn()
  fight.adversaries.push({ ...fight.adversaries[0], id: 'b' })
  const before = structuredClone({ owner, c, fight })
  const out = resolveAttackMoment([owner, other], fight, c, devastatingRequest, rng)
  expect(out.pcs?.[0]).toMatchObject({ hope: 2, hpMarked: owner.hpMarked, stressMarked: owner.stressMarked, hf: owner.hf })
  expect(out.pcs?.[1]).toBe(other); expect(out.combat?.adversaries[0].hpMarked).toBe(1)
  expect(out.combat?.adversaries[1]).toEqual(fight.adversaries[1]); expect(out.context?.damage).toEqual(c.damage)
  expect(out.context?.roll).toEqual(c.roll); expect(out.context?.committed).toBe(true)
  expect(rng).not.toHaveBeenCalled(); expect({ owner, c, fight }).toEqual(before)
})

it('Devastante richiede conferma della gravità effettiva e del colpo senza Difficoltà', () => {
  const owner = devastatingPc(), c = devastatingContext(), rng = vi.fn()
  for (const request of [{ ...devastatingRequest, severeConfirmed: false }, { ...devastatingRequest, confirmed: false }]) expect(resolveAttackMoment([owner], combat(), c, request, rng).pcs).toBeUndefined()
  const unknown = { ...c, roll: { ...c.roll, success: undefined, crit: false } }
  expect(resolveAttackMoment([owner], combat(), unknown, { ...devastatingRequest, hitConfirmed: false }, rng).pcs).toBeUndefined()
  expect(resolveAttackMoment([owner], combat(), unknown, devastatingRequest, rng).pcs?.[0].hope).toBe(2)
  for (const total of [0, -1, 0.5, NaN]) expect(resolveAttackMoment([owner], combat(), { ...c, damage: { ...c.damage, total } }, devastatingRequest, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('Devastante non paga riserve insufficienti o corrotte e non modifica bersagli non validi', () => {
  const c = devastatingContext()
  for (const hope of [0, -1, 0.5, NaN, Infinity]) {
    const owner = devastatingPc({ hope }), fight = combat(), before = structuredClone({ owner, fight })
    expect(resolveAttackMoment([owner], fight, c, devastatingRequest).pcs).toBeUndefined()
    expect({ owner, fight }).toEqual(before)
  }
  for (const patch of [{ defeated: true }, { hpMarked: -1 }, { hpMarked: 5 }, { hpMarked: 0.5 }, { hpMarked: NaN }, { template: { ...combat().adversaries[0].template, hp: 0 } }]) {
    const fight = combat(); Object.assign(fight.adversaries[0], patch)
    expect(resolveAttackMoment([devastatingPc()], fight, c, devastatingRequest).pcs).toBeUndefined()
  }
  expect(resolveAttackMoment([devastatingPc()], null, c, devastatingRequest).pcs).toBeUndefined()
  expect(resolveAttackMoment([devastatingPc()], { ...combat(), id: 'different' }, c, devastatingRequest).pcs).toBeUndefined()
  expect(resolveAttackMoment([devastatingPc()], combat(), { ...c, combatId: undefined }, devastatingRequest).pcs).toBeUndefined()
  expect(resolveAttackMoment([devastatingPc()], combat(), c, { ...devastatingRequest, primaryId: 'b' }).pcs).toBeUndefined()
})

it('Devastante sconfigge con il PF aggiuntivo e non si ripete ricostruendo il contesto originale', () => {
  const fight = combat(), c = devastatingContext(); fight.adversaries[0].hpMarked = 4
  const out = resolveAttackMoment([devastatingPc()], fight, c, devastatingRequest)
  expect(out.combat?.adversaries[0]).toMatchObject({ hpMarked: 5, defeated: true })
  expect(resolveAttackMoment(out.pcs!, out.combat!, c, devastatingRequest).pcs).toBeUndefined()
  expect(availableAttackMoments(out.pcs![0], out.context!).map((choice) => String(choice.id))).not.toContain('stance-crushing')
})

it('Devastante della Base multiclasse funziona al rango 4 e fissa il bersaglio selezionato', () => {
  const owner = devastatingPc({ classId: 'witch', subclass: 'Strega Liminale', subclassStage: 'mastery', multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } })
  const out = resolveAttackMoment([owner], combat(), { ...devastatingContext(), targetId: undefined }, devastatingRequest)
  expect(out.pcs?.[0].hope).toBe(2); expect(out.combat?.adversaries[0].hpMarked).toBe(1)
  expect(out.context?.targetId).toBe('a')
})
