import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { downloadText } from '../utils.ts'
import { readings } from './readings.ts'
import './academy.css'

export function AcademyPresentation() {
  const reading = new URLSearchParams(window.location.search).get('lettura') ?? 'rapida'
  return <Presentation readingId={reading} />
}

function Presentation({ readingId }: { readingId: string }) {
  const reading = readings.find((item) => item.id === readingId) ?? readings[0]
  const [index, setIndex] = useState(0)
  const [font, setFont] = useState(125)
  const [message, setMessage] = useState('')
  const stage = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const transcript = [reading.title, ...reading.sections.map((part) => [part.title, part.read, part.ask, part.demo].filter(Boolean).join('\n'))].join('\n\n')
  const jump = (next: number) => {
    setIndex(next)
    heading.current?.focus()
  }
  const part = reading.sections[index]
  return <section ref={stage} className="academy-presentation" aria-label="Presentazione per i giocatori">
    <div className="academy-presentation-tools">
      <button onClick={async () => {
        try {
          if (document.fullscreenElement === stage.current) await document.exitFullscreen()
          else if (stage.current?.requestFullscreen) await stage.current.requestFullscreen()
          else setMessage('Schermo intero non disponibile in questo browser.')
        } catch { setMessage('Schermo intero non disponibile in questo browser.') }
      }}>Schermo intero</button>
      <label>Dimensione testo <select value={font} onChange={(e) => setFont(Number(e.currentTarget.value))}>
        {[100, 125, 150, 175, 200].map((size) => <option key={size} value={size}>{size}%</option>)}
      </select></label>
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(transcript); setMessage('Testo copiato.') }
        catch { setMessage('Copia non disponibile. Puoi scaricare il testo.') }
      }}>Copia testo</button>
      <button onClick={() => downloadText(`daggerheart-${reading.id}.txt`, transcript)}>Scarica testo</button>
      <button onClick={() => window.print()}>Stampa</button>
    </div>
    <div className="academy-slide" style={{ fontSize: `${font}%` }} onKeyDown={(e) => {
      if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); jump(index - 1) }
      if (e.key === 'ArrowRight' && index < reading.sections.length - 1) { e.preventDefault(); jump(index + 1) }
    }}>
      <p className="academy-kicker">{reading.title} · {reading.time} · {index + 1} di {reading.sections.length}</p>
      <h1 tabIndex={-1} ref={heading}>{part.title}</h1>
      <p>{part.read}</p>
      {part.ask && <p><strong>Domanda al gruppo</strong><br />{part.ask}</p>}
      {part.demo && <p><strong>Prova insieme</strong><br />{part.demo}</p>}
      <div className="row">
        <button disabled={index === 0} onClick={() => jump(index - 1)}>Indietro</button>
        <button className="primary" disabled={index === reading.sections.length - 1} onClick={() => jump(index + 1)}>Avanti</button>
      </div>
      <p role="status">{message}</p>
    </div>
    {createPortal(<div className="print-only academy-print">
      <h1>{reading.title}</h1>
      {reading.sections.map((item) => <article key={item.title}>
        <h2>{item.title}</h2><p>{item.read}</p>{item.ask && <p>{item.ask}</p>}{item.demo && <p>{item.demo}</p>}
      </article>)}
    </div>, document.body)}
  </section>
}
