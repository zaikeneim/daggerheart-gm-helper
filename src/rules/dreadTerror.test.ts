import { expect, it, vi } from 'vitest'
import type { Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { adversaryConditionSources, adversaryConditions } from './adversaryEffects.ts'
import { applyPcEvent } from './effects.ts'
import { dreadTerrorUsed, prepareDreadTerror, resolveDreadTerror, type DreadTerrorContext, type DreadTerrorPreparation, type DreadTerrorRequest } from './dreadTerror.ts'

const card = (id = 'terror'): PcDomainCard => ({ id, card: { id: 'invented-terror', name: 'Terrorizzare', domain: 'Dread', level: 3, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione originale inventata.' }, inLoadout: true, exhausted: false, tokens: 2, mechanic: 'dread-terrify' })
const owner = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Incantatore inventato', hope: 0, stressMarked: 2, domainCards: [card()], ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Prova originale', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), hp: 5, stress: 6 }, hpMarked: 1, stressMarked: 1, defeated: false, acted: false, tokens: 0, conditions: [], notes: 'Nota inventata' }] })
const preparation: DreadTerrorPreparation = { targetId: 'a', near: true, spellcast: true, reaction: false, applied: true, attack: false }
const context: DreadTerrorContext = { id: 'roll', actorId: 'p', combatId: 'c', cardId: 'terror', targetId: 'a', spellcast: true, nearAtRoll: true, reaction: false, roll: { success: true, crit: false, withHope: true } }
const request: DreadTerrorRequest = { confirmed: true, successConfirmed: false, stressDie: 2, push: false }
const run = (pc = owner(), ctx = context, c: Combat | null = fight(), req = request, rng = vi.fn(() => 0)) => resolveDreadTerror([pc], [pc], c, ctx, req, rng)

it('prepara identità e bersaglio entro Ravvicinata senza requisito di visibilità', () => {
  const pc = owner(), c = fight(), before = structuredClone({ pc, c })
  const result = prepareDreadTerror(pc, c, preparation)
  expect(result.plan).toEqual({ actorId: 'p', combatId: 'c', cardId: 'terror', targetId: 'a', spellcast: true, nearAtRoll: true })
  expect(result.plan).not.toHaveProperty('visibleAtRoll')
  expect({ pc, c }).toEqual(before)
  pc.domainCards[0].id = 'changed'; c.adversaries[0].id = 'changed'
  expect(result.plan?.cardId).toBe('terror'); expect(result.plan?.targetId).toBe('a')
})

it('preparazione richiede distanza, selezione incantesimo e risorse applicate, escludendo attacchi e reazioni', () => {
  for (const patch of [{ near: false }, { spellcast: false }, { reaction: true }, { applied: false }, { attack: true }, { targetId: '' }, { targetId: 'missing' }]) expect(prepareDreadTerror(owner(), fight(), { ...preparation, ...patch }).plan).toBeUndefined()
  expect(prepareDreadTerror(owner(), null, preparation).plan).toBeUndefined()
  expect(prepareDreadTerror(owner({ domainCards: [] }), fight(), preparation).plan).toBeUndefined()
})

it('successo con Speranza applica il d4 del tavolo senza costi, danni normali, premi o mutazioni', () => {
  const pc = owner(), other = owner({ id: 'other' }), c = fight(), rng = vi.fn(() => 0), before = structuredClone({ pc, other, c })
  c.adversaries.push({ ...c.adversaries[0], id: 'b' })
  const out = resolveDreadTerror([pc, other], [pc], c, context, request, rng)
  expect(out.report).toEqual({ targetLabel: 'Nemico inventato', stressRoll: 2, stress: 2, hp: 0, defeated: false, vulnerable: false, pushed: false })
  expect(out.combat?.adversaries[0]).toMatchObject({ stressMarked: 3, hpMarked: 1, conditions: [], acted: false, tokens: 0 })
  expect(out.combat?.adversaries[0].effects).toBeUndefined()
  expect({ ...out.pcs![0], effects: undefined }).toEqual({ ...pc, effects: undefined })
  expect(out.pcs?.[1]).toBe(other); expect(out.combat?.adversaries[1]).toBe(c.adversaries[1])
  expect(pc).toEqual(before.pc); expect(other).toEqual(before.other); expect(c.adversaries[0]).toEqual(before.c.adversaries[0])
  expect(rng).not.toHaveBeenCalled()
})

it('successo con Paura aggiunge una causa distinta di Vulnerabile temporaneo', () => {
  const c = fight(); c.adversaries[0].conditions = ['restrained']
  const out = run(owner(), { ...context, roll: { ...context.roll, withHope: false } }, c)
  expect(out.report?.vulnerable).toBe(true)
  expect(out.combat?.adversaries[0]).toMatchObject({ conditions: ['restrained'], effects: [{ conditions: ['vulnerable'] }] })
  expect(out.combat?.adversaries[0].effects?.[0]).not.toHaveProperty('expires')
})

it('il critico non massimizza lo Stress e non concede Vulnerabile neppure con withHope falso', () => {
  const out = run(owner(), { ...context, roll: { success: true, crit: true, withHope: false } }, fight(), { ...request, stressDie: 1 })
  expect(out.report).toMatchObject({ stressRoll: 1, stress: 1, vulnerable: false })
  expect(out.combat?.adversaries[0].effects).toBeUndefined()
})

it('la spinta opzionale viene solo riportata come conferma di una categoria lontano dal possessore', () => {
  const pc = owner(), c = fight(), base = run(pc, context, c), pushed = run(pc, context, c, { ...request, push: true })
  expect(pushed.report?.pushed).toBe(true); expect(base.report?.pushed).toBe(false)
  expect(pushed.combat).toEqual(base.combat); expect(pushed.pcs).toEqual(base.pcs)
})

it('fallimento non risolve; il successo ignoto richiede una conferma separata', () => {
  const rng = vi.fn(() => 0), unknown = { ...context, roll: { crit: false, withHope: false } }
  expect(run(owner(), { ...context, roll: { ...context.roll, success: false } }, fight(), { ...request, successConfirmed: true }, rng).pcs).toBeUndefined()
  expect(run(owner(), unknown, fight(), request, rng).pcs).toBeUndefined()
  expect(run(owner(), unknown, fight(), { ...request, successConfirmed: true }).report?.vulnerable).toBe(true)
  expect(run(owner(), context, fight(), { ...request, confirmed: false }, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('snapshot incompatibili o identità non più disponibili non consumano RNG o modificano lo stato', () => {
  const pc = owner(), c = fight(), rng = vi.fn(() => 0), before = structuredClone({ pc, c })
  for (const patch of [{ id: '' }, { spellcast: false }, { nearAtRoll: false }, { reaction: true }, { actorId: 'missing' }, { combatId: 'other' }, { cardId: 'missing' }, { targetId: 'missing' }]) expect(run(pc, { ...context, ...patch }, c, { ...request, stressDie: undefined }, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled(); expect({ pc, c }).toEqual(before)
})

it('possessore capace, gruppo e carta attiva restano obbligatori fino alla risoluzione', () => {
  const rng = vi.fn(() => 0)
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMarked: NaN }, { hpMax: 0 }]) {
    const pc = owner(patch)
    expect(prepareDreadTerror(pc, fight(), preparation).plan).toBeUndefined()
    expect(run(pc, context, fight(), request, rng).pcs).toBeUndefined()
  }
  for (const patch of [{ inLoadout: false }, { permanentVault: true }, { mechanic: undefined }, { card: { ...card().card, level: 1 } }, { usage: { max: 1, used: 0, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }]) expect(run(owner({ domainCards: [{ ...card(), ...patch }] }), context, fight(), request, rng).pcs).toBeUndefined()
  const pc = owner()
  expect(resolveDreadTerror([pc], [], fight(), context, request, rng).pcs).toBeUndefined()
  expect(resolveDreadTerror([], [pc], fight(), context, request, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('una copia attivata o acquisita dopo il tiro non sostituisce la carta fissata', () => {
  expect(run(owner({ domainCards: [card('new')] })).pcs).toBeUndefined()
  expect(run(owner({ domainCards: [card('new'), { ...card(), inLoadout: false }] })).pcs).toBeUndefined()
  const out = run(owner({ domainCards: [card('new'), card()] }))
  expect(out.pcs?.[0].effects?.find((effect) => effect.id.startsWith('dread:terrify:used:'))?.cardId).toBe('terror')
})

it('bersagli rimossi, sconfitti o con tracce non valide bloccano prima del dado', () => {
  const rng = vi.fn(() => 0), req = { ...request, stressDie: undefined }
  expect(run(owner(), context, null, req, rng).combat).toBeUndefined()
  for (const patch of [{ defeated: true }, { hpMarked: 5 }, { hpMarked: -1 }, { hpMarked: NaN }, { stressMarked: 7 }, { stressMarked: -1 }, { stressMarked: 1.5 }]) {
    const c = fight(); c.adversaries[0] = { ...c.adversaries[0], ...patch }
    expect(run(owner(), context, c, req, rng).combat).toBeUndefined()
  }
  for (const patch of [{ hp: 0 }, { hp: NaN }, { stress: -1 }, { stress: Infinity }]) {
    const c = fight(); c.adversaries[0].template = { ...c.adversaries[0].template, ...patch }
    expect(run(owner(), context, c, req, rng).combat).toBeUndefined()
    expect(prepareDreadTerror(owner(), c, preparation).plan).toBeUndefined()
  }
  const c = fight(); c.adversaries = []
  expect(run(owner(), context, c, req, rng).combat).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
})

it('il dado del tavolo rifiuta valori fuori 1–4, frazioni e non finiti prima di usare RNG', () => {
  const rng = vi.fn(() => 0), pc = owner(), c = fight(), before = structuredClone({ pc, c })
  for (const stressDie of [0, -1, 5, 1.5, NaN, Infinity]) expect(run(pc, context, c, { ...request, stressDie }, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled(); expect({ pc, c }).toEqual(before)
})

it('il dado automatico viene tirato una volta sola dopo tutti i presupposti e resta un d4 normale', () => {
  const rng = vi.fn(() => 0.75)
  expect(run(owner(), context, fight(), { ...request, stressDie: undefined }, rng).report?.stressRoll).toBe(4)
  expect(rng).toHaveBeenCalledTimes(1)
  const replay = run(), unavailable = vi.fn(() => 0)
  expect(run(replay.pcs![0], context, replay.combat, { ...request, stressDie: undefined }, unavailable).pcs).toBeUndefined()
  expect(unavailable).not.toHaveBeenCalled()
})

it('un solo pacchetto di Stress trabocca in un unico PF anche con più Stress mancanti', () => {
  const c = fight(); c.adversaries[0].template.stress = 3; c.adversaries[0].stressMarked = 2; c.adversaries[0].hpMarked = 4
  const out = run(owner(), { ...context, roll: { ...context.roll, withHope: false } }, c, { ...request, stressDie: 4 })
  expect(out.report).toMatchObject({ stressRoll: 4, stress: 1, hp: 1, defeated: true, vulnerable: true })
  expect(out.combat?.adversaries[0]).toMatchObject({ hpMarked: 5, stressMarked: 3, defeated: true, effects: [{ conditions: ['vulnerable'] }] })
  const zero = fight(); zero.adversaries[0].template.stress = 0; zero.adversaries[0].stressMarked = 0
  expect(run(owner(), context, zero, { ...request, stressDie: 4 }).report).toMatchObject({ stress: 0, hp: 1 })
})

it('una risoluzione per risultato anche su un altro bersaglio; marker limitato al solo ultimo tiro', () => {
  const pc = owner({ effects: [{ id: 'independent', name: 'Fonte inventata', source: 'GM', conditions: ['restrained'], expires: 'manual' }] }), c = fight()
  c.adversaries.push({ ...c.adversaries[0], id: 'b' })
  const first = run(pc, context, c)
  expect(dreadTerrorUsed(first.pcs![0], context.id)).toBe(true)
  expect(run(first.pcs![0], context, first.combat).pcs).toBeUndefined()
  expect(run(first.pcs![0], { ...context, targetId: 'b' }, first.combat).pcs).toBeUndefined()
  const next = run(first.pcs![0], { ...context, id: 'next' }, first.combat, { ...request, stressDie: 1 })
  expect(next.pcs?.[0].effects?.filter((effect) => effect.id.startsWith('dread:terrify:used:'))).toHaveLength(1)
  expect(applyPcEvent(next.pcs![0], 'action').effects).toEqual(pc.effects)
})

it('ricast e fonti indipendenti conservano condizioni manuali e cause temporanee separate', () => {
  const c = fight(), fear = { ...context, roll: { ...context.roll, withHope: false } }
  c.adversaries[0].conditions = ['vulnerable']; c.adversaries[0].effects = [{ id: 'independent', name: 'Altra fonte inventata', source: 'GM', conditions: ['vulnerable'] }]
  const first = run(owner(), fear, c, { ...request, stressDie: 1 }), second = run(first.pcs![0], { ...fear, id: 'next' }, first.combat, { ...request, stressDie: 1 })
  expect(second.combat?.adversaries[0].effects).toHaveLength(2)
  const other = owner({ id: 'other', name: 'Altro incantatore inventato' })
  const third = resolveDreadTerror([second.pcs![0], other], [second.pcs![0], other], second.combat!, { ...fear, actorId: 'other', id: 'other-roll' }, { ...request, stressDie: 1 })
  expect(third.combat?.adversaries[0].effects).toHaveLength(3)
  const target = third.combat!.adversaries[0], ended = { ...target, effects: target.effects?.filter((effect) => !effect.id.startsWith('dread:terrify:source:')) }
  expect(adversaryConditions(ended)).toContain('vulnerable')
  expect(adversaryConditionSources(ended).filter((source) => source.condition === 'vulnerable')).toHaveLength(2)
})
