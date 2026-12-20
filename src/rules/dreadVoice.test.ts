import { expect, it, vi } from 'vitest'
import type { Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { adversaryConditionSources, adversaryConditions } from './adversaryEffects.ts'
import { applyPcEvent } from './effects.ts'
import { dreadVoiceUsed, prepareDreadVoice, resolveDreadVoice, type DreadVoiceContext, type DreadVoicePreparation } from './dreadVoice.ts'

const voice = (id = 'voice'): PcDomainCard => ({ id, card: { id: 'invented-voice', name: 'Voce del Terrore', domain: 'Dread', level: 1, type: 'Spell', recallCost: 0, source: 'import', text: 'Descrizione originale di prova.' }, inLoadout: true, exhausted: false, tokens: 2, mechanic: 'dread-voice-of-terror' })
const owner = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Incantatore inventato', hope: 0, stressMarked: 2, domainCards: [voice()], ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Prova inventata', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), hp: 5, stress: 3 }, hpMarked: 1, stressMarked: 1, defeated: false, acted: false, tokens: 0, conditions: [], notes: 'Nota inventata' }] })
const preparation: DreadVoicePreparation = { targetId: 'a', visible: true, spellcast: true, reaction: false, applied: true, attack: false }
const context: DreadVoiceContext = { id: 'r', actorId: 'p', combatId: 'c', cardId: 'voice', targetId: 'a', spellcast: true, visibleAtRoll: true, reaction: false, roll: { success: true, crit: false } }
const request = { confirmed: true, successConfirmed: false }
const run = (pc = owner(), ctx = context, c: Combat | null = fight(), req = request) => resolveDreadVoice([pc], [pc], c, ctx, req)

it('prepara un bersaglio visibile e una carta precisa prima del tiro, senza portata o costo', () => {
  const pc = owner(), c = fight(), random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Nessun tiro previsto') })
  try {
    const prepared = prepareDreadVoice(pc, c, preparation)
    expect(prepared.plan).toEqual({ actorId: 'p', combatId: 'c', cardId: 'voice', targetId: 'a', spellcast: true, visibleAtRoll: true })
    pc.domainCards[0].id = 'changed'; c.adversaries[0].id = 'changed'
    expect(prepared.plan?.cardId).toBe('voice'); expect(prepared.plan?.targetId).toBe('a')
    expect(random).not.toHaveBeenCalled()
  } finally { random.mockRestore() }
})

it('rifiuta preparazione implicita, attacchi anche magici, reazioni e risorse non applicate', () => {
  for (const patch of [{ spellcast: false }, { reaction: true }, { applied: false }, { attack: true }, { visible: false }, { targetId: '' }, { targetId: 'missing' }]) {
    expect(prepareDreadVoice(owner(), fight(), { ...preparation, ...patch }).plan).toBeUndefined()
  }
  expect(prepareDreadVoice(owner(), null, preparation).plan).toBeUndefined()
  expect(prepareDreadVoice(owner({ domainCards: [] }), fight(), preparation).plan).toBeUndefined()
})

it('aggiunge insieme uno Stress e una causa temporanea di Trattenuto, senza altre modifiche', () => {
  const pc = owner(), other = owner({ id: 'other' }), c = fight(), before = structuredClone({ pc, other, c })
  c.adversaries.push({ ...c.adversaries[0], id: 'b' })
  const out = resolveDreadVoice([pc, other], [pc], c, context, request)
  expect(out.report).toEqual({ stress: 1, hp: 0, defeated: false, targetLabel: 'Nemico inventato' })
  expect(out.combat?.adversaries[0]).toMatchObject({ hpMarked: 1, stressMarked: 2, conditions: [], acted: false, tokens: 0, effects: [{ conditions: ['restrained'] }] })
  expect(out.combat?.adversaries[0].effects?.[0]).not.toHaveProperty('expires')
  expect(out.combat?.adversaries[1]).toBe(c.adversaries[1])
  expect({ ...out.pcs![0], effects: undefined }).toEqual({ ...pc, effects: undefined })
  expect(out.pcs?.[1]).toBe(other)
  expect(pc).toEqual(before.pc); expect(other).toEqual(before.other)
  expect(c.adversaries[0]).toEqual(before.c.adversaries[0])
})

it('fallimento non applica effetti; critico e successo senza Difficoltà seguono conferme distinte', () => {
  expect(run(owner(), { ...context, roll: { success: false, crit: false } }, fight(), { ...request, successConfirmed: true }).pcs).toBeUndefined()
  const unknown = { ...context, roll: { crit: false } }
  expect(run(owner(), unknown).pcs).toBeUndefined()
  expect(run(owner(), unknown, fight(), { ...request, successConfirmed: true }).pcs).toBeDefined()
  expect(run(owner(), { ...context, roll: { crit: true } }).pcs).toBeDefined()
  expect(run(owner(), context, fight(), { ...request, confirmed: false }).pcs).toBeUndefined()
})

it('rifiuta snapshot assenti o incompatibili senza cambiare il tavolo', () => {
  const pc = owner(), c = fight(), before = structuredClone({ pc, c })
  for (const patch of [{ id: '' }, { spellcast: false }, { visibleAtRoll: false }, { reaction: true }, { actorId: 'missing' }, { combatId: 'other' }, { cardId: 'other' }, { targetId: 'missing' }]) {
    const out = run(pc, { ...context, ...patch }, c)
    expect(out.pcs).toBeUndefined(); expect(out.combat).toBeUndefined()
  }
  expect({ pc, c }).toEqual(before)
})

it('richiede ancora il proprietario capace nel gruppo e la stessa carta attiva', () => {
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMarked: NaN }, { hpMax: 0 }]) {
    const pc = owner(patch)
    expect(prepareDreadVoice(pc, fight(), preparation).plan).toBeUndefined()
    expect(run(pc).pcs).toBeUndefined()
  }
  for (const patch of [{ inLoadout: false }, { permanentVault: true }, { mechanic: undefined }, { usage: { max: 1, used: 0, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }, { card: { ...voice().card, level: 2 } }]) {
    const pc = owner({ domainCards: [{ ...voice(), ...patch }] })
    expect(prepareDreadVoice(pc, fight(), preparation).plan).toBeUndefined()
    expect(run(pc).pcs).toBeUndefined()
  }
  const pc = owner()
  expect(resolveDreadVoice([pc], [], fight(), context, request).pcs).toBeUndefined()
  expect(resolveDreadVoice([], [pc], fight(), context, request).pcs).toBeUndefined()
})

it('una copia diversa acquisita dopo il tiro non sostituisce la carta catturata', () => {
  const old = voice(), newer = voice('newer')
  expect(run(owner({ domainCards: [newer] })).pcs).toBeUndefined()
  expect(run(owner({ domainCards: [newer, { ...old, inLoadout: false }] })).pcs).toBeUndefined()
  const out = run(owner({ domainCards: [newer, old] }))
  expect(out.pcs?.[0].effects?.find((e) => e.id.startsWith('dread:voice-of-terror:used:'))?.cardId).toBe(old.id)
  expect(out.combat?.adversaries[0].effects?.[0].id).toContain(':voice')
})

it('bersaglio rimosso o sconfitto e tracce non valide annullano entrambe le conseguenze', () => {
  expect(run(owner(), context, null).pcs).toBeUndefined()
  const missing = fight(); missing.adversaries = []
  expect(run(owner(), context, missing).pcs).toBeUndefined()
  for (const patch of [{ defeated: true }, { hpMarked: 5 }, { hpMarked: -1 }, { hpMarked: NaN }, { hpMarked: 1.5 }, { stressMarked: 4 }, { stressMarked: -1 }, { stressMarked: Infinity }, { stressMarked: 1.5 }]) {
    const c = fight(); c.adversaries[0] = { ...c.adversaries[0], ...patch }
    expect(run(owner(), context, c).combat).toBeUndefined()
  }
  for (const patch of [{ hp: 0 }, { hp: NaN }, { stress: -1 }, { stress: NaN }]) {
    const c = fight(); c.adversaries[0].template = { ...c.adversaries[0].template, ...patch }
    expect(run(owner(), context, c).combat).toBeUndefined()
    expect(prepareDreadVoice(owner(), c, preparation).plan).toBeUndefined()
  }
})

it('lo Stress pieno usa soltanto il PF di overflow e può sconfiggere il bersaglio', () => {
  const c = fight(); c.adversaries[0].stressMarked = 3; c.adversaries[0].hpMarked = 4
  const out = run(owner(), context, c)
  expect(out.report).toEqual({ stress: 0, hp: 1, defeated: true, targetLabel: 'Nemico inventato' })
  expect(out.combat?.adversaries[0]).toMatchObject({ stressMarked: 3, hpMarked: 5, defeated: true, effects: [{ conditions: ['restrained'] }] })
  const zeroStress = fight(); zeroStress.adversaries[0].template.stress = 0; zeroStress.adversaries[0].stressMarked = 0
  expect(run(owner(), context, zeroStress).report).toMatchObject({ stress: 0, hp: 1 })
})

it('impedisce replay anche su un altro bersaglio e conserva un solo marker del risultato', () => {
  const pc = owner({ effects: [{ id: 'independent', name: 'Effetto inventato', source: 'GM', conditions: ['vulnerable'], expires: 'manual' }] }), c = fight()
  c.adversaries.push({ ...c.adversaries[0], id: 'b' })
  const first = run(pc, context, c)
  expect(dreadVoiceUsed(first.pcs![0], context.id)).toBe(true)
  expect(run(first.pcs![0], context, first.combat).pcs).toBeUndefined()
  expect(run(first.pcs![0], { ...context, targetId: 'b' }, first.combat).pcs).toBeUndefined()
  const nextContext = { ...context, id: 'next' }, second = run(first.pcs![0], nextContext, first.combat)
  expect(second.pcs?.[0].effects?.filter((e) => e.id.startsWith('dread:voice-of-terror:used:'))).toHaveLength(1)
  expect(dreadVoiceUsed(second.pcs![0], nextContext.id)).toBe(true)
  expect(second.pcs?.[0].effects).toContainEqual(pc.effects![0])
  expect(applyPcEvent(second.pcs![0], 'action').effects).toEqual(pc.effects)
})

it('recast della stessa fonte non accumula condizioni e le altre cause restano indipendenti', () => {
  const c = fight(), manual = ['restrained' as const], otherEffect = { id: 'independent', name: 'Altra fonte inventata', source: 'GM', conditions: ['restrained' as const] }
  c.adversaries[0].conditions = manual; c.adversaries[0].effects = [otherEffect]
  const first = run(owner(), context, c), second = run(first.pcs![0], { ...context, id: 'next' }, first.combat)
  expect(second.combat?.adversaries[0].effects).toHaveLength(2)
  expect(second.combat?.adversaries[0].effects).toContainEqual(otherEffect)
  expect(second.combat?.adversaries[0].conditions).toBe(manual)
  const target = second.combat!.adversaries[0]
  const ended = { ...target, effects: target.effects?.filter((e) => e.id === otherEffect.id) }
  expect(adversaryConditions(ended)).toContain('restrained')
  expect(adversaryConditionSources(ended).filter((s) => s.condition === 'restrained')).toHaveLength(2)
})

it('fonti di personaggi e copie differenti mantengono cause distinte sullo stesso bersaglio', () => {
  const first = run(), otherOwner = owner({ id: 'other', name: 'Altro incantatore inventato' })
  const second = resolveDreadVoice([first.pcs![0], otherOwner], [first.pcs![0], otherOwner], first.combat!, { ...context, id: 'other-roll', actorId: otherOwner.id }, request)
  expect(second.combat?.adversaries[0].effects).toHaveLength(2)
  const thirdOwner = { ...second.pcs![0], domainCards: [voice(), voice('copy')] }
  const third = run(thirdOwner, { ...context, id: 'copy-roll', cardId: 'copy' }, second.combat)
  expect(third.combat?.adversaries[0].effects).toHaveLength(3)
  expect(new Set(third.combat?.adversaries[0].effects?.map((e) => e.id)).size).toBe(3)
})
