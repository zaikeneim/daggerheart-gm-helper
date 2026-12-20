import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { categorize, findOrphans } from '../storage/storageInfo.ts'
import type { AdversaryTemplate } from '../types.ts'
import { findMapPages } from './book.ts'
import { bookOfId, CORE_BOOK, detectBookId, withBookIds } from './bookSource.ts'
import { blankEnvironment } from '../store/factories.ts'

const adv = (id: string, source: 'import' | 'custom' = 'import') => ({ id, name: id, source }) as unknown as AdversaryTemplate

describe('libro di provenienza', () => {
  it('manuale base o supplemento', () => {
    expect(detectBookId({ domainCards: Array(189) }, 'Daggerheart - Manuale Base 1.2.pdf')).toBe(CORE_BOOK)
    expect(detectBookId({ domainCards: Array(21) }, 'Daggerheart Hope Fear.pdf')).toBe('hope-fear')
    expect(detectBookId({ domainCards: Array(21) }, 'ITA_Daggerheart-Hope-and-Fear_DIGITALE_001.pdf')).toBe('hope-fear')
    expect(detectBookId({ domainCards: Array(21) }, 'Daggerheart-Hope-and-Fear-English-v2.pdf')).toBe('hope-fear')
    expect(detectBookId({ domainCards: [] }, 'Daggerheart-Homebrew-Kit-v1.0-July-31-2025.pdf')).toBe('homebrew-kit')
  })

  it('ID con prefisso per i supplementi, invariati per il manuale base', () => {
    expect(withBookIds([{ id: 'imp-adv-1-x' }], 'hope-fear')).toEqual([{ id: 'imp~hope-fear~adv-1-x' }])
    expect(withBookIds([{ id: 'imp-adv-1-x' }], CORE_BOOK)).toEqual([{ id: 'imp-adv-1-x' }])
    expect(bookOfId('imp~hope-fear~adv-1-x')).toBe('hope-fear')
    expect(bookOfId('imp-adv-1-x')).toBe(CORE_BOOK)
  })
})

describe('reimportare un libro non cancella gli altri', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('conserva il ritratto associato dal GM alla stessa identità; null esplicito lo rimuove', () => {
    const s = useStore.getState(), id = 'imp-adv-1-ritratto'
    s.upsertAdversary({ ...adv(id), portraitKey: 'portrait:gm' })
    s.replaceImported({ adversaries: [{ ...adv(id), name: 'Nome aggiornato' }] })
    expect(useStore.getState().adversaries[0]).toMatchObject({ name: 'Nome aggiornato', portraitKey: 'portrait:gm' })
    s.replaceImported({ adversaries: [{ ...adv(id), portraitKey: null }] })
    expect(useStore.getState().adversaries[0].portraitKey).toBeNull()
  })

  it('non cancella una variante locale con testo importato quando si reimporta un libro', () => {
    const s = useStore.getState(), local = { ...blankEnvironment(), id: 'env-variante-locale', source: 'import' as const }
    s.upsertEnvironment(local)
    s.replaceImported({ environments: [{ ...blankEnvironment(), id: 'imp-env-nuovo', source: 'import' }] })
    expect(useStore.getState().environments).toContainEqual(local)
    expect(useStore.getState().environments.map((e) => e.id)).toEqual(['env-variante-locale', 'imp-env-nuovo'])
  })

  it('supplemento e manuale base convivono', () => {
    const store = useStore.getState()
    store.replaceImported({ adversaries: [adv('imp-adv-1-core-a'), adv('imp-adv-1-core-b')] })
    store.upsertAdversary(adv('mio', 'custom'))
    store.replaceImported({ adversaries: withBookIds([adv('imp-adv-1-supp')], 'hope-fear') }, 'hope-fear')
    expect(useStore.getState().adversaries.map((a) => a.id).sort()).toEqual(['imp-adv-1-core-a', 'imp-adv-1-core-b', 'imp~hope-fear~adv-1-supp', 'mio'])
    // reimportare il manuale base sostituisce solo i suoi dati
    store.replaceImported({ adversaries: [adv('imp-adv-1-core-c')] })
    expect(useStore.getState().adversaries.map((a) => a.id).sort()).toEqual(['imp-adv-1-core-c', 'imp~hope-fear~adv-1-supp', 'mio'])
  })
})

describe('archivio e mappe dei supplementi', () => {
  it('il testo dei supplementi non è mai orfano', () => {
    expect(categorize('book:index:hope-fear')).toBe('bookIndex')
    expect(findOrphans(['book:index', 'book:index:hope-fear', 'handout:x'], new Set())).toEqual(['handout:x'])
  })

  it('segnalibri delle mappe con refusi o numerati', () => {
    const outline = [
      {
        title: 'Campaign Frame Maps',
        page: 188,
        children: [
          { title: 'Castle High', page: 188, children: [] },
          { title: 'Regin of the Weredragon', page: 189, children: [] },
          { title: 'Journey to Horizon 1', page: 191, children: [] },
          { title: 'Journey to Horizon 2', page: 192, children: [] },
        ],
      },
    ]
    expect(findMapPages(outline as never, ['Castle High', 'Reign of the Weredragon', 'Journey to Horizon'])).toEqual([
      { frameSlug: 'castle-high', page: 188 },
      { frameSlug: 'reign-of-the-weredragon', page: 189 },
      { frameSlug: 'journey-to-horizon', page: 191 },
    ])
  })
})
