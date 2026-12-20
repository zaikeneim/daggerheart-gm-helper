import { describe, expect, it } from 'vitest'
import type { PrintedCard } from '../import/printedCards.ts'
import { newPc } from '../store/core.ts'
import type { PC, PcAncestry } from '../types.ts'
import { coreIdentityPatch, coreTrackBonuses } from './coreBonuses.ts'
import { composeAncestry, currentAncestryKey, hasAncestryFeature, heritageOf, heritageWarnings } from './heritage.ts'
import { buildSheetFile, readSheetFile, sanitizePc } from './pcSheet.ts'
import { pcToMarkdown } from './pcMarkdown.ts'
import { changeShapeshifter, configureShapeshifter } from './shapeshifter.ts'

// Privilegi inventati; l'identità meccanica dipende da origine e indice nella carta.
const cards: PrintedCard[] = ['Gigante', 'Umano'].map((name, i) => ({ code: i + 1, kind: 'ancestry', name, title: name, description: '', text: '', page: 1, rect: { x: 0, y: 0, w: 1, h: 1 }, features: [{ name: `${name} superiore inventato`, text: `${name} testo superiore` }, { name: `${name} inferiore inventato`, text: `${name} testo inferiore` }] }))
const base = (): PC => ({ ...newPc(), ancestry: 'Elfo', coreRules: 'automatic', hpMax: 6, stressMax: 6 })
const mixed = (indices: [0 | 1, 0 | 1]): PcAncestry => composeAncestry(heritageOf(base()).ancestry, { mode: 'mixed', ancestries: ['Gigante', 'Umano'], firstFrom: 'Gigante', secondFrom: 'Umano', featureIndices: indices }, cards)
const hero = (indices: [0 | 1, 0 | 1]): PC => {
  const pc = base()
  return { ...pc, ancestry: 'Retaggio di prova', heritage: { ...heritageOf(pc), ancestry: mixed(indices) } }
}

describe('scelta libera dei privilegi di un retaggio misto', () => {
  it.each([[0, 0], [1, 1], [1, 0], [0, 1]] as const)('compone entrambi i privilegi con gli indici %s e %s', (first, second) => {
    const a = mixed([first, second])
    expect(a.features.map((f) => f.name)).toEqual([cards[0].features[first].name, cards[1].features[second].name])
    expect(heritageWarnings({ ...heritageOf(base()), ancestry: a }, 'Mista', 'Nomade')).toEqual([])
  })

  it('applica insieme i bonus superiori di Gigante e Umano, anche se il loro ordine cambia', () => {
    const pc = hero([0, 0])
    expect(coreTrackBonuses(pc)).toEqual({ hp: 1, stress: 1 })
    const a = pc.heritage!.ancestry
    const swapped = { ...pc, heritage: { ...pc.heritage!, ancestry: composeAncestry(a, { firstFrom: a.secondFrom, secondFrom: a.firstFrom, featureIndices: [0, 0] }, cards) } }
    expect(coreTrackBonuses(swapped)).toEqual({ hp: 1, stress: 1 })
    expect(coreIdentityPatch(base(), { heritage: pc.heritage })).toMatchObject({ hpMax: 7, stressMax: 7 })
    expect(coreTrackBonuses(hero([1, 1]))).toEqual({ hp: 0, stress: 0 })
  })

  it('il Mutaforma attiva solo il privilegio scelto, anche quando entrambi sono superiori', () => {
    const pc = { ...hero([0, 0]), hpMax: 7, stressMax: 7 }
    const configured = configureShapeshifter(pc, 1).pc!
    expect(configured).toMatchObject({ hpMax: 6, stressMax: 7 })
    expect(hasAncestryFeature(configured, 'Gigante', 0)).toBe(false)
    expect(hasAncestryFeature(configured, 'Umano', 0)).toBe(true)
    const changed = changeShapeshifter(configured, { ancestry: currentAncestryKey(configured), feature: 0 }, cards).pc!
    expect(changed).toMatchObject({ hpMax: 7, stressMax: 6 })
  })

  it('conserva le identità precedenti e distingue le nuove combinazioni senza cambiare le origini', () => {
    const legacy = hero([0, 1]), ancestry = { ...legacy.heritage!.ancestry }
    delete ancestry.featureIndices
    const old = { ...legacy, heritage: { ...legacy.heritage!, ancestry } }
    expect(currentAncestryKey(old)).toBe(currentAncestryKey(legacy))
    expect(currentAncestryKey(hero([0, 0]))).not.toBe(currentAncestryKey(old))
    expect(currentAncestryKey(hero([1, 1]))).not.toBe(currentAncestryKey(hero([0, 0])))
  })

  it('cambiare solo gli indici non aggira la Maschera già registrata', () => {
    const configured = configureShapeshifter({ ...hero([0, 0]), hpMax: 7, stressMax: 7 }, 1).pc!
    const heritage = { ...configured.heritage!, ancestry: { ...configured.heritage!.ancestry, featureIndices: [1, 1] as [1, 1] } }
    expect(coreIdentityPatch(configured, { heritage })).toEqual({})
  })

  it('sposta i testi scritti a mano insieme al privilegio, anche senza carte importate', () => {
    const a = mixed([0, 1])
    const swapped = composeAncestry(a, { firstFrom: 'Umano', secondFrom: 'Gigante', featureIndices: [1, 0] }, [])
    expect(swapped.features).toEqual([a.features[1], a.features[0]])
  })

  it.each(['complete', 'shareable'] as const)('gli indici viaggiano nel file %s e il Markdown usa i privilegi effettivi', (mode) => {
    const pc = hero([0, 0])
    const file = buildSheetFile([pc], { mode, clean: false, includeNotes: true })
    const read = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
    expect(read.heritage?.ancestry.featureIndices).toEqual([0, 0])
    expect(coreTrackBonuses(read)).toEqual({ hp: 1, stress: 1 })
    const markdown = pcToMarkdown(pc, { shareable: false, includeNotes: false })
    expect(markdown).toContain(cards[0].features[0].name)
    expect(markdown).toContain(cards[1].features[0].name)
    expect(markdown).not.toContain(cards[1].features[1].name)
  })

  it('gli indici importati non validi non alterano il significato dei vecchi dati', () => {
    const pc = hero([0, 1])
    const raw = { ...pc, heritage: { ...pc.heritage!, ancestry: { ...pc.heritage!.ancestry, featureIndices: [9, '0'] } } }
    const read = sanitizePc(raw) as PC
    expect(read.heritage?.ancestry.featureIndices).toBeUndefined()
    expect(coreTrackBonuses(read)).toEqual({ hp: 1, stress: 0 })
  })
})
