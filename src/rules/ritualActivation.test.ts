import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { Campaign, PC } from '../types.ts'
import { emptyCampaign } from './campaign.ts'
import { defaultShares, payAndRollRitual, planRitualActivation, registerRitualCatalyst, ritualPaidSignature, settleRitual, type RitualActivationRequest, type RitualActorInput } from './ritualActivation.ts'
import { createRitual, emptyRituals, ritualStateProblem, type KnownRitual, type RitualDefinition, type RitualsState } from './rituals.ts'

// Mago (Codice, Splendore) celebrante; Consacrato (Splendore, Valore) co-celebrante; Guerriero senza Splendore
const hero = (id = 'a', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, classId: 'wizard', subclass: 'Scuola della Conoscenza', spellcastTrait: 'knowledge', level: 8, hope: 6, scars: 0, stressMax: 6, stressMarked: 0, traits: { agility: 1, strength: 1, finesse: 0, instinct: 0, presence: 0, knowledge: 2 }, ...patch })
const seraph = (id = 'b', patch: Partial<PC> = {}) => hero(id, { classId: 'seraph', subclass: 'Emissario Divino', spellcastTrait: 'strength', ...patch })
const warrior = (id = 'c') => hero(id, { classId: 'warrior', subclass: 'Chiamata del Coraggio', spellcastTrait: '' })
const known = (patch: Partial<KnownRitual> = {}): KnownRitual => ({ id: 'k', pcId: 'a', name: 'Fonte inventata', domain: 'Splendor', power: 'medium', intent: 'Liberare il pozzo dalla malattia', trait: 'knowledge', catalyst: '', origin: 'creation', ...patch })
const definition = (patch: Partial<RitualDefinition> = {}): RitualDefinition => ({ knownId: 'k', leadId: 'a', area: 'individual', intent: 'Liberare il pozzo dalla malattia', targets: 'Il pozzo del villaggio', duration: 'Una settimana', preparations: 'Sale e preghiere', fearComplication: 'Il prete del villaggio si offende', failureA: 'Il male passa al celebrante', failureB: 'La fonte si secca', inConflict: false, threat: '', preparationDC: 13, confirmed: true, ...patch })
const stateFor = (pcs: PC[], patch: Partial<RitualDefinition> = {}, k: Partial<KnownRitual> = {}): RitualsState => createRitual({ ...emptyRituals(), enabled: true, known: [known(k)] }, pcs, definition(patch), 'rite', 10).state!
const actor = (id = 'a', hope = 9, fear = 3, patch: Partial<RitualActorInput> = {}): RitualActorInput => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, experiences: [], table: { hope, fear }, ...patch })
const request = (patch: Partial<RitualActivationRequest> = {}): RitualActivationRequest => ({ coIds: [], shares: [1], group: false, reactionDifficulty: 13, confirmed: true, actors: [actor()], ...patch })
const umbra: Campaign = { ...emptyCampaign(), frame: { id: 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } }

describe('attivazione: celebrante da solo', () => {
  it('paga prima del tiro, usa il tratto del rituale e conserva il risultato senza riaprire un tiro', () => {
    const pcs = [hero(), warrior('outside')], state = stateFor(pcs), rng = vi.fn(() => 0)
    const preview = planRitualActivation(state, pcs, 'rite', request()).plan!
    expect(preview.actors[0]).toMatchObject({ trait: 'knowledge', spell: true })
    expect(preview.preview[0]).toMatchObject({ modifier: 2, difficulty: 14 })
    expect(preview.allocations).toEqual([{ id: 'a', stress: 1, hope: 0 }])
    const paid = payAndRollRitual(state, pcs, 'rite', request(), rng)
    expect(paid.problem).toBeUndefined()
    expect(paid.pcs?.[0]).toMatchObject({ stressMarked: 1, hope: 6 })
    expect(paid.pcs?.[1]).toBe(pcs[1])
    expect(paid.state?.rites[0]).toMatchObject({ status: 'rolled', pending: { weight: 3, stress: 1, leadId: 'a', coIds: [], group: false, rolls: [{ total: 14, success: true }] } })
    expect(ritualStateProblem(paid.state)).toBeNull()
    expect(paid.state!.rites[0].pending!.paidSignature).toBe(ritualPaidSignature(paid.pcs!, ['a']))
    expect(payAndRollRitual(paid.state!, paid.pcs!, 'rite', request(), rng).problem).toContain('pagato')
    expect(rng).not.toHaveBeenCalled()
    expect(pcs[0].stressMarked).toBe(0)
  })

  it('senza Tratto da Incantatore il Tiro Rituale non è un Tiro Incantesimo', () => {
    const pcs = [warrior('a')], state = stateFor(pcs, {}, { domain: 'Blade', power: 'minor', trait: 'strength' })
    expect(planRitualActivation(state, pcs, 'rite', request()).plan?.actors[0]).toMatchObject({ trait: 'strength', spell: false })
  })

  it('2 Speranze tolgono 1 Stress, mai sotto 1; le Esperienze si pagano prima del tiro', () => {
    const pcs = [hero('a', { hope: 2, experiences: [{ name: 'Guaritrice di villaggio', bonus: 2 }] })], state = stateFor(pcs, { area: 'large' }), rng = vi.fn(() => 0)
    const discounted = request({ hopeDiscountBy: 'a', shares: [2], actors: [actor('a', 9, 3, { experiences: [0] })] })
    expect(payAndRollRitual(state, pcs, 'rite', discounted, rng).problem).toContain('Speranza')
    const paid = payAndRollRitual(state, [{ ...pcs[0], hope: 3 }], 'rite', discounted, rng)
    expect(paid.pcs?.[0]).toMatchObject({ hope: 0, stressMarked: 2 })
    expect(paid.state?.rites[0].pending).toMatchObject({ weight: 9, stress: 2, rolls: [{ modifier: 4 }] })
    expect(payAndRollRitual(state, [{ ...pcs[0], hope: 3 }], 'rite', request({ hopeDiscountBy: 'a', shares: [3] }), rng).problem).toContain('Dividete 2')
    expect(payAndRollRitual(stateFor(pcs), pcs, 'rite', request({ hopeDiscountBy: 'a' }), rng).problem).toContain('già 1 Stress')
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([hero('a', { stressMarked: 6 }), hero('a', { dead: true }), hero('a', { unconscious: true }), hero('a', { hpMarked: 6, hpMax: 6 })])('blocca un celebrante senza Stress libero o non disponibile, prima dei dadi', (pc) => {
    const rng = vi.fn(() => 0)
    expect(payAndRollRitual(stateFor([hero()]), [pc], 'rite', request(), rng).problem).toBeTruthy()
    expect(rng).not.toHaveBeenCalled()
  })

  it('oltre il limite il rito non comincia; l’Ancoraggio alza solo il limite', () => {
    const pcs = [hero('a', { level: 3 })], rng = vi.fn(() => 0)
    expect(payAndRollRitual(stateFor(pcs, { area: 'large' }), pcs, 'rite', request({ shares: [3] }), rng).problem).toContain('oltre il limite')
    const extreme = stateFor([hero()], { area: 'huge' }, { power: 'extreme', origin: 'reward' })
    expect(payAndRollRitual(extreme, [hero()], 'rite', request({ shares: [5] }), rng).problem).toContain('Ancoraggio')
    const anchored = payAndRollRitual(extreme, [hero()], 'rite', request({ shares: [5], anchor: { limit: 20, description: 'Il cuore della montagna', confirmed: true } }), rng)
    expect(anchored.state?.rites[0].pending).toMatchObject({ weight: 20, stress: 5, rolls: [{ difficulty: 20 }] })
    expect(anchored.note).toContain('Ancoraggio')
  })
})

describe('co-celebranti e Tiro d’Azione di Gruppo', () => {
  it('il co-celebrante deve avere il Dominio e paga almeno 1 Stress; ognuno allarga il limite di 1', () => {
    const pcs = [hero('a', { level: 3 }), seraph(), warrior()], state = stateFor(pcs, { area: 'large' }), rng = vi.fn(() => 0)
    const paid = payAndRollRitual(state, pcs, 'rite', request({ coIds: ['b'], shares: [2, 1] }), rng)
    expect(paid.problem).toBeUndefined()
    expect(paid.pcs?.map((p) => p.stressMarked)).toEqual([2, 1, 0])
    expect(paid.state?.rites[0].pending).toMatchObject({ coIds: ['b'], weight: 9, stress: 3 })
    expect(payAndRollRitual(state, pcs, 'rite', request({ coIds: ['c'], shares: [2, 1] }), rng).problem).toContain('non ha il Dominio')
    expect(payAndRollRitual(state, pcs, 'rite', request({ coIds: ['b'], shares: [3, 0] }), rng).problem).toContain('almeno 1')
    expect(payAndRollRitual(state, pcs, 'rite', request({ coIds: ['b'], shares: [1, 1] }), rng).problem).toContain('Dividete 3')
    expect(payAndRollRitual(state, pcs, 'rite', request({ coIds: ['a'], shares: [2, 1] }), rng).problem).toContain('diversi')
    expect(rng).not.toHaveBeenCalled()
  })

  it('con 1 Stress non si può co-celebrare; senza caselle libere il co-celebrante non paga la sua quota', () => {
    const rng = vi.fn(() => 0)
    expect(payAndRollRitual(stateFor([hero(), seraph()]), [hero(), seraph()], 'rite', request({ coIds: ['b'], shares: [1, 1] }), rng).problem).toContain('al massimo 0')
    const tired = [hero(), seraph('b', { stressMarked: 6 })]
    expect(payAndRollRitual(stateFor(tired, { area: 'small' }), tired, 'rite', request({ coIds: ['b'], shares: [1, 1] }), rng).problem).toContain('Inventato b')
    expect(rng).not.toHaveBeenCalled()
  })

  it('nel Tiro di Gruppo ogni reazione riuscita dà +1 e ogni fallita −1 al Tiro Rituale', () => {
    const pcs = [hero('a', { hope: 3 }), seraph(), seraph('d')], state = stateFor(pcs, { area: 'large' }), rng = vi.fn(() => 0)
    // celebrante 7+3+2 = 12; reazioni contro 13: 10+5+1 = 16 riesce, 2+3+1 = 6 fallisce
    const group = request({ coIds: ['b'], shares: [2, 1], group: true, actors: [actor('a', 7, 3), actor('b', 10, 5, { trait: 'strength' })] })
    const up = payAndRollRitual(state, pcs, 'rite', group, rng)
    expect(up.state?.rites[0].pending?.rolls.map((r) => [r.total, r.success])).toEqual([[13, false], [16, true]])
    expect(up.note).toContain('+1 al Tiro Rituale')
    const two = request({ coIds: ['b', 'd'], shares: [1, 1, 1], group: true, actors: [actor('a', 9, 3), actor('b', 10, 5, { trait: 'strength' }), actor('d', 2, 3, { trait: 'strength' })] })
    expect(payAndRollRitual(state, pcs, 'rite', two, rng).state?.rites[0].pending?.rolls[0]).toMatchObject({ total: 14, modifier: 2, success: true })
    expect(payAndRollRitual(state, pcs, 'rite', request({ group: true }), rng).problem).toContain('almeno un co-celebrante')
    expect(payAndRollRitual(state, pcs, 'rite', request({ coIds: ['b'], shares: [2, 1], group: true }), rng).problem).toContain('Tiro di Gruppo')
    expect(rng).not.toHaveBeenCalled()
    // le reazioni non danno Speranza né Paura; l'esito è quello del celebrante
    const settled = settleRitual(up.state!, up.pcs!, 'rite', 'b')
    expect(settled.fearDelta).toBe(0)
    expect(settled.pcs?.map((p) => p.hope)).toEqual([4, 6, 6])
  })

  it('la divisione proposta dà 1 Stress a ogni co-celebrante e il resto al celebrante', () => {
    expect(defaultShares(3, 0)).toEqual([3])
    expect(defaultShares(3, 2)).toEqual([1, 1, 1])
    expect(defaultShares(5, 1)).toEqual([4, 1])
  })
})

describe('catalizzatore', () => {
  it('registra una risorsa limitata, dimezza il Peso una volta e ne consuma una unità', () => {
    const base = [hero()], state = stateFor(base, { area: 'huge' }, { power: 'major', origin: 'discovery' })
    const registered = registerRitualCatalyst(base, 'a', 'Vetro di fulmine', 2, 'vetro').pcs!
    expect(registerRitualCatalyst(registered, 'a', 'Vetro di fulmine', 2, 'vetro').problem).toBeTruthy()
    expect(registerRitualCatalyst(base, 'a', 'x', 0, 'y').problem).toBeTruthy()
    const catalyst = { ownerId: 'a', resourceId: 'ritual:catalyst:vetro', confirmed: true }
    expect(payAndRollRitual(state, registered, 'rite', request({ shares: [4] }), vi.fn(() => 0)).problem).toContain('oltre il limite')
    const paid = payAndRollRitual(state, registered, 'rite', request({ shares: [2], catalyst }), vi.fn(() => 0))
    expect(paid.state?.rites[0].pending).toMatchObject({ weight: 8, stress: 2, catalystName: 'Vetro di fulmine', rolls: [{ difficulty: 17 }] })
    expect(paid.pcs?.[0].resources?.find((r) => r.id === catalyst.resourceId)?.current).toBe(1)
    expect(payAndRollRitual(state, registered, 'rite', request({ shares: [2], catalyst: { ...catalyst, confirmed: false } }), vi.fn(() => 0)).problem).toBeTruthy()
    expect(planRitualActivation(stateFor(registered), registered, 'rite', request({ catalyst })).plan?.budget.catalystUseful).toBe(false)
  })
})

describe('esiti del Tiro Rituale', () => {
  const settle = (hope: number, fear: number, choice?: 'a' | 'b', pcs = [hero('a', { stressMarked: 2, hope: 3 })]) => {
    const paid = payAndRollRitual(stateFor(pcs), pcs, 'rite', request({ actors: [actor('a', hope, fear)] }), vi.fn(() => 0))
    return { paid, final: settleRitual(paid.state!, paid.pcs!, 'rite', choice) }
  }
  it('critico: realizza l’intento, +1 Speranza e libera 1 Stress dopo il pagamento', () => {
    const { paid, final } = settle(2, 2)
    expect(paid.pcs?.[0].stressMarked).toBe(3)
    expect(final.pcs?.[0]).toMatchObject({ hope: 4, stressMarked: 2 })
    expect(final.state?.rites[0].resolution).toMatchObject({ outcome: 'crit', text: 'Liberare il pozzo dalla malattia' })
  })
  it('successo con Paura: intento e complicazione separata, 1 Paura senza spenderla', () => {
    const { final } = settle(3, 9)
    expect(final.fearDelta).toBe(1)
    expect(final.state?.rites[0].resolution?.text).toContain('Il prete del villaggio si offende')
  })
  it('fallimento con Speranza: il giocatore sceglie la catastrofe, +1 Speranza; il contraccolpo è solo un’indicazione', () => {
    const { paid, final } = settle(6, 2)
    expect(final.problem).toContain('il giocatore sceglie')
    const chosen = settleRitual(paid.state!, paid.pcs!, 'rite', 'b')
    expect(chosen.pcs?.[0]).toMatchObject({ hope: 4, hpMarked: 0 })
    expect(chosen.state?.rites[0].resolution).toMatchObject({ outcome: 'failureHope', failureChoice: 'b', text: 'catastrofe B: La fonte si secca' })
    expect(chosen.note).toContain('danno Maggiore')
  })
  it('fallimento con Paura: sceglie il GM, +1 Paura, nessun danno automatico', () => {
    const { final } = settle(2, 6, 'a')
    expect(final.fearDelta).toBe(1)
    expect(final.pcs?.[0].hpMarked).toBe(0)
    expect(final.state?.rites[0].resolution).toMatchObject({ outcome: 'failureFear', failureChoice: 'a' })
  })
})

describe('Furia, dadi fisici e conferma persistente', () => {
  it('l’ultimo Stress del lupo scatena Furia prima dei Dualità e termina la forma', () => {
    const pcs = [hero('a', { level: 1, stressMarked: 5, scars: 2, hf: { transformation: 'werewolf', wolfForm: true } })], state = stateFor(pcs), rng = vi.fn(() => 0)
    const paid = payAndRollRitual(state, pcs, 'rite', request({ actors: [actor('a', 9, 3, { table: undefined })] }), rng, umbra)
    expect(paid.pcs?.[0]).toMatchObject({ hpMarked: 0, stressMarked: 6, hf: { wolfForm: false } })
    expect(paid.note).toContain('Furia Ululante')
    expect(paid.note).toContain('Vulnerabile')
  })

  it('un partecipante modificato impone la gestione manuale; un estraneo può cambiare liberamente', () => {
    const pcs = [hero(), warrior('outside')], paid = payAndRollRitual(stateFor(pcs), pcs, 'rite', request())
    expect(settleRitual(paid.state!, [paid.pcs![0], { ...paid.pcs![1], name: 'Altro nome' }], 'rite').problem).toBeUndefined()
    const changed = [{ ...paid.pcs![0], hpMarked: 1 }, paid.pcs![1]], rng = vi.fn(() => 0)
    expect(settleRitual(paid.state!, changed, 'rite', undefined, false, rng).problem).toContain('gestione manuale')
    const final = settleRitual(paid.state!, changed, 'rite', undefined, true, rng)
    expect(final.pcs).toBe(changed)
    expect(final.state?.rites[0].resolution?.manualOrdinary).toBe(true)
  })

  it('un risultato corrotto e il modulo spento non consentono premi o nuovi dadi', () => {
    const pcs = [hero()], state = stateFor(pcs), paid = payAndRollRitual(state, pcs, 'rite', request()), rng = vi.fn(() => 0)
    const corrupted = structuredClone(paid.state!)
    corrupted.rites[0].pending!.rolls[0].withHope = false
    expect(settleRitual(corrupted, paid.pcs!, 'rite', undefined, false, rng).problem).toContain('incoerente')
    expect(payAndRollRitual({ ...state, enabled: false }, pcs, 'rite', request(), rng).problem).toContain('disattivati')
    expect(settleRitual({ ...paid.state!, enabled: false }, paid.pcs!, 'rite', undefined, false, rng).problem).toContain('disattivati')
    expect(rng).not.toHaveBeenCalled()
  })

  it('rispetta il gruppo dell’avventura al pagamento', () => {
    const pcs = [hero(), seraph()], state = stateFor(pcs, { area: 'small' }), rng = vi.fn(() => 0)
    const campaign: Campaign = { ...emptyCampaign(), adventures: [{ adventureId: 'adventure', title: 'Inventata', status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: true, pcIds: ['a'] }] }
    expect(payAndRollRitual(state, pcs, 'rite', request({ coIds: ['b'], shares: [1, 1] }), rng, campaign).problem).toContain('avventura attiva')
    expect(payAndRollRitual(state, pcs, 'rite', request({ shares: [2] }), rng, campaign).pcs?.[1]).toBe(pcs[1])
  })

  it('il vantaggio richiede il d6 fisico; Esperienze duplicate, attacchi e array sparsi sono respinti', () => {
    const pcs = [hero('a', { experiences: [{ name: 'Luce', bonus: 2 }] })], state = stateFor(pcs), rng = vi.fn(() => 0)
    expect(payAndRollRitual(state, pcs, 'rite', request({ actors: [actor('a', 9, 3, { advantage: 1 })] }), rng).problem).toContain('d6')
    expect(payAndRollRitual(state, pcs, 'rite', request({ actors: [actor('a', 9, 3, { advantage: 1, table: { hope: 9, fear: 3, advantageDie: 4 } })] }), rng).state?.rites[0].pending?.rolls[0]).toMatchObject({ total: 18, advantageApplied: 4 })
    expect(payAndRollRitual(state, pcs, 'rite', request({ actors: [actor('a', 9, 3, { experiences: [0, 0] })] }), rng).problem).toContain('Esperienze')
    expect(payAndRollRitual(state, pcs, 'rite', request({ actors: [actor('a', 9, 3, { euphoriaWeapon: 'primary' })] }), rng).problem).toContain('non dichiara attacchi')
    for (const bad of [request({ actors: new Array<RitualActorInput>(1) }), request({ actors: [actor('a', 9, 3, { experiences: new Array<number>(1) })] }), request({ shares: new Array<number>(1) })]) expect(payAndRollRitual(state, pcs, 'rite', bad, rng).problem).toBeDefined()
    expect(rng).not.toHaveBeenCalled()
  })
})
