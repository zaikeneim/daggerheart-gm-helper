import { expect, it } from 'vitest'
import { blankAdversary } from '../store/factories.ts'
import { bookImportPreview, type BookCollections } from './bookPreview.ts'
const blank = (): BookCollections => ({ adversaries: [], environments: [], weapons: [], armors: [], domainCards: [], loot: [], campaignFrames: [], beastforms: [] })
it('confronta modificati, rimossi e nuovi senza cancellare personalizzati o supplementi', () => {
  const current = blank(), incoming = blank()
  current.adversaries = [{ ...blankAdversary(), id: 'imp-adv-a', name: 'Primo' }, { ...blankAdversary(), id: 'imp-adv-b', name: 'Rimosso', source: 'import' }, { ...blankAdversary(), id: 'custom-a', name: 'Personalizzato' }, { ...blankAdversary(), id: 'imp~altro~adv-a', name: 'Supplemento', source: 'import' }]
  current.adversaries[0].source = 'import'
  incoming.adversaries = [{ ...current.adversaries[0], difficulty: 99 }, { ...blankAdversary(), id: 'imp-adv-c', name: 'Nuovo', source: 'import' }]
  expect(bookImportPreview(incoming, current, 'core').counts[0]).toMatchObject({ added: 1, removed: 1, changed: 1, old: 2 })
  expect(current.adversaries).toHaveLength(4)
})
it('un contenuto invariato viene riconosciuto e i doppioni fra libri sono visibili', () => {
  const current = blank(), incoming = blank(), a = { ...blankAdversary(), id: 'imp-adv-a', name: 'Inventato', source: 'import' as const }
  current.adversaries = [a]; incoming.adversaries = [a]
  expect(bookImportPreview(incoming, current, 'core').counts[0].unchanged).toBe(1)
  expect(bookImportPreview(incoming, current, 'altro').counts[0].skipped).toBe(1)
})
it('la firma cambia quando il compendio cambia dopo il confronto', () => {
  const current = blank(), incoming = blank(), first = bookImportPreview(incoming, current, 'core')
  current.adversaries.push({ ...blankAdversary(), id: 'custom-new', name: 'Inventato' })
  expect(bookImportPreview(incoming, current, 'core').signature).not.toBe(first.signature)
})
it('ritratto locale e ordine delle proprietà non risultano modifiche al contenuto del libro', () => {
  const current = blank(), incoming = blank(), a = { ...blankAdversary(), id: 'imp-adv-a', name: 'Inventato', source: 'import' as const }
  current.adversaries = [{ ...a, portraitKey: 'portrait:local' }]
  incoming.adversaries = [Object.fromEntries(Object.entries(a).reverse()) as typeof a]
  expect(bookImportPreview(incoming, current, 'core').counts[0]).toMatchObject({ changed: 0, unchanged: 1 })
})
