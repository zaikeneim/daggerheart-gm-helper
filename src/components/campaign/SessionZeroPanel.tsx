import { useState } from 'react'
import { GENERIC_SESSION_ZERO, SAFETY_TOOLS, TONE_OPTIONS } from '../../rules/campaign.ts'
import { formatRoute } from '../../router.ts'
import { useStore } from '../../store/useStore.ts'
import type { SessionZero } from '../../types.ts'
import { AdventureSafety } from '../adventure/AdventureSafety.tsx'
import { Field } from '../common.tsx'
import { notify } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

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
            <button className="small ghost" style={{ padding: '0 0.2rem' }} onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={t('Rimuovi {it}', { it })}>
              <Icon name="close" />
            </button>
          </span>
        ))}
      </div>
      <div className="row tight">
        <input className="grow" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={t('Aggiungi e premi Invio')} />
        <button className="small" onClick={add}>
          {t('Aggiungi')}
        </button>
      </div>
    </div>
  )
}

/** Riepilogo testuale da condividere con i giocatori */
function summary(sz: SessionZero, frameName: string | undefined, questions: string[]): string {
  const lines = [
    t('SESSIONE ZERO{frameName}', { frameName: frameName ? ` — ${frameName}` : '' }),
    sz.concept && t('Concetto: {concept}', { concept: sz.concept }),
    sz.aim && t('Obiettivo: {aim}', { aim: sz.aim }),
    sz.tones.length > 0 && t('Tono: {v}', { v: sz.tones.join(', ') }),
    sz.subject && t('Temi: {subject}', { subject: sz.subject }),
    sz.lines.length > 0 && t('Linee (mai in gioco): {v}', { v: sz.lines.join(', ') }),
    sz.veils.length > 0 && t('Veli (solo fuori scena): {v}', { v: sz.veils.join(', ') }),
    sz.tools.length > 0 && t('Strumenti: {v}', { v: SAFETY_TOOLS.filter((item) => sz.tools.includes(item.key)).map((item) => item.label).join(', ') }),
    ...questions.filter((q) => sz.answers[q]?.trim()).map((q) => `• ${q}\n  ${sz.answers[q].trim()}`),
    sz.notes && t('Note: {notes}', { notes: sz.notes }),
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
          <h3>{t('Metodo CATS')}</h3>
          <small className="muted">{t('Concetto, obiettivo, tono e temi: quattro chiacchiere per mettere tutti sulla stessa pagina prima di creare i personaggi.')}</small>
          <Field label={t('Concetto: la campagna in una frase')}>
            <textarea rows={2} value={sz.concept} onChange={(e) => set({ concept: e.target.value })} placeholder={campaign.frame?.tagline || t('Amici d\'infanzia si ritrovano al funerale di…')} />
          </Field>
          <Field label={t('Obiettivo: cosa vogliamo provare giocando')}>
            <textarea rows={2} value={sz.aim} onChange={(e) => set({ aim: e.target.value })} placeholder={t('Tensione, scoperta, risate, legami tra i personaggi…')} />
          </Field>
          <div className="stack tight">
            <b>{t('Tono')}</b>
            <div className="row tight">
              {[...new Set([...TONE_OPTIONS, ...(campaign.frame?.toneFeel ?? []), ...sz.tones])].map((item) => (
                <button key={item} className={`small ${sz.tones.includes(item) ? 'active' : 'ghost'}`} onClick={() => set({ tones: sz.tones.includes(item) ? sz.tones.filter((x) => x !== item) : [...sz.tones, item] })}>
                  {item}
                </button>
              ))}
            </div>
          </div>
          <Field label={t('Temi e argomenti che vogliamo esplorare')}>
            <textarea rows={2} value={sz.subject} onChange={(e) => set({ subject: e.target.value })} placeholder={campaign.frame?.themes.join(', ')} />
          </Field>
        </section>

        <section className="panel stack">
          <h3>{t('Sicurezza al tavolo')}</h3>
          <ListEditor label={t('Linee')} hint={t('Contenuti che non compariranno mai nella storia.')} items={sz.lines} onChange={(lines) => set({ lines })} />
          <ListEditor label={t('Veli')} hint={t('Contenuti che possono esistere, ma restano fuori scena.')} items={sz.veils} onChange={(veils) => set({ veils })} />
          <div className="stack tight">
            <b>{t('Strumenti')}</b>
            {SAFETY_TOOLS.map((item) => (
              <label key={item.key} title={item.hint}>
                <input type="checkbox" checked={sz.tools.includes(item.key)} onChange={(e) => set({ tools: e.target.checked ? [...sz.tools, item.key] : sz.tools.filter((x) => x !== item.key) })} />
                <span>
                  <b>{item.label}</b> <small className="muted">{item.hint}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <section className="panel stack">
        <div className="row between">
          <h3>{t('Domande')}</h3>
          <button
            className="small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(summary(sz, campaign.frame?.name, allQuestions))
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              } catch {
                notify(t('Copia non riuscita: il browser non permette l’accesso agli appunti.'), { kind: 'error' })
              }
            }}
          >
            {copied ? t('Copiato!') : t('Copia il riepilogo per i giocatori')}
          </button>
        </div>
        <small className="muted">
          {t('Per costruire insieme il cattivo, con domande pescate a caso e risposte a turno, c’è la')}{' '}<a href={formatRoute({ view: 'campaign', tab: 'strumenti' })}>{t('creazione del nemico')}</a>{' '}{t('negli Strumenti.')}
        </small>
        {frameQuestions.length > 0 ? <h4>{t('Dal modello {name}', { name: campaign.frame?.name })}</h4> : <small className="muted">{t('Scegli un modello di campagna per avere le sue domande.')}</small>}
        {allQuestions.map((q, i) => (
          <div key={q} className="stack tight">
            {i === frameQuestions.length && <h4>{t('Domande generali')}</h4>}
            <label className="field">
              <span style={{ textTransform: 'none', fontSize: '0.92rem', color: 'var(--text)' }}>{q}</span>
              <textarea rows={2} value={sz.answers[q] ?? ''} onChange={(e) => set({ answers: { ...sz.answers, [q]: e.target.value } })} placeholder={t('Risposte e decisioni del tavolo…')} />
            </label>
          </div>
        ))}
        <Field label={t('Altre note della sessione zero')}>
          <textarea rows={3} value={sz.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </section>
    </div>
  )
}
