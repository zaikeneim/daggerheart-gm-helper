import { expect, it, vi } from 'vitest'
import type { PC, Combat } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'
import { resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { pcStats } from './equipment.ts'
import { rollD20 } from './dice.ts'
import { applyPcEvent } from './effects.ts'
import { spendHfCosts } from './hopeFearCosts.ts'
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Inventato', coreRules: 'manual', hope: 3, armor: { id: 'arm', name: 'Inventata', source: 'custom', tier: 1, baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, ...patch })
const req = (protection: IncomingDamageRequest['protection'], amount = 10): IncomingDamageRequest => ({ id: 'hit', pcId: 'p', amount, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, protection: { ...protection, confirmed: true } })
const run = (p: PC, request: IncomingDamageRequest) => resolveIncomingDamage([p], null, request, () => 'id')
it('Luna Nuova annulla solo Minore; fase e costo prima di ogni mutazione', () => {
  const p = pc({ classId: 'witch', subclass: 'Strega Lunare', subclassStage: 'mastery', hf: { lunarPhase: 1 } })
  expect(run(p, req({ moonNew: true }, 1)).pcs?.[0]).toMatchObject({ hope: 2, hpMarked: 0 })
  expect(run(p, req({ moonNew: true }, 20)).pcs).toBeUndefined()
  expect(run({ ...p, hf: { lunarPhase: 4 } }, req({ moonNew: true }, 1)).pcs).toBeUndefined()
  expect(run({ ...p, hope: 0 }, req({ moonNew: true }, 1)).pcs).toBeUndefined()
})
it('Infinito dimezza prima delle soglie, arrotonda per eccesso e ricarica solo al riposo', () => {
  const p = pc({ classId: 'warlock', subclass: "Patto dell'Infinito", subclassStage: 'specialization', hf: { favor: 2 } }), r = req({ infinite: 'half' }, 17)
  const done = run(p, r)
  expect(done.pcs?.[0]).toMatchObject({ hpMarked: 2, hf: { favor: 1 } })
  expect(run(done.pcs![0], r).pcs).toBeUndefined()
  expect(run(applyPcEvent(done.pcs![0], 'session'), r).pcs).toBeUndefined()
  expect(run(applyPcEvent(done.pcs![0], 'shortRest'), r).pcs).toBeDefined()
  expect(planIncomingDamage([p], null, r).plan?.pcs[0].hf?.favor).toBe(1)
  expect(p.hf?.favor).toBe(2)
})
it('Infinito Maestria impedisce i PF ma non cancella il danno Grave né ricarica al breve', () => {
  const p = pc({ classId: 'warlock', subclass: "Patto dell'Infinito", subclassStage: 'mastery', hf: { favor: 2, mantle: true } }), r = req({ infinite: 'ignore' }, 20)
  const done = run(p, r)
  expect(done.pcs?.[0]).toMatchObject({ hpMarked: 0, hf: { favor: 1, mantle: false } })
  expect(run(applyPcEvent(done.pcs![0], 'shortRest'), r).pcs).toBeUndefined()
  expect(run(applyPcEvent(done.pcs![0], 'longRest'), r).pcs).toBeDefined()
  expect(run({ ...p, subclassStage: 'foundation' }, r).pcs).toBeUndefined()
  expect(run({ ...p, classId: 'wizard', multiclass: { classId: 'warlock', subclass: "Patto dell'Infinito", spellcastTrait: 'presence' } }, r).pcs).toBeUndefined()
})
it('Ali Celestiali sostituisce la prima Armatura una volta per scena senza consumare caselle', () => {
  const p = pc({ ancestry: 'Aetheris', armorMarked: 3, classState: { flying: true } }), r = { ...req({ hfArmor: 'aether' }, 7), useArmor: true }
  const done = run(p, r)
  expect(done.pcs?.[0]).toMatchObject({ hope: 2, hpMarked: 1, armorMarked: 3 })
  expect(run(done.pcs![0], r).pcs).toBeUndefined()
  expect(run(applyPcEvent(done.pcs![0], 'scene'), r).pcs).toBeDefined()
  expect(run({ ...p, classState: { flying: false } }, r).pcs).toBeUndefined()
})
it('posa Stabile paga Focus, non Armatura: costo insufficiente non segna PF', () => {
  const p = pc({ classId: 'brawler', subclass: 'Artista Marziale', level: 5, hf: { stances: ['stable'], activeStance: 'stable', focus: 1 } }), r = { ...req({ hfArmor: 'focus' }, 20), useArmor: true }
  expect(run(p, r).pcs?.[0]).toMatchObject({ armorMarked: 0, hpMarked: 2, hf: { focus: 0 } })
  expect(run({ ...p, hf: { ...p.hf, focus: 0 } }, r).pcs).toBeUndefined()
})
it('costi Focus/Favore insieme al costo ordinario: nessuna spesa parziale o attivazione da incosciente', () => {
  const p = pc({ hope: 0, hf: { favor: 3, focus: 2 } })
  expect(spendHfCosts(p, { hope: 1, favor: 1, focus: 1 }, 3).pc).toBeUndefined()
  expect(spendHfCosts(p, { favor: -1 }, 3).pc).toBeUndefined()
  expect(p.hf).toMatchObject({ favor: 3, focus: 2 })
  const moon = pc({ classId: 'witch', subclass: 'Strega Lunare', subclassStage: 'mastery', hf: { lunarPhase: 1 }, unconscious: true })
  expect(run(moon, req({ moonNew: true }, 1)).pcs).toBeUndefined()
})
it('Guardia Alta e Vigilante modificano solo l’Evasione di questo attacco, costo e critico corretti', () => {
  const p = pc({ classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'specialization', level: 5, hf: { focus: 1, stances: ['vigilant'], activeStance: 'vigilant' } })
  const enemy = { id: 'e', label: 'Inventato', template: blankAdversary(), hpMarked: 0, stressMarked: 0, defeated: false, acted: false, tokens: 0, conditions: [], notes: '' }
  const c: Combat = { id: 'c', name: 'Inventato', environment: null, startedAt: 0, adversaries: [enemy] }
  const ctx: AttackDefenseContext = { id: 'att', combatId: 'c', enemyId: 'e', roll: { ...rollD20({ modifier: 0, advantage: 0 }, () => 0.5), total: 12, crit: false }, targets: [{ id: 'p', name: 'Inventato', evasion: pcStats(p).evasion, hit: true }], damageInst: enemy, damageExpr: 'd6', advantage: 0, attackSides: 20, meleeTargets: ['p'], appliedIds: [] }
  const guard = resolveAttackDefense([p], c, ctx, { kind: 'martial-guard', ownerId: 'p', confirmed: true })
  expect(guard.pcs?.[0].hf?.focus).toBe(0)
  expect(guard.context?.targets[0].evasion).toBe(pcStats(p).evasion + 3)
  const rng = vi.fn(), vigilant = resolveAttackDefense([p], c, { ...ctx, roll: { ...ctx.roll, crit: true } }, { kind: 'vigilant', ownerId: 'p', confirmed: true, value: 6 }, rng)
  expect(vigilant.pcs?.[0].stressMarked).toBe(1)
  expect(vigilant.context?.targets[0]).toMatchObject({ evasion: pcStats(p).evasion + 6, hit: true })
  expect(rng).not.toHaveBeenCalled()
  expect(resolveAttackDefense([p], c, ctx, { kind: 'vigilant', ownerId: 'p', confirmed: true, value: 7 }, rng).pcs).toBeUndefined()
})
