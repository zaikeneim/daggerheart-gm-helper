// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { PrintedCardImage, TextCard } from './CardFace.tsx'

vi.mock('../../storage/useBlobUrl.ts', () => ({ useBlobUrl: () => ({ url: 'blob:carta-inventata', missing: false }) }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
afterEach(() => host?.remove())
function render(node: React.ReactNode) {
  host = document.createElement('div'); document.body.append(host)
  act(() => createRoot(host).render(node))
}

it('carta stampata: un clic la apre ingrandita; nei selettori nessun pulsante annidato', () => {
  render(<><PrintedCardImage code={1} alt="Carta inventata" caption="Origine" /><button className="card-pick"><PrintedCardImage code={2} alt="Scelta inventata" zoom={false} /></button></>)
  expect(host.querySelectorAll('button button')).toHaveLength(0)
  act(() => (host.querySelector('[aria-label="Ingrandisci Carta inventata"]') as HTMLButtonElement).click())
  expect(document.querySelector('[role="dialog"] img.printed-card.large')?.getAttribute('alt')).toBe('Carta inventata')
})

it('carta testuale: «Leggi per intero» mostra tutto il testo senza la scatola a proporzione fissa', () => {
  render(<TextCard kind="Origine" title="Titolo inventato" features={[{ name: 'Privilegio', text: 'Testo lungo inventato '.repeat(40) }]} />)
  act(() => (host.querySelector('[aria-label="Leggi per intero Titolo inventato"]') as HTMLButtonElement).click())
  const large = document.querySelector('[role="dialog"] .text-card.large')
  expect(large?.textContent).toContain('Testo lungo inventato')
})
