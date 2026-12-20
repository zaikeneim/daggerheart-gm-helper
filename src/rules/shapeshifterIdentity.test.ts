import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { coreIdentityPatch } from './coreBonuses.ts'
import { composeAncestry, currentAncestryKey, heritageOf, shapeshifterMask } from './heritage.ts'
import { configureShapeshifter } from './shapeshifter.ts'

function activeMixed(): PC {
  const base: PC = { ...newPc(), classId: 'wizard', subclass: 'Scuola della Conoscenza', coreRules: 'automatic', ancestry: 'Retaggio inventato', hpMax: 7, stressMax: 5, hpMarked: 2, stressMarked: 2 }
  const h = heritageOf(base)
  const pc: PC = { ...base, heritage: { ...h, ancestry: { ...h.ancestry, mode: 'mixed', ancestries: ['Gigante', 'Aetheris'], firstFrom: 'Gigante', secondFrom: 'Aetheris', features: [{ name: 'Primo inventato', text: 'Testo originale.', source: '' }, { name: 'Secondo inventato', text: 'Altro testo originale.', source: '' }] } } }
  return configureShapeshifter(pc, 0).pc!
}

it('rileggere le fonti delle carte non invalida una Maschera mista né blocca la comunità', () => {
  const pc = activeMixed(), h = pc.heritage!
  const heritage = { ...h, ancestry: composeAncestry(h.ancestry, {}, []) }
  expect(heritage.ancestry.features.map((f) => f.source)).toEqual(['Gigante', 'Aetheris'])
  const next: PC = { ...pc, community: 'Nomade', heritage }
  expect(currentAncestryKey(next)).toBe(currentAncestryKey(pc))
  expect(shapeshifterMask(next)?.feature).toBe(0)
  expect(coreIdentityPatch(pc, { community: next.community, heritage })).toMatchObject({ community: 'Nomade', hpMax: pc.hpMax, stressMax: pc.stressMax })
})

it('il nome narrativo di un retaggio misto non cambia i due privilegi scelti né i massimi', () => {
  const pc = activeMixed(), next: PC = { ...pc, ancestry: 'Altro nome del retaggio' }
  expect(shapeshifterMask(next)).not.toBeNull()
  expect(coreIdentityPatch(pc, { ancestry: next.ancestry })).toMatchObject({ ancestry: next.ancestry, hpMax: pc.hpMax, stressMax: pc.stressMax })
  expect(pc.ancestry).toBe('Retaggio inventato')
})
