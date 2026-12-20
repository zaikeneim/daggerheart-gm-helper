import { useState } from 'react'

export type CatalogLayout = 'grid' | 'list'

const preferences = {
  cards: { key: 'cuore-della-tavola:carte-vista', initial: 'grid' },
  equipment: { key: 'cuore-della-tavola:equipaggiamento-vista', initial: 'list' },
} as const

export function useCatalogLayout(collection: keyof typeof preferences) {
  const { key, initial } = preferences[collection]
  const [layout, setLayout] = useState<CatalogLayout>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved === 'grid' || saved === 'list' ? saved : initial
    } catch { return initial }
  })

  function chooseLayout(next: CatalogLayout) {
    setLayout(next)
    try { localStorage.setItem(key, next) } catch { /* valido per questa visita */ }
  }

  return { layout, chooseLayout }
}
