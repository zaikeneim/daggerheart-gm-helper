// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { CatalogCards } from './CatalogCards.tsx'

vi.mock('../../storage/useBlobUrl.ts', () => ({
  useBlobUrl: (key: string | null) => (key === 'homebrew-card:mancante' ? { url: null, missing: true } : { url: `blob:${key}`, missing: false }),
}))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
afterEach(() => host?.remove())
function render(node: React.ReactNode) {
  host = document.createElement('div')
  document.body.append(host)
  act(() => createRoot(host).render(node))
}

const cards = [
  { id: 'a', title: 'Onda inventata', icon: 'book' as const, subtitle: 'Maree · Livello 1', text: 'Un effetto inventato.', image: 'homebrew-card:onda' },
  { id: 'b', title: 'Senza immagine', icon: 'book' as const, subtitle: 'Maree · Livello 2', text: 'Solo testo inventato.' },
  { id: 'c', title: 'File perso', icon: 'book' as const, subtitle: 'Maree · Livello 3', text: 'Testo di riserva inventato.', image: 'homebrew-card:mancante' },
]

it('in griglia la carta si vede intera e ingrandibile; senza immagine o col file perso resta il testo', () => {
  render(<CatalogCards cards={cards} layout="grid" details={(c) => <p>{c.text}</p>} />)
  const [withImage, plain, lost] = [...host.querySelectorAll('article')]
  expect(withImage.querySelector('.domain-card-picture img')?.getAttribute('src')).toBe('blob:homebrew-card:onda')
  expect(withImage.querySelector('[aria-label="Ingrandisci Onda inventata"]')).toBeTruthy()
  expect(withImage.querySelector('.domain-card-content')?.hasAttribute('hidden')).toBe(false)
  expect(plain.querySelector('img')).toBeNull()
  expect(plain.textContent).toContain('Solo testo inventato.')
  expect(lost.querySelector('img')).toBeNull()
  expect(lost.textContent).toContain('Testo di riserva inventato.')
})

it('in elenco una miniatura prende il posto dell’icona, senza nome ripetuto per il lettore di schermo', () => {
  render(<CatalogCards cards={cards} layout="list" details={(c) => <p>{c.text}</p>} />)
  const thumb = host.querySelector('article .domain-card-icon.has-thumb img')
  expect(thumb?.getAttribute('src')).toBe('blob:homebrew-card:onda')
  expect(thumb?.getAttribute('alt')).toBe('')
  expect(host.querySelectorAll('article')[1].querySelector('.domain-card-icon img')).toBeNull()
})
