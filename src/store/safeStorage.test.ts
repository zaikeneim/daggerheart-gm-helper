import { afterEach, describe, expect, it } from 'vitest'
import { guardedStorage, isQuotaError, useSaveStatus } from './safeStorage.ts'

function fakeStorage(fail: () => Error | null): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => {
      const error = fail()
      if (error) throw error
      data.set(k, v)
    },
  }
}

afterEach(() => useSaveStatus.setState({ failed: false }))

describe('salvataggio con lo spazio esaurito', () => {
  it('riconosce l’errore di quota dei vari browser', () => {
    expect(isQuotaError(new DOMException('pieno', 'QuotaExceededError'))).toBe(true)
    expect(isQuotaError(new DOMException('pieno', 'NS_ERROR_DOM_QUOTA_REACHED'))).toBe(true)
    expect(isQuotaError(new Error('altro'))).toBe(false)
  })

  it('segnala lo spazio esaurito senza lanciare e si riprende al salvataggio successivo', () => {
    let full = true
    const storage = guardedStorage(fakeStorage(() => (full ? new DOMException('pieno', 'QuotaExceededError') : null)))
    expect(() => storage.setItem('stato', '{}')).not.toThrow()
    expect(useSaveStatus.getState().failed).toBe(true)
    full = false
    storage.setItem('stato', '{"pcs":[]}')
    expect(useSaveStatus.getState().failed).toBe(false)
    expect(storage.getItem('stato')).toBe('{"pcs":[]}')
  })

  it('gli altri errori non vengono nascosti', () => {
    const storage = guardedStorage(fakeStorage(() => new TypeError('rotto')))
    expect(() => storage.setItem('stato', '{}')).toThrow('rotto')
    expect(useSaveStatus.getState().failed).toBe(false)
  })
})
