import { describe, expect, it } from 'vitest'
import type { RollRequest } from '../types.ts'
import { afterRoll, requestDetails, requestTitle } from './rollRequest.ts'
import { setAppLangForTests } from '../i18n/i18n.ts'

const req = (patch: Partial<RollRequest> = {}): RollRequest => ({
  id: 'r',
  pcId: null,
  pcName: null,
  trait: 'agility',
  reason: '',
  advantage: 'none',
  difficulty: 12,
  showDifficulty: true,
  reaction: false,
  rolled: [],
  ts: 0,
  ...patch,
})

describe('richiesta di tiro', () => {
  it('titolo e dettagli inglesi mantengono privata la Difficoltà', () => {
    setAppLangForTests('en')
    try {
      expect(requestTitle(req())).toBe('Agility Roll')
      expect(requestDetails(req({ advantage: 'advantage', showDifficulty: false }))).toEqual(['with advantage', 'Hidden Difficulty'])
    } finally { setAppLangForTests('it') }
  })
  it('titolo e dettagli per i giocatori', () => {
    expect(requestTitle(req())).toBe('Tiro di Agilità')
    expect(requestTitle(req({ trait: null }))).toBe('Tiro d’azione')
    expect(requestTitle(req({ reaction: true, trait: 'instinct' }))).toBe('Tiro di reazione di Istinto')
    expect(requestDetails(req({ advantage: 'advantage' }))).toEqual(['con vantaggio', 'Difficoltà 12'])
    expect(requestDetails(req({ showDifficulty: false }))).toEqual(['Difficoltà nascosta'])
    expect(requestDetails(req({ difficulty: null }))).toEqual([])
  })

  it('un PG: si chiude quando tira lui', () => {
    const one = req({ pcId: 'a', pcName: 'Aria' })
    expect(afterRoll(one, 'Bruno', ['Aria', 'Bruno'])).toBe(one)
    expect(afterRoll(one, 'Aria', ['Aria', 'Bruno'])).toBeNull()
  })

  it('il gruppo: segna chi ha tirato, si chiude quando hanno tirato tutti', () => {
    const group = req()
    const first = afterRoll(group, 'Aria', ['Aria', 'Bruno'])
    expect(first).toMatchObject({ rolled: ['Aria'] })
    expect(afterRoll(first, 'Aria', ['Aria', 'Bruno'])).toBe(first)
    expect(afterRoll(first, 'Bruno', ['Aria', 'Bruno'])).toBeNull()
    expect(afterRoll(null, 'Aria', ['Aria'])).toBeNull()
  })
})
