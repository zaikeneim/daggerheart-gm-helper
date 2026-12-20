import { useState } from 'react'
import { chaseStatus, newChaseDraft, type ChaseAction } from '../rules/chase.ts'
import { actOnChase, addChase, unlinkOrphanChase } from '../store/chaseActions.ts'
import { useStore } from '../store/useStore.ts'
import { CountdownCard } from './CountdownCard.tsx'
import { Field, Modal, NumberField } from './common.tsx'
import { confirmDialog } from './ui/dialogStore.ts'
import { t } from '../i18n/i18n.ts'

const OUTCOME = { running: t('In corso'), paused: t('In pausa (almeno un conto)'), progress: t('Condizione di progresso raggiunta'), consequence: t('Condizione di conseguenza raggiunta'), both: t('Entrambe le condizioni: il GM risolve il loro ordine'), invalid: t('Collegamento da correggere') } as const
export function ChaseDialog({ onClose }: { onClose: () => void }) {
  const countdowns = useStore((s) => s.countdowns), roots = countdowns.filter((c) => c.chase)
  const orphans = countdowns.filter((c) => c.chaseOwnerId && !roots.some((r) => r.id === c.chaseOwnerId && r.chase?.consequenceId === c.id))
  const [creating, setCreating] = useState(roots.length === 0 && orphans.length === 0), [draft, setDraft] = useState(newChaseDraft)
  const [problem, setProblem] = useState('')
  const run = async (id: string, action: ChaseAction) => {
    if (action === 'restart' || action === 'unlink') {
      const confirmed = await confirmDialog({ title: action === 'restart' ? t('Ricominciare i due conti?') : t('Togliere il collegamento dell’inseguimento?'), message: action === 'restart' ? t('Entrambi tornano al valore iniziale, senza il precedente vantaggio, e riprendono. La conclusione registrata viene rimossa.') : t('I due conti restano nel tavolo, con valori e testi conservati, e vengono messi in pausa.'), confirmLabel: action === 'restart' ? t('Ricomincia') : t('Scollega') })
      if (!confirmed) return
    }
    setProblem(actOnChase(id, action) ?? '')
  }
  return <Modal title={t('Inseguimenti · conti collegati')} onClose={onClose} wide>
    <p className="muted">{t('Un preset del GM, non una nuova regola: Progresso e Conseguenza usano i conti dinamici esistenti. Scegli le azioni pertinenti al tavolo e metti in pausa i conti quando la scena non li riguarda. Nulla viene mostrato ai PG senza selezionare quei conti nel pannello Giocatori.')}</p>
    <div className="row"><button onClick={() => { setDraft(newChaseDraft()); setCreating(true); setProblem('') }}>{t('+ Nuovo inseguimento')}</button></div>
    {creating && <section className="card stack" aria-label={t('Prepara inseguimento')}>
      <Field label={t('Nome dell’inseguimento')}><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
      <div className="fields">
        <NumberField label={t('Valore iniziale Progresso')} value={draft.progress} min={1} max={100} onChange={(progress) => setDraft({ ...draft, progress })} />
        <NumberField label={t('Valore iniziale Conseguenza')} value={draft.consequence} min={1} max={100} onChange={(consequence) => setDraft({ ...draft, consequence })} />
        <NumberField label={t('Vantaggio iniziale (tacche)')} value={draft.headstart} min={0} onChange={(headstart) => setDraft({ ...draft, headstart })} />
        <Field label={t('A favore di')}><select value={draft.advantage} onChange={(e) => setDraft({ ...draft, advantage: e.target.value as typeof draft.advantage })}><option value="party">{t('Gruppo · anticipa Progresso')}</option><option value="threat">{t('Minaccia · anticipa Conseguenza')}</option></select></Field>
      </div>
      <Field label={t('Quando il Progresso arriva a zero')}><input value={draft.success} onChange={(e) => setDraft({ ...draft, success: e.target.value })} /></Field>
      <Field label={t('Quando la Conseguenza arriva a zero')}><input value={draft.setback} onChange={(e) => setDraft({ ...draft, setback: e.target.value })} /></Field>
      <small>{t('Valori del preset: da 1 a 100; lascia almeno una tacca sul conto con vantaggio. Le condizioni sono decisioni narrative del GM, non cattura o danni automatici.')}</small>
      <div className="row"><button className="primary" onClick={() => { const result = addChase(draft); if (result.problem) setProblem(result.problem); else { setCreating(false); setProblem('') } }}>{t('Crea i due conti')}</button><button onClick={() => { setCreating(false); setProblem('') }}>{t('Annulla preparazione')}</button></div>
    </section>}
    {roots.map((root) => {
      const status = chaseStatus(root, countdowns), closed = !!root.chase?.resolution
      return <section className="card stack" key={root.id} aria-label={t('Inseguimento {part}', { part: typeof root.chase?.name === 'string' ? root.chase.name : root.name })}>
        <div className="row between"><h3>{typeof root.chase?.name === 'string' ? root.chase.name : root.name}</h3><span className="tag">{closed ? t('Conclusione confermata') : OUTCOME[status.outcome]}</span></div>
        {status.problem && <p role="status">{status.problem}</p>}
        <div className="grid cols-2"><CountdownCard cd={root} compact />{status.other && <CountdownCard cd={status.other} compact />}</div>
        {status.outcome === 'both' && <p>{t('Le due condizioni restano entrambe registrate: decidi l’ordine e le conseguenze nella narrazione.')}</p>}
        <div className="row tight">
          {!closed && status.outcome !== 'invalid' && <><button onClick={() => run(root.id, 'pause')}>{t('Pausa entrambi')}</button><button onClick={() => run(root.id, 'resume')}>{t('Riprendi entrambi')}</button><button className="primary" disabled={!['progress', 'consequence', 'both'].includes(status.outcome)} onClick={() => run(root.id, 'resolve')}>{t('Conferma conclusione')}</button></>}
          <button disabled={status.outcome === 'invalid'} onClick={() => run(root.id, 'restart')}>{t('Ricomincia dai valori iniziali…')}</button>
          <button className="ghost" onClick={() => run(root.id, 'unlink')}>{t('Scollega senza eliminare i conti…')}</button>
        </div>
      </section>
    })}
    {orphans.map((c) => <section className="callout stack tight" key={c.id}><b>{t('Conto senza il proprio inseguimento: {name}', { name: c.name })}</b><small>{t('Il collegamento è incompleto; nessun conto viene ricreato o eliminato.')}</small><button onClick={async () => { if (await confirmDialog({ title: t('Scollegare il conto orfano?'), message: t('Valore e testo restano; il conto viene messo in pausa.'), confirmLabel: t('Scollega') })) setProblem(unlinkOrphanChase(c.id) ?? '') }}>{t('Scollega conto orfano')}</button></section>)}
    {!creating && roots.length === 0 && orphans.length === 0 && <p>{t('Nessun inseguimento collegato.')}</p>}
    {problem && <p role="alert">{problem}</p>}
  </Modal>
}
