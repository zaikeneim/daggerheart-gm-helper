import { describe, expect, it } from 'vitest'
import { changeGmDesk, emptyGmDesk, referenceKey, validGmDesk, type GmPin } from './gmDesk.ts'
import { emptyCampaign } from './campaign.ts'
import { migrateState, STORE_VERSION } from '../store/useStore.ts'
const pin = (id: string): Extract<GmPin, { kind: 'reminder' }> => ({ id, kind: 'reminder', title: `Titolo ${id}`, text: `Testo originale ${id}` })
describe('pochi riferimenti privati per campagna', () => {
  it('aggiunta immutabile e limite di quattro, senza copie delle schede', () => {
    const base = emptyGmDesk(), first = changeGmDesk(base, { kind: 'add', pin: pin('a') }).desk!
    expect(base.pins).toEqual([]); expect(first.pins).toHaveLength(1)
    let d = first
    for (const id of ['b', 'c', 'd']) d = changeGmDesk(d, { kind: 'add', pin: pin(id) }).desk!
    expect(changeGmDesk(d, { kind: 'add', pin: pin('e') }).problem).toContain('quattro')
    expect(d.pins).toHaveLength(4)
  })
  it('blocca duplicati, ID vuoti e promemoria senza testo', () => {
    const d = { columns: 2 as const, pins: [pin('a')] }
    expect(changeGmDesk(d, { kind: 'add', pin: { ...pin('a'), id: 'b' } }).desk).toBeUndefined()
    expect(changeGmDesk(d, { kind: 'add', pin: { ...pin('c'), id: '' } }).desk).toBeUndefined()
    expect(changeGmDesk(d, { kind: 'add', pin: { ...pin('c'), text: ' ' } }).desk).toBeUndefined()
    expect(referenceKey({ kind: 'environment', environmentId: 'e', adventureId: 'a' })).toBe(referenceKey({ kind: 'environment', environmentId: 'e' }))
  })
  it('ordine da tastiera, rimozione del solo riferimento e colonne persistenti', () => {
    const d = { columns: 2 as const, pins: [pin('a'), pin('b')] }
    const moved = changeGmDesk(d, { kind: 'up', id: 'b' }).desk!
    expect(moved.pins.map((p) => p.id)).toEqual(['b', 'a']); expect(d.pins[0].id).toBe('a')
    expect(changeGmDesk(d, { kind: 'up', id: 'a' }).desk).toBeUndefined()
    const removed = changeGmDesk(moved, { kind: 'remove', id: 'a' }).desk!
    expect(removed.pins).toEqual([pin('b')])
    expect(changeGmDesk(removed, { kind: 'columns', columns: 3 }).desk?.columns).toBe(3)
  })
  it('salvataggio precedente resta valido, backup conserva i soli riferimenti', () => {
    const old = emptyCampaign(); expect(old.gmDesk).toBeUndefined()
    const gmDesk = { columns: 3 as const, pins: [{ kind: 'scene' as const, id: 'p', adventureId: 'a', sceneId: 's' }] }
    const result = migrateState(JSON.parse(JSON.stringify({ campaign: { ...old, gmDesk } })), STORE_VERSION)
    expect(result.campaign).toMatchObject({ gmDesk })
    expect(JSON.stringify(gmDesk)).not.toContain('gmText')
  })
  it('configurazione corrotta e riferimenti non validi non vengono sovrascritti', () => {
    expect(validGmDesk({ columns: 2, pins: [pin('a'), pin('a')] })).toBe(false)
    expect(changeGmDesk({ columns: 2, pins: [pin('a'), pin('a')] }, { kind: 'remove', id: 'a' }).desk).toBeUndefined()
    expect(changeGmDesk(undefined, { kind: 'add', pin: { id: 's', kind: 'scene', adventureId: '', sceneId: 's' } }).desk).toBeUndefined()
  })
})
