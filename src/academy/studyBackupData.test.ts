import { describe, expect, it } from 'vitest'
import { newStudy } from './learning.ts'
import { parseStudyBackup } from './studyBackupData.ts'

describe('Backup Academy', () => {
  const wrap = (study: unknown) => JSON.stringify({ format: 'daggerheart-academy-study', version: 1, study })
  it('conserva dati di studio validi e ignora campi estranei', () => {
    const study = { ...newStudy(), done: ['tiro-azione'], extra: { campaigns: ['privata'] } }
    expect(parseStudyBackup(wrap(study))).toEqual({ ...newStudy(), done: ['tiro-azione'] })
  })
  it('rifiuta schemi errati, chiavi riservate e risultati non validi', () => {
    expect(() => parseStudyBackup('{}')).toThrow()
    expect(() => parseStudyBackup(wrap({ ...newStudy(), bookmarks: ['constructor'] }))).toThrow()
    expect(() => parseStudyBackup(wrap({ ...newStudy(), attempts: { quiz: { passed: 'ok', count: -1 } } }))).toThrow()
  })
})
