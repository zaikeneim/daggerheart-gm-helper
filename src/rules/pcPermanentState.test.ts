import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { pcsInPlay } from './party.ts'
import { cursedActionProblem } from './pcAction.ts'
import { buildSheetFile, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'
import { migrateState } from '../store/migrations.ts'
import { emptyCampaign } from './campaign.ts'

it('il PG uscito resta archiviato ma non partecipa neppure alle azioni dirette fuori dal gruppo', () => {
  const pc = { ...newPc(), id: 'p', permanentDeparture: { pcId: 'p', kind: 'umbra' as const, permanent: true as const } }
  expect(pcsInPlay([pc], {})).toEqual([])
  expect(cursedActionProblem(pc)).toContain('definitivamente')
})

it('copie, export pulito e import conservano corpo perduto e uscita, ribindando i nuovi ID', () => {
  const pc = { ...newPc(), id: 'p', dead: true, permanentDeparture: { pcId: 'p', kind: 'umbra' as const, permanent: true as const }, witheringBody: { pcId: 'p', tokensAtDeath: 3, permanent: true as const } }
  for (const mode of ['complete', 'shareable'] as const) {
    const file = buildSheetFile([pc], { mode, clean: true, includeNotes: false })
    expect(file.pcs[0].dead).toBe(true)
    expect(file.pcs[0].permanentDeparture).toEqual(pc.permanentDeparture)
    expect(file.pcs[0].witheringBody).toEqual(pc.witheringBody)
    const read = readSheetFile(file)
    expect(read.pcs[0].permanentDeparture).toEqual(pc.permanentDeparture)
    const copy = withFreshIds(read.pcs[0])
    expect(copy.id).not.toBe(pc.id)
    expect(copy.permanentDeparture?.pcId).toBe(copy.id)
    expect(copy.witheringBody?.pcId).toBe(copy.id)
    expect(sanitizePc(copy)).not.toBeTypeOf('string')
  }
})

it('import rifiuta registrazioni permanenti incoerenti senza cancellarle silenziosamente', () => {
  const pc = { ...newPc(), id: 'p' }
  expect(sanitizePc({ ...pc, permanentDeparture: null })).toBeTypeOf('string')
  expect(sanitizePc({ ...pc, permanentDeparture: { pcId: 'other', kind: 'umbra', permanent: true } })).toBeTypeOf('string')
  expect(sanitizePc({ ...pc, witheringBody: { pcId: 'p', tokensAtDeath: 0, permanent: true } })).toBeTypeOf('string')
})

it('migra salvataggi v6 e backup precedenti senza riattivare PG già consumati dall’Umbra', () => {
  const campaign = { ...emptyCampaign(), frame: { id: 'the-age-of-umbra', name: 'Umbra inventata', source: 'custom' as const, tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] } }
  const retired = { ...newPc(), id: 'old', scars: 6, hope: 1 }
  const normal = { ...newPc(), id: 'active', hope: 0 }
  const old = { pcs: [retired, normal], campaign, fear: 4, notes: 'Note private conservate', session: 7 }
  const migrated = migrateState(old, 6)
  expect(migrated).toMatchObject({ notes: old.notes, fear: 4, session: 7, campaign })
  expect((migrated.pcs as typeof old.pcs)[0]).toMatchObject({ permanentDeparture: { pcId: 'old', kind: 'umbra', permanent: true }, dead: false, hope: 0 })
  expect((migrated.pcs as typeof old.pcs)[1]).toBe(normal)
  expect(retired).not.toHaveProperty('permanentDeparture')
  expect(migrateState(migrated, 7)).toBe(migrated)
  expect(pcsInPlay(migrated.pcs as typeof old.pcs, campaign).map((p) => p.id)).toEqual(['active'])
})

it('non inventa corpi perduti o uscite permanenti in campagne diverse durante la migrazione', () => {
  const pc = { ...newPc(), id: 'old', scars: 6, dead: true }
  const state = { pcs: [pc], campaign: emptyCampaign() }
  expect(migrateState(state, 6)).toBe(state)
  expect(pc).not.toHaveProperty('witheringBody')
})
