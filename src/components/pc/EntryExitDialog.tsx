import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { pcCommandProblem, pcCommandStamp } from '../../store/pcCommandGuard.ts'
import { resolveHfQuick } from '../../rules/hopeFearQuick.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function EntryExitDialog({ ownerId, onClose, onDone }: { ownerId: string; onClose: () => void; onDone: (note: string) => void }) {
  const owner = useStore((s) => s.pcs).find((p) => p.id === ownerId)
  const [stamp] = useState(pcCommandStamp), [label, setLabel] = useState(''), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  return <Modal title={t('Entra & Esci')} onClose={onClose}>
    <div className="stack">
      <p>{t('Chiedi al GM una via per entrare o uscire da un luogo visibile. Costo: 1 Speranza, disponibile {n}. Le informazioni già ottenute restano in attesa.', { n: owner?.hope ?? 0 })}</p>
      <label className="field">{t('Riferimento dell’informazione (solo GM)')}<input aria-label={t('Riferimento dell’informazione (solo GM)')} value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder={t('Es. ingresso dal tetto')} /></label>
      <small>{t('Facoltativo, massimo 80 caratteri. Usa un titolo per ritrovarla, non la risposta completa. Il riferimento non viene proiettato ed è omesso dalle schede condivisibili o senza note.')}</small>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setProblem('') }} />{t('Confermo luogo visibile, informazione del GM e costo di 1 Speranza')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed || !owner || owner.hope < 1} onClick={() => {
        const changed = pcCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const s = useStore.getState(), fresh = s.pcs.find((p) => p.id === ownerId)
        if (!fresh) return setProblem(t('Personaggio non più disponibile.'))
        const out = resolveHfQuick(fresh, { kind: 'entry-exit', confirmed, label }, undefined, undefined, s.campaign)
        if (!out.pc) return setProblem(out.problem ?? t('Informazione non disponibile.'))
        useStore.setState({ pcs: s.pcs.map((p) => p.id === ownerId ? out.pc! : p) })
        s.addLog('note', out.note!); onDone(out.note!); onClose()
      }}>{t('Conferma presupposti e costo')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>
  </Modal>
}
