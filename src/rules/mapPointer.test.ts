import { beforeEach, describe, expect, it } from 'vitest'
import { defaultPlayerScreen, useStore } from '../store/useStore.ts'
import { canPointAtMap, makeMapPointer, visibleMapPointer } from './mapPointer.ts'

const screen = () => ({ ...defaultPlayerScreen(), image: 'map' as const })
describe('puntatore pubblico temporaneo', () => {
  beforeEach(() => useStore.getState().resetAll())
  it('crea solo coordinate, identità della mappa e scadenza di cinque secondi', () => {
    const p = makeMapPointer(screen(), 'map:originale', 25, 75, 'pointer', 1_000)
    expect(p).toEqual({ id: 'pointer', mapKey: 'map:originale', x: 25, y: 75, expiresAt: 6_000 })
    const s = { ...screen(), mapPointer: p }
    expect(visibleMapPointer(s, 'map:originale', 5_999)).toEqual(p)
    expect(visibleMapPointer(s, 'map:originale', 6_000)).toBeNull()
    expect(visibleMapPointer(s, 'map:altra', 1_000)).toBeNull()
  })
  it('non proietta mappe nascoste né compare davanti a schermo nero o overlay', () => {
    for (const s of [{ ...screen(), image: 'none' as const }, { ...screen(), image: 'portrait' as const }, { ...screen(), blackout: true }, { ...screen(), deathMove: { pcName: 'Nome inventato', stage: 'choosing' as const, ts: 0 } }]) {
      expect(canPointAtMap(s, 'm')).toBe(false)
      expect(makeMapPointer(s, 'm', 0, 100, 'p', 0)).toBeNull()
    }
    expect(canPointAtMap(screen(), null)).toBe(false)
  })
  it('rifiuta coordinate o dati ripristinati non validi e scadenze permanenti', () => {
    for (const [x, y] of [[NaN, 1], [Infinity, 1], [-1, 2], [1, 101]]) expect(makeMapPointer(screen(), 'm', x, y, 'p', 0)).toBeNull()
    const p = makeMapPointer(screen(), 'm', 0, 100, 'p', 1_000)!
    for (const patch of [{ expiresAt: Infinity }, { expiresAt: 6_001 }, { x: -1 }, { y: NaN }, { id: '' }]) expect(visibleMapPointer({ ...screen(), mapPointer: { ...p, ...patch } }, 'm', 1_000)).toBeNull()
    expect(visibleMapPointer({ ...screen(), mapPointer: p }, 'm', NaN)).toBeNull()
  })
  it('nascondere la mappa o aprire un overlay cancella il puntatore, senza farlo riapparire', () => {
    const s = useStore.getState(), p = makeMapPointer(screen(), 'm', 10, 20, 'p', 1_000)
    s.setPlayerScreen({ image: 'map', mapPointer: p }); s.setPlayerScreen({ blackout: true }); s.setPlayerScreen({ blackout: false })
    expect(useStore.getState().playerScreen.mapPointer).toBeNull()
    s.setPlayerScreen({ mapPointer: p }); s.setPlayerScreen({ image: 'portrait' }); s.setPlayerScreen({ image: 'map' })
    expect(useStore.getState().playerScreen.mapPointer).toBeNull()
    s.setPlayerScreen({ mapPointer: p }); s.setPlayerScreen({ deathMove: { pcName: 'Originale', stage: 'choosing', ts: 0 } })
    expect(useStore.getState().playerScreen.mapPointer).toBeNull()
    expect(useStore.getState().log).toEqual([])
  })
})
