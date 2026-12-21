import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { runRitualAction } from '../../store/ritualActions.ts'
import { withRitualUndo } from '../../store/undo.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { TRAITS } from '../../rules/constants.ts'
import { stripFrontMatter } from '../../import/adventure/markdown.ts'
import { abandonRitual, celebrantProblem, emptyRituals, forgetKnownRitual, RITUAL_AREAS, RITUAL_ORIGINS, RITUAL_POWERS, ritualDomainLabel, ritualDomains, ritualStateProblem, type RitualOutcome, type RitualRecord } from '../../rules/rituals.ts'
import source from '../../data/homebrew/rituals-v2.0.md?raw'
import { confirmDialog } from '../ui/dialogStore.ts'
import { notifyUndoable } from '../ui/undoActions.ts'
import { RitualEditor } from './RitualEditor.tsx'
import { RitualKnowledgeEditor } from './RitualKnowledgeEditor.tsx'
import { RitualActivationDialog } from './RitualActivationDialog.tsx'
import { RitualPreparationControls } from './RitualPreparationControls.tsx'
import { HistoryMarkdown } from '../HistoryMarkdown.tsx'
import { t } from '../../i18n/i18n.ts'

const statuses: Record<RitualRecord['status'], string> = { preparing: t('In preparazione'), ready: t('Pronto per l’attivazione'), rolled: t('Tirato · da risolvere'), resolved: t('Risolto'), abandoned: t('Abbandonato') }
const outcomes: Record<RitualOutcome, string> = { crit: t('Successo critico'), successHope: t('Successo con Speranza'), successFear: t('Successo con Paura'), failureHope: t('Fallimento con Speranza'), failureFear: t('Fallimento con Paura') }
const rule = stripFrontMatter(source)
const traitName = (key: string) => TRAITS.find((item) => item.key === key)?.name ?? key

/** Quanto resta dei dati del modulo 1.1, che l'app non usa più */
function legacyCounts(value: unknown): { training: number; rites: number } | null {
  if (!value || typeof value !== 'object') return null
  const v = value as { training?: unknown; rites?: unknown }
  return { training: Array.isArray(v.training) ? v.training.length : 0, rites: Array.isArray(v.rites) ? v.rites.length : 0 }
}

export function RitualsPanel() {
  const campaign = useStore((s) => s.campaign)
  const pcs = useStore((s) => s.pcs)
  const state = campaign.domainRituals ?? emptyRituals()
  const legacy = legacyCounts(campaign.rituals)
  const [knowledge, setKnowledge] = useState<{ pcId: string; knownId?: string } | null>(null)
  const [editor, setEditor] = useState<{ retryOf?: string } | null>(null)
  const [activation, setActivation] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const stateIssue = ritualStateProblem(state)
  const readyPcs = stateIssue ? [] : pcsInPlay(pcs, campaign).filter((pc) => !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax && state.known.some((k) => k.pcId === pc.id && !celebrantProblem(pc, k)))

  async function dropLegacy() {
    const ok = await confirmDialog({ title: t('Eliminare i dati dei Rituali 1.1?'), message: t('Formazione e riti del vecchio modulo spariscono da questa campagna. Puoi annullare subito dopo; i backup già salvati non cambiano.'), confirmLabel: t('Elimina i dati 1.1'), danger: true })
    if (!ok) return
    const note = t('Eliminati i dati del modulo Rituali homebrew 1.1')
    withRitualUndo(() => {
      useStore.getState().setCampaign({ rituals: undefined })
      useStore.getState().addLog('note', note)
    })
    notifyUndoable(note)
  }

  return <details className="panel stack">
    <summary><b>{t('Rituali di Dominio')}</b> · {state.enabled ? t('attivo') : t('disattivato')}</summary>
    <div className="stack">
      <p className="muted">{t('Regola opzionale homebrew 2.0, non ufficiale. Vale soltanto per questa campagna, se il tavolo l’ha abilitata in sessione zero. Il rito cambia la finzione: non sostituisce carte Dominio, incantesimi e privilegi.')}</p>
      <label><input type="checkbox" checked={state.enabled === true} disabled={!!stateIssue} onChange={(e) => {
        const enabled = e.target.checked
        const issue = runRitualAction((s) => ({ state: { ...(s.campaign.domainRituals ?? emptyRituals()), enabled }, note: enabled ? t('Rituali di Dominio attivati per questa campagna; rituali conosciuti e riti conservati.') : t('Rituali di Dominio disattivati per questa campagna; rituali conosciuti e riti conservati.') }))
        setProblem(issue ?? '')
        if (!issue && !enabled) { setKnowledge(null); setEditor(null); setActivation(null) }
      }} />{t('Attiva i Rituali di Dominio per questa campagna')}</label>
      {legacy && <div className="callout stack tight">
        <p>{t('Questa campagna conserva i dati dei Rituali homebrew 1.1 ({training} percorsi di formazione, {rites} riti). L’app non li usa più: restano nei backup finché non li elimini.', { training: legacy.training, rites: legacy.rites })}</p>
        <button className="small ghost" onClick={() => void dropLegacy()}>{t('Elimina i dati dei Rituali 1.1')}</button>
      </div>}
      {stateIssue ? <p role="alert" className="callout fear">{t('{stateIssue} I dati conservati richiedono una correzione prima di usare il modulo.', { stateIssue })}</p> : <>
        {!state.enabled && (state.known.length > 0 || state.rites.length > 0) && <p className="callout">{t('Rituali di Dominio disattivati. Restano conservati {knownCount} rituali conosciuti e {ritesCount} riti; riattiva il modulo per usarli.', { knownCount: state.known.length, ritesCount: state.rites.length })}</p>}
        {state.enabled && <>
          <details className="card stack"><summary><b>{t('Rituali conosciuti')}</b> · {state.known.length}</summary><div className="stack">
            <p className="muted">{t('Ogni PG celebra soltanto rituali che conosce, dei propri Domini. Alla creazione ne conosce uno Minore o Medio; altri si scoprono nella storia e si studiano con «Lavorare a un Progetto», oppure arrivano per intuizione ai livelli 2, 5 e 8.')}</p>
            {pcs.length === 0 && <p>{t('Aggiungi un personaggio alla campagna per annotarne i rituali.')}</p>}
            {pcs.map((pc) => {
              const known = state.known.filter((k) => k.pcId === pc.id)
              return <div className="card stack tight" key={pc.id}>
                <div className="row between"><b>{pc.name} · {ritualDomains(pc).map(ritualDomainLabel).join(', ') || t('nessun Dominio')}</b><button className="small" onClick={() => setKnowledge({ pcId: pc.id })}>{t('Aggiungi rituale conosciuto · {name}', { name: pc.name })}</button></div>
                {known.length === 0 && <small className="muted">{t('Nessun rituale annotato.')}</small>}
                {known.map((k) => {
                  const issue = celebrantProblem(pc, k)
                  return <div className="row between" key={k.id}>
                    <div className="stack tight">
                      <span><b>{k.name}</b> · {ritualDomainLabel(k.domain)} · {RITUAL_POWERS[k.power].name} · {traitName(k.trait)} · {RITUAL_ORIGINS[k.origin]}</span>
                      <small>{k.intent}{k.catalyst ? t(' · catalizzatore noto: {catalyst}', { catalyst: k.catalyst }) : ''}</small>
                      {issue && <small className="callout warn">{issue}</small>}
                    </div>
                    <div className="row tight">
                      <button className="small" onClick={() => setKnowledge({ pcId: pc.id, knownId: k.id })}>{t('Modifica {name}', { name: k.name })}</button>
                      <button className="small ghost" onClick={() => setProblem(runRitualAction((s) => forgetKnownRitual(s.campaign.domainRituals ?? emptyRituals(), k.id)) ?? '')}>{t('Dimentica {name}', { name: k.name })}</button>
                    </div>
                  </div>
                })}
              </div>
            })}
          </div></details>
          <div className="row between"><div><h3>{t('Riti della campagna')}</h3><small>{t('Lo Stress si paga soltanto all’attivazione, subito prima del Tiro Rituale.')}</small></div><button className="primary" disabled={readyPcs.length === 0} onClick={() => setEditor({})}>{t('Nuovo rito')}</button></div>
          {readyPcs.length === 0 && <p role="status" className="callout">{t('Serve un celebrante disponibile nel gruppo dell’avventura che conosca un rituale di uno dei suoi Domini.')}</p>}
          {state.rites.length === 0 && <p className="muted">{t('Nessun rito celebrato. Prima del tiro concordate intento, bersagli, durata e le due catastrofi possibili.')}</p>}
          {[...state.rites].reverse().map((rite) => {
            const power = RITUAL_POWERS[rite.power]
            const lead = pcs.find((pc) => pc.id === rite.leadId)
            return <article className="card stack" key={rite.id}>
              <div className="row between"><h4>{rite.name}</h4><span className="tag">{statuses[rite.status]}</span></div>
              <p>{lead?.name ?? t('Celebrante non più in campagna')} · {t('{ritualDomainLabel} · Potenza {toLowerCase} · area {toLowerCase2} · Peso {n} · Difficoltà {difficulty}', { ritualDomainLabel: ritualDomainLabel(rite.domain), toLowerCase: power.name.toLowerCase(), toLowerCase2: RITUAL_AREAS[rite.area].name.toLowerCase(), n: power.weight * RITUAL_AREAS[rite.area].multiplier, difficulty: power.difficulty })}</p>
              <p>{rite.intent}</p>
              {rite.retryOf && <p className="callout">{t('Nuovo tentativo di {n}', { n: state.rites.find((entry) => entry.id === rite.retryOf)?.name ?? t('un rito precedente') })}: {rite.newApproach}</p>}
              <details><summary>{t('Definizione e catastrofi annunciate')}</summary><div className="grid cols-2">
                {([
                  [t('Bersagli'), rite.targets], [t('Durata'), rite.duration], [t('Preparativi'), rite.preparations || '—'], [t('Complicazione con Paura'), rite.fearComplication || t('la decide il GM')],
                  [t('Catastrofe A'), rite.failureA], [t('Catastrofe B'), rite.failureB],
                ] as const).map(([label, value]) => <p key={label} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b>{label}:</b> {value}</p>)}
              </div></details>
              {rite.inConflict && <div className="grid cols-2">
                <div className="stack tight"><b>{t('Conto di progresso: {progress}', { progress: rite.progress })}/{power.steps}</b><progress aria-label={t('Preparazione completata di {name}', { name: rite.name })} max={power.steps} value={power.steps - rite.progress} /></div>
                {rite.consequences !== null && <div className="stack tight"><b>{t('Conto di conseguenze: {consequences}', { consequences: rite.consequences })}/{power.steps}</b><progress aria-label={t('Avanzamento della minaccia di {name}', { name: rite.name })} max={power.steps} value={power.steps - rite.consequences} /><small>{rite.threat}</small></div>}
              </div>}
              {rite.consequencePending && <p role="status" className="callout fear">{t('Il Conto di conseguenze è esaurito: risolvi l’evento annunciato prima di proseguire.')}</p>}
              {(rite.status === 'preparing' || rite.status === 'ready') && <RitualPreparationControls ritualId={rite.id} />}
              {rite.status === 'rolled' && <p className="callout">{t('Stress e dadi sono già salvati. Riapri l’attivazione per confermare l’esito.')}</p>}
              <div className="row">
                {(rite.status === 'ready' || rite.status === 'rolled') && <button className="primary" disabled={rite.consequencePending} onClick={() => setActivation(rite.id)}>{rite.status === 'rolled' ? t('Riprendi risoluzione') : t('Attiva rito…')}</button>}
                {(rite.status === 'preparing' || rite.status === 'ready') && <button className="small ghost" onClick={() => setProblem(runRitualAction((s) => abandonRitual(s.campaign.domainRituals ?? emptyRituals(), rite.id)) ?? '')}>{t('Abbandona il rito')}</button>}
                {rite.status === 'resolved' && rite.resolution?.outcome.startsWith('failure') && <button className="small" onClick={() => setEditor({ retryOf: rite.id })}>{t('Nuovo tentativo con un cambiamento…')}</button>}
              </div>
              {rite.resolution && <div className="callout"><b>{outcomes[rite.resolution.outcome]}</b><p style={{ whiteSpace: 'pre-wrap' }}>{rite.resolution.text}</p>{rite.resolution.manualOrdinary && <p>{t('Gli effetti ordinari del tiro sono stati risolti al tavolo.')}</p>}</div>}
              {rite.notes.length > 0 && <details><summary>{t('Registro del rito · {notesCount} annotazioni', { notesCount: rite.notes.length })}</summary><ul>{rite.notes.map((note, i) => <li key={i}>{note}</li>)}</ul></details>}
            </article>
          })}
        </>}
      </>}
      {problem && <p role="alert" className="callout fear">{problem}</p>}
      <details>
        <summary>{t('Regola completa · Rituali di Dominio 2.0')}</summary>
        <p className="muted">{t('Testo integrale del documento del tavolo, con esempi, analisi e casi limite.')}</p>
        <div className="ritual-rulebook" role="region" aria-label={t('Regola completa dei Rituali di Dominio')} tabIndex={0}>
          <HistoryMarkdown text={rule} />
        </div>
      </details>
      {state.enabled && !stateIssue && knowledge && <RitualKnowledgeEditor pcId={knowledge.pcId} knownId={knowledge.knownId} onClose={() => setKnowledge(null)} />}
      {state.enabled && !stateIssue && editor && <RitualEditor retryOf={editor.retryOf} onClose={() => setEditor(null)} />}
      {state.enabled && !stateIssue && activation && <RitualActivationDialog ritualId={activation} onClose={() => setActivation(null)} />}
    </div>
  </details>
}
