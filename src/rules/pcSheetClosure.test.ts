import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { buildSheetFile, cleanTableState, readSheetFile, sanitizePc, withFreshIds } from './pcSheet.ts'

const hero = () => ({ ...newPc(), id: 'p', name: 'Viandante inventato', reanimatedLoadoutMax: 2,
  shadowCloud: { rollId: 'cast', active: true, combatId: 'GM_PRIVATE_COMBAT', blockedEnemyIds: ['GM_PRIVATE_ENEMY'] },
})

describe('copie: capacità permanente e visuali temporanee', () => {
  it('conserva capacità e ricevuta nel roundtrip completo e nelle copie con identità nuove', () => {
    const pc = hero(), file = buildSheetFile([pc], { mode: 'complete', clean: false, includeNotes: true })
    const read = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
    expect(read).toEqual(pc)
    const copy = withFreshIds(read)
    expect(copy.id).not.toBe(pc.id)
    expect(copy.reanimatedLoadoutMax).toBe(2)
    expect(copy.shadowCloud).toEqual(pc.shadowCloud)
  })

  it.each(['complete', 'shareable'] as const)('ripulisce riferimenti privati nei file %s senza note', (mode) => {
    const pc = hero(), file = buildSheetFile([pc], { mode, clean: false, includeNotes: false })
    expect(JSON.stringify(file)).not.toContain('GM_PRIVATE')
    expect(file.pcs[0].reanimatedLoadoutMax).toBe(2)
    expect(file.pcs[0].shadowCloud).toMatchObject({ rollId: 'cast', combatId: null, blockedEnemyIds: [] })
    expect(pc.shadowCloud.blockedEnemyIds).toEqual(['GM_PRIVATE_ENEMY'])
    expect(readSheetFile(JSON.parse(JSON.stringify(file))).pcs).toHaveLength(1)
  })

  it('ripulisce i riferimenti anche nella scheda condivisibile con note incluse', () => {
    const file = buildSheetFile([hero()], { mode: 'shareable', clean: false, includeNotes: true })
    expect(JSON.stringify(file)).not.toContain('GM_PRIVATE')
  })

  it('la pulizia termina la nube ma non ripristina la capacità ridotta né cancella la ricevuta', () => {
    const pc = hero(), clean = cleanTableState(pc)
    expect(clean.reanimatedLoadoutMax).toBe(2)
    expect(clean.shadowCloud).toEqual({ rollId: 'cast', active: false, combatId: null, blockedEnemyIds: [] })
    expect(pc.shadowCloud.active).toBe(true)
  })

  it.each([0, 6, 1.5, null, '2'])('rifiuta una capacità importata non valida: %s', (value) => {
    expect(sanitizePc({ ...hero(), reanimatedLoadoutMax: value })).toEqual(expect.any(String))
  })

  it('rifiuta la dotazione importata che supera la capacità anziché spostare carte in silenzio', () => {
    const owned = (id: string) => ({ id, inLoadout: true, exhausted: false, tokens: 0,
      card: { id: `card-${id}`, name: id, domain: 'Blade', level: 1, type: 'Ability', recallCost: 0, text: '', source: 'custom' },
    })
    expect(sanitizePc({ ...hero(), domainCards: ['a', 'b', 'c'].map(owned) })).toEqual(expect.stringContaining('capacità'))
  })

  it.each([null, {}, { rollId: 'cast', active: true, combatId: null, blockedEnemyIds: ['enemy'] },
    { rollId: 'cast', active: true, combatId: 'combat', blockedEnemyIds: ['enemy', 'enemy'] },
  ])('rifiuta una ricevuta nube malformata: %j', (shadowCloud) => {
    expect(sanitizePc({ ...hero(), shadowCloud })).toEqual(expect.any(String))
  })
})
