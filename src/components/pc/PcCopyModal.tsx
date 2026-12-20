import { useState } from 'react'
import { copyPcsToCampaign } from '../../store/campaignSlots.ts'
import { useStore } from '../../store/useStore.ts'
import type { PC } from '../../types.ts'
import { Modal } from '../common.tsx'
import { notify } from '../ui/dialogStore.ts'
import { t } from '../../i18n/i18n.ts'

/** Copia o sposta un PG in un'altra campagna, senza cambiare quella attiva */
export function PcCopyModal({ pc, onClose, onMoved }: { pc: PC; onClose: () => void; onMoved: () => void }) {
  const campaigns = useStore((s) => s.campaignIndex)
  const activeId = useStore((s) => s.activeCampaignId)
  const others = campaigns.filter((c) => c.id !== activeId)
  const [target, setTarget] = useState(others[0]?.id ?? '')
  const [move, setMove] = useState(false)
  const [busy, setBusy] = useState(false)
  const targetName = others.find((c) => c.id === target)?.name ?? ''

  async function run() {
    setBusy(true)
    try {
      await copyPcsToCampaign([pc], target)
      if (move) {
        const { removePc, addLog } = useStore.getState()
        removePc(pc.id)
        addLog('note', t('{name} spostato nella campagna «{targetName}»', { name: pc.name, targetName }))
        onMoved()
      }
      notify(`${pc.name} ${move ? t('spostato') : t('copiato')} in «${targetName}».`, { kind: 'success' })
      onClose()
    } catch (e) {
      notify(t('Operazione non riuscita: {e}', { e: e instanceof Error ? e.message : String(e) }), { kind: 'error' })
      setBusy(false)
    }
  }

  return (
    <Modal title={t('{name} in un’altra campagna', { name: pc.name })} onClose={onClose}>
      {others.length === 0 ? (
        <p className="muted">{t('Non ci sono altre campagne: creane una dal selettore della campagna in alto.')}</p>
      ) : (
        <div className="stack">
          <label className="field">
            <span>{t('Campagna')}</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {others.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({t('{pcCount} PG)', { pcCount: c.pcCount })}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="radio" name="pc-copy-mode" checked={!move} onChange={() => setMove(false)} />{' '}{t('Copia: il PG resta anche in questa campagna')}
          </label>
          <label>
            <input type="radio" name="pc-copy-mode" checked={move} onChange={() => setMove(true)} />{' '}{t('Sposta: il PG lascia questa campagna')}
          </label>
          <small className="muted">{t('La copia ha una scheda propria: le modifiche successive non passano da una campagna all’altra.')}</small>
          <div className="row">
            <button className="primary" disabled={busy || !target} onClick={() => void run()}>
              {move ? t('Sposta') : t('Copia')}
            </button>
            <button className="ghost" onClick={onClose}>
              {t('Annulla')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
