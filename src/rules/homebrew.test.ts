import { expect, it } from 'vitest'
import type { CustomClass, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyHomebrewPower, homebrewHints, homebrewPowers } from './homebrew.ts'
import { applyPcEvent } from './effects.ts'
import { sanitizeCustomClass } from './classes.ts'
import { shareableClass } from './pcSheet.ts'
const cls = (): CustomClass => ({ id: 'custom-inventata', name: 'Classe inventata', origin: 'Playtest', domains: ['Luci inventate', 'Sage'], evasion: 10, hp: 6, hopeFeature: { name: '', text: '' }, features: [], subclasses: [{ name: 'Via inventata', text: 'Vecchio testo inventato', spellcast: 'instinct', stages: { foundation: [{ name: 'Luce tenue', text: 'Effetto originale da risolvere al tavolo.', costs: { hope: 1, stress: 1 }, uses: 1, refresh: 'rest' }], specialization: [{ name: 'Luce piena', text: 'Altro effetto originale.', costs: { armor: 1 } }], mastery: [{ name: 'Luce futura', text: 'Testo riservato inventato', uses: 2, refresh: 'session' }] } }], notes: 'Note originali inventate' })
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'custom-inventata', subclass: 'Via inventata', hope: 3, ...patch })
it('stadi separati: soltanto quelli acquisiti sono utilizzabili', () => {
  const c = cls(), p = pc(), powers = homebrewPowers(p, [c])
  expect(powers.map((p) => p.active)).toEqual([true, false, false])
  expect(applyHomebrewPower(p, [c], powers[2].id, true).pc).toBeUndefined()
  expect(homebrewPowers(pc({ subclassStage: 'mastery' }), [c]).every((p) => p.active)).toBe(true)
})
it('multiclasse concede solo lo stadio base della seconda sottoclasse', () => {
  const powers = homebrewPowers(pc({ classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'mastery', multiclass: { classId: 'custom-inventata', subclass: 'Via inventata', spellcastTrait: 'instinct' } }), [cls()])
  expect(powers.map((p) => p.active)).toEqual([true, false, false])
})
it('costi e utilizzo si pagano insieme; ricarica al riposo e non a nuova sessione', () => {
  const c = cls(), p = pc(), id = homebrewPowers(p, [c])[0].id, next = applyHomebrewPower(p, [c], id, true).pc!
  expect(next).toMatchObject({ hope: 2, stressMarked: 1 }); expect(next.resources![0].current).toBe(0)
  expect(applyHomebrewPower(next, [c], id, true).pc).toBeUndefined()
  expect(applyHomebrewPower(applyPcEvent(next, 'session'), [c], id, true).pc).toBeUndefined()
  expect(applyHomebrewPower(applyPcEvent(next, 'shortRest'), [c], id, true).pc).toBeDefined()
  expect(p.resources).toBeUndefined(); expect(p.hope).toBe(3)
})
it('un costo non pagabile o una conferma mancante non crea neppure un contatore', () => {
  const c = cls(), p = pc(), id = homebrewPowers(p, [c])[0].id
  expect(applyHomebrewPower({ ...p, stressMarked: p.stressMax }, [c], id, true).pc).toBeUndefined()
  expect(applyHomebrewPower(p, [c], id, false).pc).toBeUndefined()
  expect(p.resources).toBeUndefined()
})
it('i contatori mantengono gli utilizzi spesi quando cambia il massimo configurato', () => {
  const c = cls(), p = pc(), id = homebrewPowers(p, [c])[0].id, first = applyHomebrewPower(p, [c], id, true).pc!
  c.subclasses[0].stages!.foundation![0].uses = 2
  const next = applyHomebrewPower(first, [c], id, true).pc!
  expect(next.resources![0]).toMatchObject({ max: 2, current: 0 })
})
it('metadati strutturati sopravvivono alla lettura delle classi, il testo precedente resta', () => {
  const original = cls(); original.subclasses[0].stages!.foundation![0].id = 'feature-stabile'
  const c = sanitizeCustomClass(original)!
  expect(c.subclasses[0].text).toBe('Vecchio testo inventato')
  expect(c.subclasses[0].stages!.foundation![0]).toMatchObject({ id: 'feature-stabile', costs: { hope: 1, stress: 1 }, uses: 1, refresh: 'rest' })
})
it('condivisibile non perde costi e frequenze ma esclude anche i nuovi testi degli stadi', () => {
  const shared = shareableClass(cls())
  expect(JSON.stringify(shared)).not.toContain('Testo riservato inventato')
  expect(shared.subclasses[0].stages!.foundation![0]).toMatchObject({ name: 'Luce tenue', text: '', uses: 1 })
})
it('avvisi non bloccanti distinguono progressione mancante da certificazione di bilanciamento', () => {
  const hints = homebrewHints([cls()], [{ id: 'custom-domain-luci', name: 'Luci inventate', description: '' }], [])
  expect(hints).toHaveLength(1); expect(hints[0]).toContain('livelli 1, 2, 3')
})
it('ultimo Stress del Lupo termina la forma senza modificare i valori base', () => {
  const c = cls(), p = pc({ stressMarked: 2, stressMax: 3, hf: { transformation: 'werewolf', wolfForm: true } }), id = homebrewPowers(p, [c])[0].id
  const next = applyHomebrewPower(p, [c], id, true, () => 0)
  expect(next.pc!.hf?.wolfForm).toBe(false); expect(next.pc!.hpMarked).toBe(0); expect(next.note).toContain('Furia Ululante')
})
it('un identificativo stabile conserva gli usi quando il creatore riordina i privilegi', () => {
  const c = cls(), list = c.subclasses[0].stages!.foundation!
  Object.assign(list[0], { id: 'stabile-inventato' })
  list.push({ name: 'Secondo originale', text: 'Descrizione inventata', uses: 1, refresh: 'rest' })
  const p = pc(), id = homebrewPowers(p, [c]).find((x) => x.feature.name === 'Luce tenue')!.id
  const spent = applyHomebrewPower(p, [c], id, true).pc!
  list.reverse()
  expect(homebrewPowers(spent, [c]).find((x) => x.feature.name === 'Luce tenue')!.id).toBe(id)
  expect(applyHomebrewPower(spent, [c], id, true).pc).toBeUndefined()
})
