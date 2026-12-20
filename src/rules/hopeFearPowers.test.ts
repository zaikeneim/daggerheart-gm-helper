import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { availableCorePowers, corePower } from './corePowers.ts'
import { applyPcEvent } from './effects.ts'
import { blankAdversary } from '../store/factories.ts'
import { heritageOf } from './heritage.ts'
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'a', name: 'Inventato', hope: 5, ...patch })
const run = (pcs: PC[], powerId: string, targets?: string[], value?: number) => corePower(pcs, pcs[0].id, { powerId, confirmed: true, targets, value })
it('Determinazione Letale paga tre Speranze e recupera due Stress, solo per la primaria', () => {
  const p = pc({ classId: 'assassin', stressMarked: 4 })
  expect(run([p], 'hf-assassin-hope').pcs?.[0]).toMatchObject({ hope: 2, stressMarked: 2 })
  expect(run([pc({ classId: 'wizard', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: 'agility' } })], 'hf-assassin-hope').pcs).toBeUndefined()
})
it('Pronto alla Lotta applica una fonte indipendente di Vulnerabile e paga solo al bersaglio valido', () => {
  const p = pc({ classId: 'brawler' }), t = blankAdversary()
  const combat = { id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [{ id: 'e', label: 'Inventato', template: t, hpMarked: 0, stressMarked: 0, conditions: ['vulnerable'] as PC['conditions'], defeated: false, acted: false, tokens: 0, notes: '' }] }
  const done = corePower([p], p.id, { powerId: 'hf-brawler-hope', confirmed: true, enemyId: 'e' }, Math.random, combat)
  expect(done.pcs?.[0].hope).toBe(2)
  expect(done.combat?.adversaries[0].effects?.[0].conditions).toEqual(['vulnerable'])
  expect(done.combat?.adversaries[0].conditions).toEqual(['vulnerable'])
})
it('Oltre il Limite cura un solo Stress, una Speranza e si ricarica al riposo, non per il livello', () => {
  const p = pc({ classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'mastery', stressMarked: 4, hope: 1 })
  const done = run([p], 'hf-beyond-limit').pcs![0]
  expect(done).toMatchObject({ hope: 2, stressMarked: 3 })
  expect(run([applyPcEvent(done, 'session')], 'hf-beyond-limit').pcs).toBeUndefined()
  expect(run([applyPcEvent(done, 'shortRest')], 'hf-beyond-limit').pcs).toBeDefined()
  expect(run([{ ...p, subclassStage: 'foundation' }], 'hf-beyond-limit').pcs).toBeUndefined()
})
it('Gnomo usa solo il secondo privilegio nel retaggio misto; Passo una volta per scena', () => {
  const p = pc({ ancestry: 'Gnomo' }), done = run([p], 'hf-gnome-step').pcs![0]
  expect(run([done], 'hf-gnome-step').pcs).toBeUndefined()
  expect(run([applyPcEvent(done, 'scene')], 'hf-gnome-step').pcs).toBeDefined()
  const mixed = { ...p, heritage: heritageOf(p) }
  mixed.heritage.ancestry = { ...mixed.heritage.ancestry, mode: 'mixed', ancestries: ['Gnomo', 'Umano'], firstFrom: 'Gnomo', secondFrom: 'Umano' }
  expect(availableCorePowers(mixed).some((p) => p.id === 'hf-gnome-step')).toBe(false)
})
it('origini personalizzate omonime non concedono privilegi ufficiali; volo e movimento hanno fonte', () => {
  const p = pc({ ancestry: 'Gnomo', community: 'Rustica' }), custom = { ...p, heritage: heritageOf(p) }
  custom.heritage.ancestry.mode = 'custom'; custom.heritage.community.mode = 'custom'
  expect(availableCorePowers(custom).some((p) => p.id.startsWith('hf-'))).toBe(false)
  expect(run([pc({ ancestry: 'Aetheris' })], 'hf-aether-wings').pcs?.[0].classState?.flying).toBe(true)
  expect(run([pc({ ancestry: 'Stirpe del Cielo' })], 'hf-sky-gust', ['a']).pcs?.[0].stressMarked).toBe(1)
})
it('Sorgente Vitale richiede Stress e recupera un solo PF; non ogni personaggio guarisce', () => {
  const p = pc({ ancestry: 'Stirpe della Marea' }), ally = pc({ id: 'b', hpMarked: 3 })
  const done = run([p, ally], 'hf-tide-heal', ['b']).pcs!
  expect(done[0].stressMarked).toBe(1); expect(done[1].hpMarked).toBe(2)
  expect(run(done, 'hf-tide-heal', ['b']).pcs).toBeUndefined()
  expect(run([{ ...p, stressMarked: p.stressMax }, ally], 'hf-tide-heal', ['b']).pcs).toBeUndefined()
})
it('Coesa trasferisce Speranza senza crearla, non a sé, non oltre il massimo e una volta per lungo', () => {
  const p = pc({ community: 'Rurale', hope: 4 }), ally = pc({ id: 'b', hope: 1 })
  const done = run([p, ally], 'hf-rustic-transfer', ['b'], 3).pcs!
  expect(done.map((p) => p.hope)).toEqual([1, 4])
  expect(run(done, 'hf-rustic-transfer', ['b'], 1).pcs).toBeUndefined()
  expect(run([applyPcEvent(done[0], 'shortRest'), ally], 'hf-rustic-transfer', ['b'], 1).pcs).toBeUndefined()
  expect(run([p, ally], 'hf-rustic-transfer', ['a'], 1).pcs).toBeUndefined()
  expect(run([p, { ...ally, hope: 6 }], 'hf-rustic-transfer', ['b'], 1).pcs).toBeUndefined()
})
