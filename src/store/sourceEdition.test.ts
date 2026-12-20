// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { useStore } from './useStore.ts'
it('un backup precedente senza metadati non eredita una falsa edizione dal browser', () => {
  const s = useStore.getState(); s.resetAll()
  useStore.setState({ sourceEditions: { core: { bookId: 'core', fileName: 'Inventato EN.pdf', lang: 'en', edition: '2', publicationDate: '', importedAt: 1, kind: 'book' } } })
  const old = { ...s.exportBackup(), sourceEditions: undefined }
  s.importBackup(old)
  expect(useStore.getState().sourceEditions).toEqual({})
})
