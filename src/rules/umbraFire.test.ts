import { describe, expect, it, vi } from 'vitest'
import type { Campaign, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const campaign = (id = 'imp-frame-l-era-di-umbra'): Campaign => ({ ...emptyCampaign(), frame: { id, name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const druid = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Druido inventato', coreRules: 'manual', classId: 'druid', subclass: 'Custode degli Elementi', subclassStage: 'foundation', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, scars: 3, hope: 3, classState: { channel: { element: 'fire', aura: false } }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), id: 't', type: 'Standard', major: 5, severe: 10, hp: 6 }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, acted: false, defeated: false, notes: '' }] })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'hit', pcId: 'p', amount: 1, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, attackHit: true, enemyId: 'a', melee: true, protection: { fire: true, fireValue: 4, confirmed: true }, ...patch })
const run = (pcs = [druid()], req = request(), combat = fight(), frame = campaign(), rng = () => 0) => resolveIncomingDamage(pcs, combat, req, () => 'id', rng, frame)

describe('Cicatrici Umbra nella Risposta di Fuoco', () => {
  it('aggiunge le Cicatrici al d10 una volta e applica danno subito e risposta insieme', () => {
    const pcs = [druid()], c = fight(), frame = campaign(), before = structuredClone([pcs, c, frame])
    const result = run(pcs, request(), c, frame)
    expect(result.pcs?.[0].hpMarked).toBe(1)
    expect(result.combat?.adversaries[0].hpMarked).toBe(2)
    expect(result.note).toContain('Risposta di Fuoco: 7 danni magici')
    expect(result.note).toContain('+3 dalle Cicatrici incluso prima delle resistenze')
    expect([pcs, c, frame]).toEqual(before)
    expect(run(result.pcs!, request(), result.combat!, frame).problem).toContain('già')
  })
  it('resistenza comprende il bonus fisso e immunità azzera la risposta', () => {
    const req = request({ protection: { fire: true, fireValue: 8, fireResistance: 'resistant', confirmed: true } })
    const result = run([druid()], req)
    expect(result.note).toContain('11 danni magici'); expect(result.combat?.adversaries[0].hpMarked).toBe(2)
    expect(run([druid()], { ...req, protection: { ...req.protection, fireResistance: 'immune' } }).combat?.adversaries[0].hpMarked).toBe(0)
  })
  it('usa le Cicatrici del protettore che risponde, non del bersaglio originario', () => {
    const original = druid({ hpMarked: 4, scars: 5, hope: 1 })
    const protector = druid({ id: 'g', name: 'Protettore inventato', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery', multiclass: { classId: 'druid', subclass: 'Custode degli Elementi', spellcastTrait: 'knowledge' }, scars: 2 })
    const result = run([original, protector], request({ protection: { fire: true, fireValue: 4, redirectId: 'g', confirmed: true } }))
    expect(result.problem).toBeUndefined(); expect(result.pcs?.[0].hpMarked).toBe(4)
    expect(result.pcs?.[1]).toMatchObject({ hpMarked: 1, stressMarked: 1 })
    expect(result.note).toContain('Risposta di Fuoco: 6 danni magici')
    expect(result.note).toContain('+2 dalle Cicatrici incluso')
  })
  it('danno Grave e ultimo PF terminano l’elemento senza cancellare la risposta di questo colpo', () => {
    const result = run([druid({ hpMarked: 5 })], request({ amount: 100 }))
    expect(result.pcs?.[0]).toMatchObject({ hpMarked: 6, classState: { channel: null } })
    expect(result.combat?.adversaries[0].hpMarked).toBe(2)
  })
  it('altro modello, zero Cicatrici e chiamanti senza campagna conservano il d10 ordinario', () => {
    expect(run([druid()], request(), fight(), campaign('other')).combat?.adversaries[0].hpMarked).toBe(1)
    expect(run([druid({ scars: 0 })]).combat?.adversaries[0].hpMarked).toBe(1)
    expect(resolveIncomingDamage([druid()], fight(), request(), () => 'id').combat?.adversaries[0].hpMarked).toBe(1)
  })
  it('Cicatrici non valide bloccano anche i dadi conseguenti ai costi, prima di qualsiasi pubblicazione', () => {
    const rng = vi.fn(() => 0), req = request({ wolf: true })
    for (const scars of [-1, 1.5, 7, NaN]) {
      const pcs = [druid({ scars, stressMarked: 5, hf: { transformation: 'werewolf' } })], before = structuredClone(pcs)
      expect(run(pcs, req, fight(), campaign(), rng).problem).toContain('Cicatrici')
      expect(pcs).toEqual(before)
    }
    expect(rng).not.toHaveBeenCalled()
  })
  it('bonus non applicato senza risposta; il d10 resta un dado da 1 a 10', () => {
    const ordinary = run([druid({ scars: 7 })], request({ protection: {} }))
    expect(ordinary.pcs?.[0].hpMarked).toBe(1); expect(ordinary.combat?.adversaries[0].hpMarked).toBe(0)
    for (const fireValue of [0, 11, 1.5]) expect(run([druid()], request({ protection: { fire: true, fireValue, confirmed: true } })).pcs).toBeUndefined()
  })
})
