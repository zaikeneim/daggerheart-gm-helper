import { describe, expect, it } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { newCompanion } from './companion.ts'
import { blessedBranchAvailable, blessedBranchCandidates, lightBlessedBranch } from './blessedBranch.ts'

const pc = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Presente ${id}`, hope: 1, scars: 0, stressMarked: 2, hpMarked: 3, ...patch })
const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }, adventures: [{ adventureId: 'a', title: 'Inventata', status: 'active', pcIds: ['p', 'q'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }] })
const run = (pcs = [pc(), pc('q'), pc('outside')], pcIds = ['p'], state = campaign()) => lightBlessedBranch(pcs, state, { pcIds, confirmed: true, place: 'Radura inventata' })

describe('Ramo Benedetto', () => {
  it('assegna tre Speranze soltanto ai presenti selezionati senza mutare ingressi o altre risorse', () => {
    const pcs = [pc(), pc('q'), pc('outside')], state = campaign(), before = structuredClone([pcs, state]), result = run(pcs, ['p'], state)
    expect(result.pcs?.[0]).toEqual({ ...pcs[0], hope: 4 }); expect(result.pcs?.[1]).toBe(pcs[1]); expect(result.pcs?.[2]).toBe(pcs[2])
    expect(result.note).toContain('Presente p +3 Speranze (4/6)'); expect(result.note).toContain('Radura inventata'); expect([pcs, state]).toEqual(before)
  })
  it('più presenti ricevono il beneficio entro i rispettivi massimi e il report mostra i delta reali', () => {
    const result = run([pc('p', { hope: 5 }), pc('q', { hope: 3, scars: 2 })], ['p', 'q'])
    expect(result.pcs?.map((p) => p.hope)).toEqual([6, 4]); expect(result.note).toContain('Presente p +1'); expect(result.note).toContain('Presente q +1')
  })
  it('massimo pieno e zero spazi non generano Speranze eccedenti', () => {
    const result = run([pc('p', { hope: 6 }), pc('q', { hope: 0, scars: 6 })], ['p', 'q'])
    expect(result.pcs?.map((p) => p.hope)).toEqual([6, 0]); expect(result.note).toContain('+0 Speranze')
  })
  it('rispetta la casella aggiuntiva di Luce nell’Oscurità', () => {
    const hero = pc('p', { classId: 'ranger', subclass: 'Ferale', companion: { ...newCompanion(), upgrades: ['light'] }, hope: 5 })
    expect(run([hero]).pcs?.[0].hope).toBe(7)
  })
  it('non esclude un presente incosciente o all’ultimo PF: il beneficio non è un’azione del destinatario', () => {
    const hero = pc('p', { unconscious: true, hpMarked: 6 })
    expect(run([hero]).pcs?.[0]).toEqual({ ...hero, hope: 4 })
  })
  it('morti, assenti, ID duplicati o non più presenti invalidano tutta la proposta', () => {
    const pcs = [pc(), pc('q', { dead: true }), pc('outside')]
    for (const ids of [['p', 'q'], ['p', 'outside'], ['p', 'missing'], ['p', 'p'], []]) expect(run(pcs, ids).pcs).toBeUndefined()
    expect(run([pc(), pc()]).pcs).toBeUndefined(); expect(pcs[0].hope).toBe(1)
  })
  it('senza elenco dell’avventura permette la scelta tra tutti i PG viventi della campagna', () => {
    const state = { ...campaign(), adventures: [] }, pcs = [pc(), pc('outside')]
    expect(blessedBranchCandidates(pcs, state)).toHaveLength(2)
    expect(run(pcs, ['outside'], state).pcs?.[1].hope).toBe(4)
  })
  it('richiede il modello riconosciuto e conferma di una nuova accensione', () => {
    const state = campaign()
    for (const id of ['the-age-of-umbra', 'imp-frame-l-era-di-umbra', 'imp~core~frame-the-age-of-umbra']) expect(blessedBranchAvailable({ ...state, frame: { ...state.frame!, id } })).toBe(true)
    expect(run([pc()], ['p'], { ...state, frame: null }).pcs).toBeUndefined()
    expect(run([pc()], ['p'], { ...state, frame: { ...state.frame!, id: 'other' } }).pcs).toBeUndefined()
    expect(lightBlessedBranch([pc()], state, { pcIds: ['p'], confirmed: false }).pcs).toBeUndefined()
  })
  it('tracciati malformati o fuori massimo bloccano tutti i destinatari prima delle modifiche', () => {
    for (const patch of [{ hope: NaN }, { hope: -1 }, { hope: 7 }, { hope: 1.5 }, { scars: NaN }, { scars: -1 }, { scars: 7 }]) expect(run([pc(), pc('q', patch)], ['p', 'q']).pcs).toBeUndefined()
  })
  it('non introduce ricariche, costi o consumi: una successiva accensione confermata è un nuovo evento', () => {
    const first = run([pc()]), next = run(first.pcs)
    expect(next.pcs?.[0].hope).toBe(6)
    expect(next.pcs?.[0].resources).toEqual(first.pcs?.[0].resources)
  })
})
