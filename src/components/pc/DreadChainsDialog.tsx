import { useState } from 'react'
import type { LogEntry } from '../../types.ts'
import { dreadChainsProblem, endDreadChains, resolveDreadChains } from '../../rules/dreadChains.ts'
import { LOG_LIMIT } from '../../store/core.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { notifyUndoable } from '../ui/undoActions.ts'
import { t } from '../../i18n/i18n.ts'

export default function DreadChainsDialog({ actorId, cardId, onClose }: { actorId: string; cardId: string; onClose: () => void }) {
  const live = useStore()
  const [opening] = useState(() => {
    const state = useStore.getState(), stamp = rollCommandStamp()
    return { actorId, cardId, pcs: state.pcs, combat: state.combat, stamp, problem: rollCommandProblem(stamp), eventId: uid('chains') }
  })
  const [targetId, setTargetId] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const owner = opening.pcs.find((p) => p.id === opening.actorId), combat = opening.combat
  const managed = combat?.adversaries.filter((a) => Array.isArray(a.marks) && a.marks.some((m) => m?.kind === 'chained' && m.source === 'dread-chains' && m.pcId === opening.actorId)) ?? []
  const identityChanged = actorId !== opening.actorId || cardId !== opening.cardId
  const tableProblem = opening.problem ?? (identityChanged || rollCommandStamp() !== opening.stamp ? t('Il tavolo è cambiato: chiudi e riapri Catene della Sofferenza.') : undefined)
  const request = { ownerId: opening.actorId, cardId: opening.cardId, enemyId: targetId, closeConfirmed: confirmed, eventId: opening.eventId }
  const previewProblem = combat ? dreadChainsProblem(opening.pcs, combat, request) : t('Serve uno scontro per applicare le Catene.')
  const target = combat?.adversaries.find((a) => a.id === targetId)
  const ready = !tableProblem && !previewProblem && !!target && !target.defeated && target.hpMarked < target.template.hp && confirmed
  const validStress = !!owner && Number.isSafeInteger(owner.stressMarked) && Number.isSafeInteger(owner.stressMax) && owner.stressMarked >= 0 && owner.stressMarked <= owner.stressMax
  const displayedProblem = problem || tableProblem || (targetId && confirmed ? previewProblem : undefined)

  function apply(end: boolean) {
    if (report) return
    if (identityChanged) return setProblem(t('La carta o il possessore sono cambiati: chiudi e riapri il comando.'))
    const changed = opening.problem ?? rollCommandProblem(opening.stamp)
    if (changed) return setProblem(changed)
    const fresh = useStore.getState()
    if (!fresh.combat || fresh.combat.id !== combat?.id) return setProblem(t('Lo scontro non è più disponibile.'))
    if (end) {
      if (!fresh.combat.adversaries.some((a) => Array.isArray(a.marks) && a.marks.some((m) => m?.kind === 'chained' && m.source === 'dread-chains' && m.pcId === opening.actorId))) return setProblem(t('Non ci sono tue Catene da terminare.'))
      const nextCombat = endDreadChains(fresh.combat, opening.actorId)
      const note = t('{name}: termina le proprie Catene della Sofferenza.', { name: owner?.name ?? t('Personaggio') })
      const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'note', text: note }
      useStore.setState({ combat: nextCombat, log: [entry, ...fresh.log].slice(0, LOG_LIMIT) })
      setReport(note); notifyUndoable(note)
      return
    }
    const out = resolveDreadChains(fresh.pcs, fresh.combat, request, undefined, fresh.campaign)
    if (!out.pcs || !out.combat || !out.note) return setProblem(out.problem ?? t('Catene della Sofferenza non disponibili.'))
    const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'note', text: out.note }
    useStore.setState({ pcs: out.pcs, combat: out.combat, log: [entry, ...fresh.log].slice(0, LOG_LIMIT) })
    setReport(out.note); notifyUndoable(out.note)
  }

  return <Modal title={t('Catene della Sofferenza')} onClose={onClose}>
    {report ? <div className="stack">
      <p role="status">{report}</p>
      <p>{t('Puoi ripristinare la modifica con Undo. Chiudi e riapri il comando per una nuova applicazione.')}</p>
      <button onClick={onClose}>{t('Chiudi')}</button>
    </div> : <div className="stack">
      <p>{t('Marca 2 Stress per Incatenare temporaneamente un bersaglio entro Ravvicinata. Puoi mantenere le tue Catene su una sola creatura: una nuova applicazione sostituisce la precedente di questo comando.')}</p>
      <p>{t('Quando una creatura Incatenata infligge danni con un attacco, il suo bersaglio subisce 1 PF in meno. La riduzione complessiva delle Catene resta di 1 PF anche con più fonti. Incatenato non conferisce Trattenuto.')}</p>
      <small>{t('Il GM decide quando termina l’effetto temporaneo. Questo comando gestisce gli avversari dello scontro; le altre creature restano assistite al tavolo. Non richiede un Tiro Incantesimo.')}</small>
      <label className="field">{t('Bersaglio delle Catene')}<select aria-label={t('Bersaglio delle Catene')} value={targetId} onChange={(e) => { setTargetId(e.target.value); setConfirmed(false); setProblem('') }}><option value="">{t('Scegli…')}</option>{combat?.adversaries.map((a) => <option key={a.id} value={a.id} disabled={a.defeated || a.hpMarked >= a.template.hp}>{a.label}{a.defeated || a.hpMarked >= a.template.hp ? t(' · sconfitto') : ''}</option>)}</select></label>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setProblem('') }} />{t('Confermo che il bersaglio è entro Ravvicinata')}</label>
      {validStress && <p>{t('{name}: Stress segnato {stressMarked}', { name: owner.name, stressMarked: owner.stressMarked })}/{owner.stressMax}.{owner.stressMarked + 2 <= owner.stressMax ? t(' Dopo il costo: {n}/{stressMax}.', { n: owner.stressMarked + 2, stressMax: owner.stressMax }) : t(' Servono due caselle Stress libere.')}</p>}
      {validStress && owner.hf?.transformation === 'werewolf' && owner.hf.wolfForm && owner.stressMarked + 2 === owner.stressMax && <p>{t('Completare lo Stress con questo costo terminerà Forma di Lupo e risolverà Furia Ululante alla conferma.')}</p>}
      {!!managed.length && <p>{t('Le tue Catene attuali: {join}', { join: managed.map((a) => a.label).join(', ') })}.</p>}
      {displayedProblem && <p role="alert">{displayedProblem}</p>}
      <div className="row"><button className="primary" disabled={!ready || !live.combat} onClick={() => apply(false)}>{t('Incatenare · 2 Stress')}</button>{!!managed.length && <button disabled={!!tableProblem} onClick={() => apply(true)}>{t('Termina le tue Catene')}</button>}<button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
