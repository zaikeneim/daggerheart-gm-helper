import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { afterClassRoll, availableClassBenefits, classFlight, prepareClassBenefit, queuedClassDamage, queuedClassRoll } from './classBenefits.ts'
import { rollDuality } from './dice.ts'
import { applyPcEvent } from './effects.ts'
import { resolveIncomingDamage } from './incomingDamage.ts'

const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Inventato', classId: 'rogue', subclass: 'Ladro', subclassStage: 'mastery', hope: 4, ...patch })
const roll = () => rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 12, table: { hope: 5, fear: 7 } })
const prepare = (p: PC, kind: Parameters<typeof prepareClassBenefit>[1]) => prepareClassBenefit(p, kind, true, 'Corda inventata', '', null, 'inventato')
it('contatti condividono tre scelte alla Maestria, non tre contatori separati', () => {
  let p = pc()
  for (const k of ['contact-item', 'contact-gold', 'contact-damage'] as const) p = prepare(p, k).pc!
  expect(p.items.at(-1)?.name).toBe('Corda inventata'); expect(p.gold.handfuls).toBe(2)
  expect(prepare(p, 'contact-ward').problem).toContain('esauriti')
  expect(prepare(applyPcEvent(p, 'session'), 'contact-ward').pc).toBeDefined()
})
it('Specializzazione ha un solo uso e non può scegliere benefici della Maestria', () => {
  const p = pc({ subclassStage: 'specialization' })
  expect(availableClassBenefits(p)).not.toContain('contact-ward')
  expect(prepare(prepare(p, 'contact-gold').pc!, 'contact-item').pc).toBeUndefined()
})
it('Eloquente condivide davvero lo stesso uso di Aiuto e riposo', () => {
  const p = pc({ classId: 'bard', subclass: 'Oratore', resources: [{ id: 'core:eloquent', name: 'Inventato', source: 'Inventato', max: 1, current: 0, refresh: 'session' }] })
  expect(prepare(p, 'eloquent-item').pc).toBeUndefined()
})
it('i benefici in attesa non possono essere sovrascritti pagando di nuovo', () => {
  const p = prepare(pc(), 'contact-hope').pc!
  expect(prepare(p, 'contact-fear').pc).toBeUndefined()
  expect(p.resources![0].current).toBe(2)
})
it('il +3 del contatto si applica al risultato prima di risorse ed esito, una volta sola', () => {
  const p = prepare(pc(), 'contact-hope').pc!, input = roll(), next = queuedClassRoll(p, input, false, '', false, false)
  expect(next.roll).toMatchObject({ hope: 8, fear: 7, withHope: true, total: 15 })
  expect(queuedClassRoll(next.pc, input, false, '', false, false).roll.total).toBe(12)
  expect(queuedClassRoll(p, input, false, '', false, true).pc).toBe(p)
})
it('il +2d8 dei contatti entra nell’espressione una volta, non su un tiro fallito', () => {
  const p = prepare(pc(), 'contact-damage').pc!, next = queuedClassDamage(p, '2d6+4', '')
  expect(next.expr).toBe('2d6+4+2d8')
  expect(queuedClassDamage(next.pc, next.expr, '').expr).toBe(next.expr)
})
it('Rappresaglia è legata al bersaglio e non aggiunge Competenza permanente', () => {
  const p = pc({ effects: [{ id: 'core:benefit:reprisal:a', name: 'Inventato', source: 'Inventato', expires: 'manual', conditions: [] }] })
  expect(queuedClassDamage(p, '2d8+3', 'b').pc).toBe(p)
  const next = queuedClassDamage(p, '2d8+3', 'a')
  expect(next.expr).toBe('3d8+3'); expect(next.pc.proficiency).toBe(p.proficiency)
  expect(next.pc.effects).toEqual([])
})
it('Nemesi scambia i risultati soltanto per l’attacco scelto e termina al riposo', () => {
  const p = pc({ effects: [{ id: 'core:benefit:nemesis:a', name: 'Inventato', source: 'Inventato', expires: 'shortRest', conditions: [] }] })
  expect(queuedClassRoll(p, roll(), true, 'a', true, false).roll.withHope).toBe(true)
  expect(queuedClassRoll(p, roll(), true, 'b', true, false).roll.withHope).toBe(false)
  expect(queuedClassRoll(applyPcEvent(p, 'longRest'), roll(), true, 'a', true, false).roll.withHope).toBe(false)
})
it('Contatti Affidabili riduce un PF in arrivo e consuma il beneficio nell’unica transazione', () => {
  const p = prepare(pc(), 'contact-ward').pc!
  const r = resolveIncomingDamage([p], null, { id: 'd', pcId: p.id, amount: 99, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, attackHit: true }, () => 'x')
  expect(r.hp).toBe(2); expect(r.pcs![0].effects).toEqual([])
  expect(p.effects).toHaveLength(1)
})
it('Contatti Affidabili non si consuma per danni senza PF né sull’anteprima originale', () => {
  const p = prepare(pc(), 'contact-ward').pc!
  const r = resolveIncomingDamage([p], null, { id: 'd', pcId: p.id, amount: 0, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, attackHit: true }, () => 'x')
  expect(r.pcs![0].effects).toHaveLength(1)
})
it('Cuore di Poeta paga Speranza e rettifica il totale senza cambiare i Dualità', () => {
  const p = pc({ classId: 'bard', subclass: 'Oratore', hope: 1 }), r = afterClassRoll(p, { ...roll(), total: 10, success: false }, 'poet', true, false, 4)
  expect(r.pc?.hope).toBe(0); expect(r.roll).toMatchObject({ total: 14, success: true, hope: 5, fear: 7 })
  expect(afterClassRoll({ ...p, hope: 0 }, roll(), 'poet', true, false, 4).pc).toBeUndefined()
})
it('Manipolare non richiede successo e non paga Stress non disponibile', () => {
  const p = pc({ classId: 'sorcerer', subclass: 'Potere Primordiale' })
  expect(afterClassRoll(p, roll(), 'primal-result', true, true).roll?.total).toBe(14)
  expect(afterClassRoll({ ...p, stressMarked: p.stressMax }, roll(), 'primal-range', true, true).pc).toBeUndefined()
})
it('volo di Aria a Maestria deriva dall’elemento attivo, senza permanere dopo il riposo', () => {
  const p = pc({ classId: 'druid', subclass: 'Custode degli Elementi', classState: { channel: { element: 'air' } } })
  expect(classFlight(p)).toBe(true); expect(classFlight(applyPcEvent(p, 'shortRest'))).toBe(false)
})
