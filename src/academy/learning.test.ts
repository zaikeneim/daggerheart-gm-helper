import { describe, expect, it } from 'vitest'
import { parseRoute } from '../router.ts'
import { entries, officialSources, paths } from './daggerheart.ts'
import { exercises } from './exercises.ts'
import { adopted, advanceRevision, appendRevision, campaignRules, changedUnits, citationValid, complete, evaluate, flagOutdated, newAcademy, newStudy, progress, publishedEntries, searchEntries, setOptional, visit } from './learning.ts'
import type { Entry, SourceUnit } from './model.ts'
import { entryUrl } from './routes.ts'

const item = (id: string) => entries.find((entry) => entry.id === id)!

describe('Academy Daggerheart', () => {
  it('mantiene stabili rotta, prerequisiti, collegamenti e fonti', () => {
    expect(parseRoute(entryUrl('tiro-azione'))).toEqual({ view: 'academy', tab: 'voce~tiro-azione' })
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length)
    for (const entry of entries) {
      for (const id of [...(entry.related ?? []), ...(entry.prerequisites ?? [])]) expect(item(id)).toBeTruthy()
      for (const ref of entry.refs) expect(citationValid(ref, officialSources.find((source) => source.id === ref.source)!, [])).toBe(true)
    }
    for (const path of paths) for (const id of path.ids) expect(item(id)).toBeTruthy()
  })

  it('ricerca le forme originali, gestisce accenti e filtra per fonte, livello e ruolo', () => {
    expect(searchEntries(entries, 'reaction roll')[0].id).toBe('reazioni')
    expect(searchEntries(entries, 'Come si usa una esperienza?', { source: 'srd-2' }).some((entry) => entry.id === 'esperienze')).toBe(true)
    expect(searchEntries(entries, 'tiro', { level: 'base', source: 'quickstart' })).toEqual([])
    expect(searchEntries(entries, 'fate rolls', { audience: 'giocatori' })).toEqual([])
  })

  it('applica le opzioni solo nella campagna selezionata e mantiene idempotente il progresso', () => {
    const state = newAcademy()
    const a = state.campaigns.a = campaignRules(state, 'a')
    const fato = item('fato')
    expect(adopted(fato, a)).toBe(false)
    setOptional(a, fato, true)
    setOptional(a, fato, true)
    expect(a.optional).toEqual(['fato'])
    expect(adopted(fato, campaignRules(state, 'b'))).toBe(false)
    expect(() => setOptional(a, item('tiro-azione'), true)).toThrow()
    const study = newStudy()
    complete(study, 'conversazione', true)
    complete(study, 'conversazione', true)
    expect(progress(study, ['conversazione', 'tiro-azione'])).toBe(1)
    complete(study, 'conversazione', false)
    expect(study.started).toEqual(['conversazione'])
    visit(study, 'conversazione'); visit(study, 'fato'); visit(study, 'conversazione')
    expect(study.recent).toEqual(['conversazione', 'fato'])
  })

  it('impedisce una pubblicazione senza fonte e preserva la versione pubblicata durante una modifica', () => {
    const state = newAcademy()
    const model: Entry = { ...item('fato'), refs: [] }
    const first = appendRevision(state.contents, model, '2026-12-11')
    expect(() => advanceRevision(first, 'pubblicato', true)).toThrow()
    advanceRevision(first, 'in-revisione', false)
    expect(() => advanceRevision(first, 'validato', true)).toThrow()
    first.entry = { ...model, refs: item('fato').refs }
    advanceRevision(first, 'validato', true)
    advanceRevision(first, 'pubblicato', true)
    appendRevision(state.contents, { ...model, title: 'Revisione non verificata' }, '2026-12-12')
    expect(publishedEntries(state.contents)).toEqual([first])
    expect(state.contents[1].version).toBe(2)
  })

  it('identifica sezioni modificate e segnala le revisioni dipendenti', () => {
    const before: SourceUnit[] = [{ locator: '1', heading: 'Uno', text: 'Prima' }, { locator: '2', heading: 'Due', text: 'Stabile' }]
    const after = [{ ...before[0], text: 'Dopo' }, before[1], { locator: '3', heading: 'Tre', text: 'Nuovo' }]
    const source = { ...officialSources[0], id: 'importato', url: undefined }
    const a = { source: source.id, locator: '1', section: 'Uno', hash: source.hash }
    expect(citationValid(a, source, before)).toBe(true)
    expect(citationValid({ ...a, locator: '5' }, source, before)).toBe(false)
    const state = newAcademy()
    const row = appendRevision(state.contents, { ...item('fato'), refs: [a] }, '2026-12-11')
    row.status = 'pubblicato'
    const changed = changedUnits(before, after)
    expect(changed).toEqual(['1', '3'])
    flagOutdated(state.contents, source, changed)
    expect(row.status).toBe('obsoleto')
  })

  it('valuta risposte, ordine, alternative e feedback', () => {
    for (const exercise of exercises) {
      expect(item(exercise.lesson)).toBeTruthy()
      const correct = exercise.answer ?? [exercise.choices[0].id]
      const result = evaluate(exercise, correct)
      expect(result.passed).toBe(exercise.answer ? true : null)
      expect(result.feedback.every((text) => text.length > 10)).toBe(true)
      expect(() => evaluate(exercise, ['impossibile'])).toThrow()
    }
    const ordering = exercises.find((exercise) => exercise.mode === 'ordine')!
    expect(evaluate(ordering, [...ordering.answer!].reverse()).passed).toBe(false)
  })
})
