import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { pcStats } from './equipment.ts'
import { EYE_FOR_EYE, eyeForEyeUseProblem } from './eyeForEye.ts'
import { applyPcEvent } from './effects.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Juggernaut inventato', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'specialization', coreRules: 'manual', level: 5, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 1, hope: 4, armor: null, armorMarked: 0, resources: [], effects: [], hf: {}, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Nemico ${id}`, template: { ...blankAdversary(), hp: 6, stress: 6, major: 5, severe: 10 }, hpMarked: 1, stressMarked: 2, tokens: 3, acted: false, defeated: false, conditions: [], notes: '' })) })
const request = (pc = hero(), patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'hit', pcId: pc.id, amount: pcStats(pc).severe, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, enemyId: 'a', melee: true, attackHit: true, protection: { eyeForEye: true, confirmed: true }, ...patch })
const run = (pc = hero(), req = request(pc), combat: Combat | null = fight(), rng = vi.fn(() => 0.5)) => resolveIncomingDamage([pc], combat, req, () => 'id', rng)

describe('Occhio per Occhio nel danno guidato', () => {
  it('applica danno, costo, uso e risposta allo stesso avversario senza dadi o mutare gli ingressi', () => {
    const pc = hero(), combat = fight(), rng = vi.fn(() => 0.5), before = structuredClone([pc, combat])
    const out = run(pc, request(pc), combat, rng)
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 2, hope: 4, resources: [{ id: `hf:${EYE_FOR_EYE}`, current: 0, max: 1, refresh: 'rest' }] })
    expect(out.combat?.adversaries[0]).toEqual({ ...combat.adversaries[0], hpMarked: 4 })
    expect(out.combat?.adversaries[1]).toBe(combat.adversaries[1])
    expect(out.combat?.resolvedEventIds).toEqual(['incoming:hit'])
    expect([pc, combat]).toEqual(before); expect(rng).not.toHaveBeenCalled()
  })
  it('l’anteprima è pura, conserva le altre riserve e conta soltanto i PF rimasti dopo le riduzioni', () => {
    const pc = hero({ resources: [{ id: 'independent', name: 'Risorsa inventata', source: 'GM', current: 2, max: 3, refresh: 'manual' }] }), combat = fight()
    combat.adversaries[0].marks = [{ kind: 'chained' }]
    const before = structuredClone([pc, combat]), plan = planIncomingDamage([pc], combat, request(pc)).plan!
    expect(plan.hp).toBe(2); expect(plan.eyeForEye).toEqual({ enemyId: 'a', hp: 2 })
    expect(plan.target.resources?.find((r) => r.id === 'independent')).toEqual(pc.resources?.[0])
    expect([pc, combat]).toEqual(before)
  })
  it('l’ultimo PF restituisce un solo PF, non i tre indicati dalla gravità', () => {
    const pc = hero({ hpMarked: 5 }), out = run(pc)
    expect(out.pcs?.[0].hpMarked).toBe(6)
    expect(out.combat?.adversaries[0].hpMarked).toBe(2)
    expect(out.note).toContain('1 PF realmente persi')
  })
  it('non riusa l’evento o l’utilizzo per riposo e non modifica le altre creature', () => {
    const first = run(), pc = first.pcs![0]
    expect(run(pc, request(pc), first.combat!).problem).toMatch(/già/)
    expect(run(pc, request(pc, { id: 'second' }), first.combat!).problem).toMatch(/riposo/)
    const normal = run(pc, request(pc, { id: 'second', protection: {} }), first.combat!)
    expect(normal.problem).toBeUndefined()
    expect(normal.combat?.adversaries).toEqual(first.combat?.adversaries)
  })
  it('richiede lo stadio acquisito e la fonte effettiva in Mischia, anche per danni non da attacco', () => {
    for (const pc of [hero({ subclassStage: 'foundation', level: 10 }), hero({ classId: 'wizard', subclass: '', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } })]) expect(run(pc).pcs).toBeUndefined()
    for (const patch of [{ enemyId: undefined }, { enemyId: 'missing' }, { melee: false }, { protection: { eyeForEye: true, confirmed: false } }]) expect(run(hero(), request(hero(), patch)).pcs).toBeUndefined()
    expect(run(hero(), request(hero(), { attackHit: false, direct: true, damageType: 'mag' })).pcs).toBeDefined()
    expect(run(hero(), request(), null).pcs).toBeUndefined()
  })
  it('immunità, zero PF e un costo volontario non pagabile non applicano neppure il danno iniziale', () => {
    const rng = vi.fn(() => 0.5)
    for (const req of [request(hero(), { resistance: 'immune' }), request(hero(), { hpReduction: 3 }), request(hero(), { amount: 0 })]) expect(run(hero(), req, fight(), rng).pcs).toBeUndefined()
    expect(run(hero({ stressMarked: 6 }), request(), fight(), rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('il costo non alza retroattivamente le soglie di Carni Innaturali', () => {
    const pc = hero({ level: 8, stressMarked: 0, domainCards: [{ id: 'flesh', card: { id: 'flesh-card', name: 'Carni Innaturali', domain: 'Terrore', level: 8, type: 'Spell', recallCost: 2, source: 'import', text: 'Descrizione originale inventata.' }, inLoadout: true, exhausted: false, tokens: 0, mechanic: 'dread-unnatural-flesh' }] })
    const out = run(pc)
    expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 1 })
    expect(out.combat?.adversaries[0].hpMarked).toBe(4)
  })
  it('completare lo Stress termina Forma di Lupo con una sola Furia, mai nell’anteprima', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: true, favor: 3 } }), combat = fight(), before = structuredClone([pc, combat]), rng = vi.fn(() => 0.5)
    expect(planIncomingDamage([pc], combat, request(pc)).plan?.target.hf?.wolfForm).toBe(false)
    expect([pc, combat]).toEqual(before)
    const out = run(pc, request(pc), combat, rng)
    expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 6, hf: { wolfForm: false, favor: 3 } })
    expect(out.note).toContain('Furia Ululante'); expect(rng).toHaveBeenCalledTimes(3)
  })
  it('un vecchio flag Lupo di un’altra trasformazione non causa Furia o perdita di riserve', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'ghost', wolfForm: true, favor: 3 } }), rng = vi.fn(() => 0.5)
    const out = run(pc, request(pc, { damageType: 'mag' }), fight(), rng)
    expect(out.pcs?.[0].hf).toMatchObject(pc.hf!)
    expect(out.note).not.toContain('Furia Ululante'); expect(rng).not.toHaveBeenCalled()
  })
  it('la risposta impone PF senza soglie o resistenze dell’avversario e può sconfiggerlo', () => {
    const combat = fight(); combat.adversaries[0].hpMarked = 5; combat.adversaries[0].template.major = 100; combat.adversaries[0].template.severe = 200
    const out = run(hero(), request(), combat)
    expect(out.combat?.adversaries[0]).toMatchObject({ hpMarked: 6, defeated: true, stressMarked: 2, tokens: 3 })
  })
  it('Protettore Fedele non concede al Juggernaut originario la risposta per PF persi dal Guardiano', () => {
    const pc = hero({ hpMarked: 4 }), guardian = hero({ id: 'g', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery' })
    const req = request(pc, { protection: { eyeForEye: true, redirectId: 'g', confirmed: true } })
    expect(resolveIncomingDamage([pc, guardian], fight(), req, () => 'id').pcs).toBeUndefined()
  })
  it('contatori importati malformati falliscono prima di costi e RNG', () => {
    const spent = { id: `hf:${EYE_FOR_EYE}`, name: 'Occhio per Occhio', source: 'Hope & Fear', current: 0, max: 1, refresh: 'rest' as const }
    for (const resources of [[{ ...spent, current: 2 }], [{ ...spent, max: 2 }], [{ ...spent, refresh: 'longRest' as const }], [spent, spent]]) {
      const pc = hero({ resources }), rng = vi.fn(() => 0.5), before = structuredClone(pc)
      expect(run(pc, request(pc), fight(), rng).pcs).toBeUndefined()
      expect(pc).toEqual(before); expect(rng).not.toHaveBeenCalled()
    }
    for (const resources of [{}, [null]]) expect(eyeForEyeUseProblem(hero({ resources: resources as PC['resources'] }))).toMatch(/non valide/)
  })
  it('solo il riposo breve o lungo rinnova l’uso, senza cambiare le risorse manuali', () => {
    const spent = run(hero({ resources: [{ id: 'other', name: 'Altra riserva', source: 'GM', max: 3, current: 1, refresh: 'manual' }] })).pcs![0]
    for (const event of ['scene', 'session'] as const) expect(eyeForEyeUseProblem(applyPcEvent(spent, event))).toMatch(/riposo/)
    for (const event of ['shortRest', 'longRest'] as const) {
      const rested = applyPcEvent(spent, event)
      expect(eyeForEyeUseProblem(rested)).toBeUndefined()
      expect(rested.resources?.find((r) => r.id === 'other')?.current).toBe(1)
    }
  })
  it('ingresso in Lupo e Occhio per Occhio richiedono insieme due Stress liberi, prima di qualsiasi Furia', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: false } }), rng = vi.fn(() => 0.5), before = structuredClone(pc)
    expect(run(pc, request(pc, { wolf: true }), fight(), rng).pcs).toBeUndefined()
    expect(pc).toEqual(before); expect(rng).not.toHaveBeenCalled()
    const valid = hero({ stressMarked: 4, hf: { transformation: 'werewolf', wolfForm: false } })
    const out = run(valid, request(valid, { wolf: true }), fight(), rng)
    expect(out.pcs?.[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
    expect(rng).toHaveBeenCalledTimes(3)
  })
})
