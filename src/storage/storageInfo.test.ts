import { afterEach, describe, expect, it, vi } from 'vitest'
import { categorize, findOrphans, requestPersist, requestPersistOnce } from './storageInfo.ts'

afterEach(() => vi.unstubAllGlobals())

describe('informazioni archivio', () => {
  it('classifica le chiavi e non propone mai l’indice del manuale', () => {
    expect(categorize('map:custom-a')).toBe('customMap')
    expect(categorize('map:frame')).toBe('bookMap')
    expect(categorize('handout:a')).toBe('handout')
    expect(categorize('transcript:a')).toBe('transcript')
    expect(categorize('adventure:a')).toBe('adventure')
    expect(findOrphans(['book:index', 'handout:a', 'map:custom-a'], new Set(['map:custom-a']))).toEqual(['handout:a'])
    // carte stampabili: contenuti del manuale, mai orfane
    expect(categorize('cards:index')).toBe('printedCards')
    expect(categorize('card:57')).toBe('printedCards')
    expect(findOrphans(['cards:index', 'card:57', 'handout:b'], new Set())).toEqual(['handout:b'])
  })
})

describe('richiesta facoltativa di persistenza', () => {
  it.each([true, false])('restituisce il consenso del browser: %s', async (approved) => {
    const persist = vi.fn().mockResolvedValue(approved)
    vi.stubGlobal('navigator', { storage: { persist } })
    await expect(requestPersist()).resolves.toBe(approved)
    expect(persist).toHaveBeenCalledTimes(1)
  })
  it('un rifiuto della Promise del browser restituisce false', async () => {
    vi.stubGlobal('navigator', { storage: { persist: vi.fn().mockRejectedValue(new Error('Permission denied')) } })
    await expect(requestPersist()).resolves.toBe(false)
  })
  it.each([{}, { storage: {} }])('senza API di persistenza restituisce false', async (browser) => {
    vi.stubGlobal('navigator', browser)
    await expect(requestPersist()).resolves.toBe(false)
  })
  it.each(['approved', 'denied', 'rejected'] as const)('la richiesta automatica %s non blocca e si effettua una volta', async (outcome) => {
    const persist = outcome === 'rejected' ? vi.fn().mockRejectedValue(new Error('Permission denied')) : vi.fn().mockResolvedValue(outcome === 'approved')
    const values = new Map<string, string>()
    vi.stubGlobal('navigator', { storage: { persist } })
    vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) })
    await expect(requestPersistOnce()).resolves.toBeUndefined()
    await expect(requestPersistOnce()).resolves.toBeUndefined()
    expect(persist).toHaveBeenCalledTimes(1)
    expect(values.get('daggerheart-gm-helper:persist-asked')).toBe('1')
  })
  it('la richiesta automatica non blocca se anche localStorage è negato', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persist } })
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('Storage denied') } })
    await expect(requestPersistOnce()).resolves.toBeUndefined()
    expect(persist).not.toHaveBeenCalled()
  })
})
