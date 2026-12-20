import { useEffect, useState } from 'react'
import type { BookIndex } from '../import/book.ts'
import { loadBookIndex } from './bookIndex.ts'

/** Testo dei manuali importati; undefined mentre carica, null se non c'è. Si aggiorna dopo un nuovo import. */
export function useBookIndex(): BookIndex | null | undefined {
  const [index, setIndex] = useState<BookIndex | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    const load = () => void loadBookIndex().then((i) => alive && setIndex(i))
    load()
    window.addEventListener('book-index-changed', load)
    return () => {
      alive = false
      window.removeEventListener('book-index-changed', load)
    }
  }, [])
  return index
}
