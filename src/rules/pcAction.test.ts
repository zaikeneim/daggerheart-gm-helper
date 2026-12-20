import { expect, it, vi } from 'vitest'
import type { CurseId, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { cursedActionProblem } from './pcAction.ts'
import { prepareCooperation, type CooperativeActor } from './cooperation.ts'
import { prepareClassBenefit } from './classBenefits.ts'
import { resolvePatronRecovery } from './patronRecovery.ts'
import { classAction } from './classActions.ts'
import { resolveHfQuick } from './hopeFearQuick.ts'
import { pcStats } from './equipment.ts'
import { resolveIncomingDamage } from './incomingDamage.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Inventato', coreRules: 'manual', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', level: 8, hope: 3, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, armor: null, effects: [], resources: [], hf: {}, ...patch })
const actor = (id: string): CooperativeActor => ({ id, trait: 'strength', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 3, fear: 2 } })

it('schede ordinarie conservano le azioni; una maledizione sconosciuta richiede correzione', () => {
  expect(cursedActionProblem(hero())).toBeNull()
  expect(cursedActionProblem(hero({ hf: { curse: null } }))).toBeNull()
  expect(cursedActionProblem(hero({ hf: { curse: 'invalid' as CurseId } }))).toContain('non valida')
})

it.each<CurseId>(['petrified', 'weredrake'])('%s: cooperazione rifiutata prima di dadi o spese, anche per l’aiutante', (curse) => {
  const pcs = [hero(), hero({ id: 'b' })], rng = vi.fn(() => 0)
  const request = { mode: 'help' as const, confirmed: true, difficulty: 10, actors: [actor('p'), actor('b')] }
  expect(prepareCooperation(pcs, request, rng).draft).toBeDefined()
  rng.mockClear()
  for (const id of ['p', 'b']) {
    const affected = pcs.map((p) => p.id === id ? { ...p, hf: { ...p.hf, curse } } : p), before = structuredClone(affected)
    expect(prepareCooperation(affected, request, rng).problem).toMatch(/Pietrificato|Dracoide/)
    expect(affected).toEqual(before)
  }
  expect(rng).not.toHaveBeenCalled()
})

it.each<CurseId>(['petrified', 'weredrake'])('%s: recupero volontario rifiutato, fine effetti e premi passivi ancora possibili', (curse) => {
  const warlock = hero({ classId: 'warlock', subclass: "Patto dell'Infinito", hpMarked: 2, hf: { favor: 2 } }), request = { favor: 1, confirmed: true, values: [4] }, rng = vi.fn(() => 0)
  expect(resolvePatronRecovery(warlock, request, rng).pc).toBeDefined()
  const affected = { ...warlock, hf: { ...warlock.hf, curse } }, before = structuredClone(affected)
  expect(resolvePatronRecovery(affected, request, rng).problem).toMatch(/Pietrificato|Dracoide/)
  expect(affected).toEqual(before); expect(rng).not.toHaveBeenCalled()
  const rogue = hero({ classId: 'rogue', hf: { curse }, classState: { cloaked: true } })
  expect(classAction([rogue], rogue.id, { kind: 'cloak', active: false }, () => 'id').pcs?.[0].classState?.cloaked).toBe(false)
  const martial = hero({ subclass: 'Artista Marziale', hf: { curse, stances: ['stable'], activeStance: 'stable' } })
  expect(resolveHfQuick(martial, { kind: 'stance', stance: null, confirmed: true }, rng).pc?.hf?.activeStance).toBeNull()
  const juggernaut = hero({ hf: { curse } }), incoming = { id: 'hit', pcId: juggernaut.id, amount: pcStats(juggernaut).severe, damageType: 'phy' as const, resistance: 'none' as const, useArmor: false, direct: false, protection: { notOverYet: 'hope' as const, confirmed: true } }
  const result = resolveIncomingDamage([juggernaut], null, incoming, () => 'id', rng)
  expect(result.pcs?.[0]).toMatchObject({ hpMarked: 4, hope: 4, hf: { curse } })
})

it.each<CurseId>(['petrified', 'weredrake'])('%s: vieta nuove capacità e protezioni attive senza bloccare il danno ordinario', (curse) => {
  const pc = hero({ hf: { curse } }), rng = vi.fn(() => 0)
  expect(prepareClassBenefit(pc, 'contact-item', true, 'Oggetto', '', null, 'id').problem).toMatch(/Pietrificato|Dracoide/)
  const witch = hero({ classId: 'witch', subclass: 'Strega Lunare', hf: { curse, lunarPhase: 1 } })
  const incoming = { id: 'hit', pcId: witch.id, amount: 100, damageType: 'phy' as const, resistance: 'none' as const, useArmor: false, direct: false }
  expect(resolveIncomingDamage([witch], null, { ...incoming, protection: { moonNew: true, confirmed: true } }, () => 'id', rng).problem).toMatch(/Pietrificato|Dracoide/)
  expect(resolveIncomingDamage([witch], null, incoming, () => 'id', rng).pcs?.[0].hpMarked).toBeGreaterThan(witch.hpMarked)
  expect(rng).not.toHaveBeenCalled()
})
