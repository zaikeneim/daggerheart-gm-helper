import { describe, expect, it, vi } from 'vitest'
import type { Campaign, CampaignTracker, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign, FRAME_PRESETS, resetPcTokens } from './campaign.ts'
import { pcStats } from './equipment.ts'
import { planIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'
import { planWithering, resolveWitheringDamage, witheringAvailable, type WitheringRequest } from './withering.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Viandante inventato', coreRules: 'manual', classId: 'warrior', subclass: '', level: 3, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, hope: 6, scars: 0, armor: { id: 'a', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, armorMarked: 0, effects: [], hf: {}, ...patch })
const campaign = (tokens = 0): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-la-selva-avvizzente', name: 'La Selva Avvizzente', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }, trackers: [{ ...FRAME_PRESETS['the-witherwild'].trackers[0], id: 'w', pcValues: { p: tokens, q: 4 } }] })
const request = (pc = hero(), patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'hit', pcId: pc.id, amount: pcStats(pc).severe, damageType: 'phy', resistance: 'none', direct: false, useArmor: false, ...patch })
const run = (pc = hero(), state = campaign(), damage = request(pc), selection: WitheringRequest = { confirmed: true, value: 12 }, combat: Combat | null = null, rng = vi.fn(() => 0.5)) => resolveWitheringDamage([pc], combat, state, damage, selection, () => 'id', rng)

describe('Corruzione dalla Selva Avvizzente', () => {
  it('aggiunge un gettone prima del confronto, senza premi ordinari o mutazioni degli ingressi', () => {
    const pc = hero(), state = campaign(2), before = structuredClone([pc, state]), rng = vi.fn(() => 0.5)
    const out = run(pc, state, request(pc), { confirmed: true, value: 4 }, null, rng)
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 2, hope: 6, scars: 0 })
    expect(out.campaign?.trackers[0].pcValues).toEqual({ p: 3, q: 4 })
    expect(out.note).toContain('Dado Paura 4'); expect(rng).not.toHaveBeenCalled(); expect([pc, state]).toEqual(before)
  })
  it('uguaglianza al nuovo totale assegna cicatrice, azzera soltanto i gettoni del destinatario e limita Speranza', () => {
    const out = run(hero(), campaign(2), request(), { confirmed: true, value: 3 })
    expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, scars: 1, hope: 5, stressMarked: 2 })
    expect(out.campaign?.trackers[0].pcValues).toEqual({ p: 0, q: 4 })
    expect(out.note).toContain('cambiamento permanente')
  })
  it('l’anteprima non tira; un valore omesso tira un solo d12 alla risoluzione', () => {
    const pc = hero(), state = campaign(), rng = vi.fn(() => 0.5), before = structuredClone([pc, state])
    expect(planWithering(state, planIncomingDamage([pc], null, request(pc)).plan, { confirmed: true }).tokens).toBe(1)
    expect([pc, state]).toEqual(before)
    const out = run(pc, state, request(pc), { confirmed: true }, null, rng)
    expect(out.note).toContain('Dado Paura 7'); expect(rng).toHaveBeenCalledTimes(1)
  })
  it('Armatura, resistenza e immunità possono eliminare il Grave e bloccano prima dei dadi', () => {
    const rng = vi.fn(() => 0.5)
    for (const patch of [{ useArmor: true }, { resistance: 'resistant' as const }, { resistance: 'immune' as const }, { amount: 0 }, { amount: 1 }]) expect(run(hero(), campaign(), request(hero(), patch), { confirmed: true }, null, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    expect(run(hero(), campaign(), request(hero(), { useArmor: true, direct: true })).campaign?.trackers[0].pcValues.p).toBe(1)
  })
  it('PF evitati, ultimo PF e danno Massiccio non cancellano la gravità del danno', () => {
    expect(run(hero(), campaign(), request(hero(), { hpReduction: 3 })).pcs?.[0].hpMarked).toBe(1)
    expect(run(hero(), campaign(), request(hero(), { hpReduction: 3 })).campaign?.trackers[0].pcValues.p).toBe(1)
    expect(run(hero({ hpMarked: 5 })).pcs?.[0].hpMarked).toBe(6)
    expect(run(hero({ hpMarked: 5 })).campaign?.trackers[0].pcValues.p).toBe(1)
    expect(run(hero(), campaign(), request(hero(), { amount: pcStats(hero()).severe * 2, massiveRule: true })).campaign?.trackers[0].pcValues.p).toBe(1)
  })
  it('Protettore Fedele riceve gettone e cicatrice al posto del bersaglio originario', () => {
    const pc = hero({ hpMarked: 4 }), guardian = hero({ id: 'g', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery' })
    const out = resolveWitheringDamage([pc, guardian], null, campaign(), request(pc, { protection: { redirectId: 'g', confirmed: true } }), { confirmed: true, value: 1 }, () => 'id')
    expect(out.pcs?.[0]).toEqual(pc)
    expect(out.pcs?.[1]).toMatchObject({ hpMarked: 4, stressMarked: 3, scars: 1, hope: 5 })
    expect(out.campaign?.trackers[0].pcValues).toEqual({ p: 0, q: 4, g: 0 })
  })
  it('la cicatrice segue i premi del danno e conserva il nuovo massimo di Speranza', () => {
    const pc = hero({ classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', hope: 5 })
    const out = run(pc, campaign(), request(pc, { protection: { notOverYet: 'hope', confirmed: true } }), { confirmed: true, value: 1 })
    expect(out.pcs?.[0]).toMatchObject({ hope: 5, scars: 1 })
  })
  it('l’ultima casella di Speranza produce un promemoria senza decidere la morte nella narrazione', () => {
    const out = run(hero({ scars: 5, hope: 1 }), campaign(), request(), { confirmed: true, value: 1 })
    expect(out.pcs?.[0]).toMatchObject({ scars: 6, hope: 0, dead: false })
    expect(out.note).toContain('il viaggio del personaggio finisce')
  })
  it('richiede il modello attivo, il tracciato univoco e i vincoli del preset', () => {
    const state = campaign()
    for (const id of ['the-witherwild', 'imp-frame-la-selva-avvizzente', 'imp~core~frame-the-witherwild']) expect(witheringAvailable({ ...state, frame: { ...state.frame!, id } })).toBe(true)
    for (const changed of [{ ...state, frame: null }, { ...state, frame: { ...state.frame!, id: 'other' } }, { ...state, trackers: [] }, { ...state, trackers: [state.trackers[0], { ...state.trackers[0], id: 'duplicate' }] }]) expect(run(hero(), changed).pcs).toBeUndefined()
    for (const patch of [{ perPc: false }, { max: 12 }, { min: 1 }, { sessionReset: 'none' as const }, { rule: 'endurance' as const }]) expect(run(hero(), { ...state, trackers: [{ ...state.trackers[0], ...patch }] }).pcs).toBeUndefined()
  })
  it('dado, contatori e cicatrici malformati non applicano danno, costo del Lupo o RNG', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: false } }), req = request(pc, { wolf: true }), rng = vi.fn(() => 0.5)
    for (const value of [0, 13, 2.5, NaN]) expect(run(pc, campaign(), req, { confirmed: true, value }, null, rng).pcs).toBeUndefined()
    for (const tokens of [-1, 0.5, NaN, Number.MAX_SAFE_INTEGER]) expect(run(pc, campaign(tokens), req, { confirmed: true }, null, rng).pcs).toBeUndefined()
    expect(run(hero({ scars: NaN }), campaign(), request(), { confirmed: true }, null, rng).pcs).toBeUndefined()
    expect(run(pc, campaign(), req, { confirmed: false }, null, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('Furia e Dado Paura vengono tirati una sola volta e restano nella stessa proposta', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: false } }), rng = vi.fn(() => 0.5)
    const out = run(pc, campaign(), request(pc, { wolf: true }), { confirmed: true }, null, rng)
    expect(out.pcs?.[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
    expect(out.note).toContain('Furia Ululante'); expect(out.note).toContain('Dado Paura 7'); expect(rng).toHaveBeenCalledTimes(3)
  })
  it('la ricevuta del danno blocca ripetizioni prima del dado e conserva il tracciato dopo una nuova sessione', () => {
    const combat: Combat = { id: 'c', name: 'Scontro', startedAt: 0, environment: null, adversaries: [] }, rng = vi.fn(() => 0.5)
    const first = run(hero(), campaign(), request(), { confirmed: true, value: 12 }, combat)
    const reset = resetPcTokens(first.campaign!.trackers)
    expect(reset.fearGain).toBe(5); expect(reset.trackers[0].pcValues).toEqual({})
    const repeated = run(first.pcs![0], { ...first.campaign!, trackers: reset.trackers }, request(), { confirmed: true }, first.combat, rng)
    expect(repeated.pcs).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })
  it('conserva contatori diversi e tutti gli altri valori della campagna', () => {
    const state = campaign(), manual: CampaignTracker = { ...state.trackers[0], id: 'manual', name: 'Riserva inventata', sessionReset: 'none', pcValues: { p: 9 } }
    state.trackers.push(manual); state.notes = 'Nota privata inventata'
    const out = run(hero(), state)
    expect(out.campaign).toEqual({ ...state, trackers: [{ ...state.trackers[0], pcValues: { p: 1, q: 4 } }, manual] })
  })
})
