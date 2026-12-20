import { useState } from 'react'
import { backgroundForClass, bondAddress, safeBackground, suggestBackgroundQuestions } from '../../rules/background.ts'
import { classInfo, isCustomClassId } from '../../rules/classes.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import { uid } from '../../store/core.ts'
import { useStore } from '../../store/useStore.ts'
import type { BackgroundAnswer, ClassId, PC } from '../../types.ts'
import { Field } from '../common.tsx'
import { PcExportModal } from './PcExportModal.tsx'
import { t } from '../../i18n/i18n.ts'
import { classLabel } from '../../i18n/labels.ts'

export function BackgroundPanel({ pc, onChange }: { pc: PC; onChange: (patch: Partial<PC>) => void }) {
  const book = useBookIndex()
  useStore((s) => s.customClasses)
  const pcs = useStore((s) => s.pcs)
  const [suggestions, setSuggestions] = useState<Record<string, BackgroundAnswer[]>>({})
  const [exportOpen, setExportOpen] = useState(false)
  const classIds = [...new Set([pc.classId, ...(pc.multiclass ? [pc.multiclass.classId] : [])])]
  const background = safeBackground(pc.background)
  const bondClassIds = [...new Set([...classIds, ...background.filter((entry) => entry.kind === 'bond').map((entry) => entry.classId)])]
  const save = (entry: BackgroundAnswer) => {
    const exists = background.some((q) => q.classId === entry.classId && q.id === entry.id)
    onChange({ background: exists ? background.map((q) => q.classId === entry.classId && q.id === entry.id ? entry : q) : [...background, entry] })
  }
  const remove = (entry: BackgroundAnswer) => {
    if (entry.id.startsWith('background-') || entry.id.startsWith('bond-')) save({ ...entry, question: '', answer: '', omitted: true, edited: undefined })
    else onChange({ background: background.filter((q) => q.classId !== entry.classId || q.id !== entry.id) })
  }
  const fields = (questions: BackgroundAnswer[], label: string) => questions.map((entry, i) => (
    <div className="stack tight" key={entry.id}>
      {entry.source === 'import' && <small className="muted">{t('Dal manuale · modificabile per questo personaggio')}</small>}
      {entry.kind === 'bond' && <>
        <div className="row"><label>{t('Destinatario {n}', { n: i + 1 })} · {label}<select value={entry.targetId ?? ''} onChange={(e) => {
          const target = pcs.find((p) => p.id === e.target.value && p.id !== pc.id)
          save({ ...entry, targetId: target?.id, targetName: target?.name })
        }}><option value="">{t('Scegli un altro PG…')}</option>{entry.targetId && !pcs.some((p) => p.id === entry.targetId && p.id !== pc.id) && <option value={entry.targetId} disabled>{entry.targetName || t('Destinatario precedente')}{' '}{t('· PG non più presente')}</option>}{pcs.filter((p) => p.id !== pc.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>{t('Voce {n}', { n: i + 1 })} · {label}<select value={entry.voice ?? 'players'} onChange={(e) => save({ ...entry, voice: e.target.value as 'players' | 'character' })}><option value="players">{t('Ai giocatori')}</option><option value="character">{t('Dal PG')}</option></select></label></div>
        <p className="muted">{bondAddress(entry, pc, pcs)}</p>
      </>}
      <Field label={t('Domanda {n} · {label}', { n: i + 1, label })}>
        <textarea rows={2} value={entry.question} onChange={(e) => save({ ...entry, question: e.target.value, edited: true })} placeholder={entry.source === 'import' ? t('Testo disponibile nel manuale importato') : t('Quale evento ha segnato il tuo passato?')} />
      </Field>
      <Field label={t('Risposta {n} · {label}', { n: i + 1, label })}>
        <textarea rows={3} value={entry.answer} onChange={(e) => save({ ...entry, answer: e.target.value })} placeholder={t('La storia del personaggio…')} />
      </Field>
      <div><button className="small ghost" onClick={() => remove(entry)} title={t('Rimuove la domanda e la risposta')}>{t('Rimuovi domanda {n}', { n: i + 1 })} · {label}</button></div>
    </div>
  ))
  const actions = (kind: 'class' | 'background', classId: ClassId, questions: BackgroundAnswer[], label: string) => {
    const key = kind === 'class' ? classId : 'personal'
    const proposals = suggestions[key]
    return <>
      <div className="row">
        <button className="small" onClick={() => save({ id: uid('manual'), classId, question: '', answer: '', ...(kind === 'background' ? { kind } : {}) })}>{t('Aggiungi una domanda · {label}', { label })}</button>
        <button className="small" onClick={() => setSuggestions((previous) => ({ ...previous, [key]: suggestBackgroundQuestions(pc, kind, classId, [...questions.map((q) => q.question), ...(previous[key] ?? []).map((q) => q.question)]) }))}>{t('Genera domande · {label}', { label })}</button>
      </div>
      {proposals && <div className="stack tight" aria-label={t('Proposte per {label}', { label })}>
        <p className="muted">{t('Spunti da adattare al personaggio. Aggiungi quelli che vuoi usare.')}</p>
        {!proposals.length && <p role="status">{t('Nessuna proposta da aggiungere. Puoi generarne altre o scriverne una.')}</p>}
        {proposals.map((entry, i) => <div className="card stack tight" key={entry.id}>
          <p>{entry.question}</p>
          <div><button className="small" onClick={() => {
            save(entry)
            setSuggestions((previous) => ({ ...previous, [key]: previous[key].filter((q) => q.id !== entry.id) }))
          }}>{t('Aggiungi proposta {n}', { n: i + 1 })} · {label}</button></div>
        </div>)}
      </div>}
    </>
  }

  return (
    <section className="panel stack" aria-label={t('Domande di background')}>
      <div className="row between">
        <h3>{t('Domande di background')}</h3>
        <button className="small" onClick={() => setExportOpen(true)}>{t('Esporta background in PDF…')}</button>
      </div>
      <p className="muted">{t('Modifica, aggiungi o rimuovi le domande per raccontare il passato del personaggio. Le risposte si salvano nella scheda.')}</p>
      {classIds.map((classId) => {
        const questions = backgroundForClass(pc, classId, book ?? null)
        return (
          <fieldset className="mood-fieldset stack" key={classId}>
            <legend>{t('{name} · domande di', { name: classLabel(classId, classInfo(classId).name) })}{' '}{classId !== pc.classId ? t('multiclasse') : t('classe')}</legend>
            {!questions.length && <p className="muted">{book === undefined ? t('Caricamento delle domande…') : isCustomClassId(classId) ? t('Aggiungi le domande alla classe nel Compendio oppure scrivine una qui.') : t('Nessuna domanda trovata. Importa il manuale in Dati oppure aggiungi una domanda qui.')}</p>}
            {fields(questions, classLabel(classId, classInfo(classId).name))}
            {actions('class', classId, questions, classLabel(classId, classInfo(classId).name))}
            {background.some((entry) => entry.classId === classId && entry.kind !== 'bond' && entry.omitted) && <div><button className="small ghost" onClick={() => onChange({ background: background.filter((entry) => entry.classId !== classId || entry.kind === 'bond' || !entry.omitted) })}>{t('Ripristina domande rimosse · {name}', { name: classLabel(classId, classInfo(classId).name) })}</button></div>}
          </fieldset>
        )
      })}
      {bondClassIds.map((classId) => {
        const current = classIds.includes(classId)
        const questions = backgroundForClass(pc, classId, current ? book ?? null : null, 'bond')
        const label = t('Legami · {name}', { name: classLabel(classId, classInfo(classId).name) })
        return <fieldset className="mood-fieldset stack" key={`bonds-${classId}`}>
          <legend>{label}{classId === pc.multiclass?.classId ? t(' · multiclasse') : !current ? t(' · classe precedente') : ''}</legend>
          <p className="muted">{t('Domande fra giocatori sui rispettivi PG, oppure parole dette dal personaggio. Scegli un altro PG; il nome resta conservato anche se viene eliminato. Concordate insieme il Legame.')}</p>
          {!questions.length && <p className="muted">{book === undefined && current ? t('Caricamento dei Legami…') : t('Nessuna domanda dei Legami trovata. Importa la guida di classe oppure aggiungine una.')}</p>}
          {fields(questions, label)}
          <div><button className="small" onClick={() => save({ id: uid('manual'), classId, kind: 'bond', question: '', answer: '', voice: 'players' })}>{t('Aggiungi una domanda · {label}', { label })}</button></div>
          {background.some((entry) => entry.classId === classId && entry.kind === 'bond' && entry.omitted) && <div><button className="small ghost" onClick={() => onChange({ background: background.filter((entry) => entry.classId !== classId || entry.kind !== 'bond' || !entry.omitted) })}>{t('Ripristina domande rimosse · {label}', { label })}</button></div>}
        </fieldset>
      })}
      <fieldset className="mood-fieldset stack">
        <legend>{t('Background personale')}</legend>
        <p className="muted">{t('Spunti legati a origine, comunità, esperienze, agganci e appunti già presenti nella scheda.')}</p>
        {fields(background.filter((entry) => entry.kind === 'background' && !entry.omitted), t('Background'))}
        {actions('background', pc.classId, background.filter((entry) => entry.kind === 'background'), t('Background'))}
      </fieldset>
      {exportOpen && <PcExportModal initial={[pc.id]} initialFormat="print" initialBackgroundOnly onClose={() => setExportOpen(false)} />}
    </section>
  )
}
