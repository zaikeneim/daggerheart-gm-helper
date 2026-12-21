import { beforeEach, describe, expect, it } from 'vitest'
import { createLayeredStorage, fieldKey, isPersistKey, metaKey, persistedLength, readPersistedFields, readPersistedRaw } from './layeredStorage.ts'
import { useSaveStatus } from './safeStorage.ts'

class MemoryStorage implements Storage {
  data = new Map<string, string>()
  writes: string[] = []
  full = false
  get length() {
    return this.data.size
  }
  clear() {
    this.data.clear()
  }
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
  setItem(key: string, value: string) {
    if (this.full) throw new DOMException('pieno', 'QuotaExceededError')
    this.writes.push(key)
    this.data.set(key, value)
  }
}

const NAME = 'app'
let mem: MemoryStorage
beforeEach(() => {
  mem = new MemoryStorage()
  useSaveStatus.setState({ failed: false })
})

describe('salvataggio a strati', () => {
  it('un campo per chiave, riscritto solo quando cambia', () => {
    const storage = createLayeredStorage<Record<string, unknown>>(() => mem)!
    const compendium = { adversaries: ['molti'] }
    storage.setItem(NAME, { state: { fear: 1, library: compendium }, version: 6 })
    expect(mem.writes.sort()).toEqual([fieldKey(NAME, 'fear'), fieldKey(NAME, 'library'), metaKey(NAME)].sort())
    mem.writes = []
    storage.setItem(NAME, { state: { fear: 2, library: compendium }, version: 6 })
    expect(mem.writes).toEqual([fieldKey(NAME, 'fear')])
    expect(storage.getItem(NAME)).toEqual({ state: { fear: 2, library: compendium }, version: 6 })
  })

  it('legge la vecchia chiave unica e la toglie alla prima scrittura', () => {
    mem.data.set(NAME, JSON.stringify({ state: { fear: 4, pcs: [] }, version: 5 }))
    const storage = createLayeredStorage<Record<string, unknown>>(() => mem)!
    const value = storage.getItem(NAME) as { state: Record<string, unknown>; version: number }
    expect(value).toEqual({ state: { fear: 4, pcs: [] }, version: 5 })
    storage.setItem(NAME, { state: value.state, version: 6 })
    expect(mem.getItem(NAME)).toBeNull()
    expect(JSON.parse(mem.getItem(metaKey(NAME))!)).toEqual({ version: 6, fields: ['fear', 'pcs'] })
    expect(readPersistedRaw(NAME, mem)).toBe(JSON.stringify({ state: { fear: 4, pcs: [] }, version: 6 }))
  })

  it('con lo spazio esaurito lo segnala e riprova il campo alla scrittura successiva', () => {
    const storage = createLayeredStorage<Record<string, unknown>>(() => mem)!
    mem.full = true
    storage.setItem(NAME, { state: { fear: 1 }, version: 6 })
    expect(useSaveStatus.getState().failed).toBe(true)
    mem.full = false
    storage.setItem(NAME, { state: { fear: 1 }, version: 6 })
    expect(mem.getItem(fieldKey(NAME, 'fear'))).toBe('1')
    expect(useSaveStatus.getState().failed).toBe(false)
  })

  it('misura, cancella e riconosce le proprie chiavi', () => {
    const storage = createLayeredStorage<Record<string, unknown>>(() => mem)!
    storage.setItem(NAME, { state: { notes: 'abc', gone: 1 }, version: 6 })
    storage.setItem(NAME, { state: { notes: 'abc' }, version: 6 })
    expect(mem.getItem(fieldKey(NAME, 'gone'))).toBeNull()
    expect(persistedLength(NAME, mem)).toBe('"abc"'.length + mem.getItem(metaKey(NAME))!.length)
    expect(isPersistKey(fieldKey(NAME, 'fear'), NAME)).toBe(true)
    expect(isPersistKey('altro', NAME)).toBe(false)
    storage.removeItem(NAME)
    expect(mem.length).toBe(0)
  })

  it('senza localStorage resta spento', () => {
    expect(
      createLayeredStorage(() => {
        throw new Error('nessuno')
      }),
    ).toBeUndefined()
  })

  it('legge solo i campi richiesti, senza toccare gli altri strati', () => {
    const storage = createLayeredStorage<Record<string, unknown>>(() => mem)!
    storage.setItem(NAME, { state: { fear: 2, pcs: [{ id: 'a' }], library: { enorme: true } }, version: 6 })
    mem.data.set(fieldKey(NAME, 'library'), '{illeggibile')
    expect(readPersistedFields(NAME, ['fear', 'pcs', 'combat'], mem)).toEqual({ fear: 2, pcs: [{ id: 'a' }] })
  })

  it('con la vecchia chiave unica ricade sulla lettura completa; senza salvataggio dà null', () => {
    expect(readPersistedFields(NAME, ['fear'], mem)).toBeNull()
    mem.data.set(NAME, JSON.stringify({ state: { fear: 4, pcs: [] }, version: 5 }))
    expect(readPersistedFields(NAME, ['fear'], mem)?.fear).toBe(4)
  })

  it('un campo richiesto ma illeggibile fa lanciare, così la guardia blocca il tiro', () => {
    const storage = createLayeredStorage<Record<string, unknown>>(() => mem)!
    storage.setItem(NAME, { state: { fear: 2 }, version: 6 })
    mem.data.set(fieldKey(NAME, 'fear'), '{rotto')
    expect(() => readPersistedFields(NAME, ['fear'], mem)).toThrow()
  })
})
