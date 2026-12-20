import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { heritageOf } from './heritage.ts'
import { pcToMarkdown } from './pcMarkdown.ts'
import { configureShapeshifter } from './shapeshifter.ts'

const hero = (): PC => {
  const pc = { ...newPc(), coreRules: 'manual' as const, ancestry: 'Origine inventata' }
  const h = heritageOf(pc)
  return { ...pc, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'custom', features: [{ name: 'Privilegio superiore inventato', text: 'Descrizione superiore originale.', source: '' }, { name: 'Privilegio inferiore inventato', text: 'Descrizione inferiore originale.', source: '' }] } } }
}
const options = { shareable: false, includeNotes: false }

it('Markdown mostra soltanto il privilegio attivo senza cancellare quello conservato nella scheda', () => {
  const pc = configureShapeshifter(hero(), 1).pc!
  const text = pcToMarkdown(pc, options)
  expect(text).toContain('Privilegio inferiore inventato')
  expect(text).not.toContain('Privilegio superiore inventato')
  expect(text).toContain('Solo una Maschera')
  expect(pc.heritage!.ancestry.features[0].name).toBe('Privilegio superiore inventato')
  expect(pcToMarkdown(pc, { ...options, shareable: true })).toContain('Privilegio inferiore inventato')
})

it('senza trasformazione il Markdown conserva entrambi i privilegi e ignora la Maschera inattiva', () => {
  const active = configureShapeshifter(hero(), 1).pc!
  const pc: PC = { ...active, hf: { ...active.hf, transformation: null } }
  const text = pcToMarkdown(pc, options)
  expect(text).toContain('Privilegio superiore inventato')
  expect(text).toContain('Privilegio inferiore inventato')
  expect(text).not.toContain('Solo una Maschera')
})

it('la scelta legacy mancante resta esplicita nel Markdown e non presenta entrambi i privilegi come attivi', () => {
  const pc: PC = { ...hero(), hf: { transformation: 'shapeshifter' } }
  const text = pcToMarkdown(pc, options)
  expect(text).toContain('Scelta iniziale da registrare')
  expect(text).not.toContain('Privilegio superiore inventato')
  expect(text).not.toContain('Privilegio inferiore inventato')
})
