import { useState } from 'react'
import { GENERIC_SESSION_ZERO, SAFETY_TOOLS, TONE_OPTIONS } from '../../rules/campaign.ts'
import { formatRoute } from '../../router.ts'
import { useStore } from '../../store/useStore.ts'
import type { SessionZero } from '../../types.ts'
import { AdventureSafety } from '../adventure/AdventureSafety.tsx'
import { Field } from '../common.tsx'
import { notify } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'

function ListEditor({ label, hint, items, onChange }: { label: string; hint: string; items: string[]; onChange: (items: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    if (!draft.trim()) return
    onChange([...items, draft.trim()])
    setDraft('')
  }
  return (
    <div className="stack tight">
      <b>{label}</b>
      <small className="muted">{hint}</small>
      <div className="row tight">
        {items.map((it, i) => (
          <span key={i} className="tag">
            {it}
            <button className="small ghost" style={{ padding: '0 0.2rem' }} onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Rimuovi ${it}`}>
              <Icon name="close" />
            </button>
          </span>
        ))}
      </div>
      <div className="row tight">
        <input className="grow" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Aggiungi e premi Invio" />
        <button className="small" onClick={add}>
          Aggiungi
        </button>
      </div>
    </div>
  )
}

/** Riepilogo testuale da condividere con i giocatori */
function summary(sz: SessionZero, frameName: string | undefined, questions: string[]): string {
  const lines = [
    `SESSIONE ZERO${frameName ? ` — ${frameName}` : ''}`,
    sz.concept && `Concetto: ${sz.concept}`,
    sz.aim && `Obiettivo: ${sz.aim}`,
    sz.tones.length > 0 && `Tono: ${sz.tones.join(', ')}`,
    sz.subject && `Temi: ${sz.subject}`,
    sz.lines.length > 0 && `Linee (mai in gioco): ${sz.lines.join(', ')}`,
    sz.veils.length > 0 && `Veli (solo fuori scena): ${sz.veils.join(', ')}`,
    sz.tools.length > 0 && `Strumenti: ${SAFETY_TOOLS.filter((t) => sz.tools.includes(t.key)).map((t) => t.label).join(', ')}`,
    ...questions.filter((q) => sz.answers[q]?.trim()).map((q) => `• ${q}\n  ${sz.answers[q].trim()}`),
    sz.notes && `Note: ${sz.notes}`,
  ]
  return lines.filter(Boolean).join('\n')
}

export function SessionZeroPanel() {
  const campaign = useStore((s) => s.campaign)
  const setCampaign = useStore((s) => s.setCampaign)
  const sz = campaign.sessionZero
  const set = (patch: Partial<SessionZero>) => setCampaign({ sessionZero: { ...sz, ...patch } })
  const frameQuestions = campaign.frame?.sessionZeroQuestions ?? []
  const [copied, setCopied] = useState(false)
  const allQuestions = [...frameQuestions, ...GENERIC_SESSION_ZERO]

  return (
    <div className="stack">
      <AdventureSafety />
      <div className="grid cols-2">
        <section className="panel stack">
          <h3>Metodo CATS</h3>
          <small className="muted">Concetto, obiettivo, tono e temi: quattro chiacchiere per mettere tutti sulla stessa pagina prima di creare i personaggi.</small>
          <Field label="Concetto: la campagna in una frase">
            <textarea rows={2} value={sz.concept} onChange={(e) => set({ concept: e.target.value })} placeholder={campaign.frame?.tagline || 'Amici d\'infanzia si ritrovano al funerale di…'} />
          </Field>
          <Field label="Obiettivo: cosa vogliamo provare giocando">
            <textarea rows={2} value={sz.aim} onChange={(e) => set({ aim: e.target.value })} placeholder="Tensione, scoperta, risate, legami tra i personaggi…" />
          </Field>
          <div className="stack tight">
            <b>Tono</b>
            <div className="row tight">
              {[...new Set([...TONE_OPTIONS, ...(campaign.frame?.toneFeel ?? []), ...sz.tones])].map((t) => (
                <button key={t} className={`small ${sz.tones.includes(t) ? 'active' : 'ghost'}`} onClick={() => set({ tones: sz.tones.includes(t) ? sz.tones.filter((x) => x !== t) : [...sz.tones, t] })}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <Field label="Temi e argomenti che vogliamo esplorare">
            <textarea rows={2} value={sz.subject} onChange={(e) => set({ subject: e.target.value })} placeholder={campaign.frame?.themes.join(', ')} />
          </Field>
        </section>

        <section className="panel stack">
          <h3>Sicurezza al tavolo</h3>
          <ListEditor label="Linee" hint="Contenuti che non compariranno mai nella storia." items={sz.lines} onChange={(lines) => set({ lines })} />
          <ListEditor label="Veli" hint="Contenuti che possono esistere, ma restano fuori scena." items={sz.veils} onChange={(veils) => set({ veils })} />
          <div className="stack tight">
            <b>Strumenti</b>
            {SAFETY_TOOLS.map((t) => (
              <label key={t.key} title={t.hint}>
                <input type="checkbox" checked={sz.tools.includes(t.key)} onChange={(e) => set({ tools: e.target.checked ? [...sz.tools, t.key] : sz.tools.filter((x) => x !== t.key) })} />
                <span>
                  <b>{t.label}</b> <small className="muted">{t.hint}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <section className="panel stack">
        <div className="row between">
          <h3>Domande</h3>
          <button
            className="small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(summary(sz, campaign.frame?.name, allQuestions))
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              } catch {
                notify('Copia non riuscita: il browser non permette l’accesso agli appunti.', { kind: 'error' })
              }
            }}
          >
            {copied ? 'Copiato!' : 'Copia il riepilogo per i giocatori'}
          </button>
        </div>
        <small className="muted">
          Per costruire insieme il cattivo, con domande pescate a caso e risposte a turno, c’è la <a href={formatRoute({ view: 'campaign', tab: 'strumenti' })}>creazione del nemico</a> negli Strumenti.
        </small>
        {frameQuestions.length > 0 ? <h4>Dal modello {campaign.frame?.name}</h4> : <small className="muted">Scegli un modello di campagna per avere le sue domande.</small>}
        {allQuestions.map((q, i) => (
          <div key={q} className="stack tight">
            {i === frameQuestions.length && <h4>Domande generali</h4>}
            <label className="field">
              <span style={{ textTransform: 'none', fontSize: '0.92rem', color: 'var(--text)' }}>{q}</span>
              <textarea rows={2} value={sz.answers[q] ?? ''} onChange={(e) => set({ answers: { ...sz.answers, [q]: e.target.value } })} placeholder="Risposte e decisioni del tavolo…" />
            </label>
          </div>
        ))}
        <Field label="Altre note della sessione zero">
          <textarea rows={3} value={sz.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </section>
    </div>
  )
}
