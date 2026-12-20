import { useState } from 'react'
import type { PC } from '../../types.ts'
import { Modal, Field } from '../common.tsx'
import { applyReanimatedRebirth } from '../../store/reanimatedActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { t } from '../../i18n/i18n.ts'

export default function ReanimatedRebirthDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const [expected] = useState(rollCommandStamp)
  const active = pc.domainCards.filter((card) => card.inLoadout && !card.permanentVault)
  const [keptCardId, setKeptCardId] = useState(active[0]?.id ?? '')
  const [consent, setConsent] = useState(false), [awake, setAwake] = useState(false), [body, setBody] = useState(false)
  const [problem, setProblem] = useState('')
  return <Modal title={t('Risveglio del Rianimato — {name}', { name: pc.name })} onClose={onClose}>
    <div className="stack">
      <p>{t('Questa procedura registra un risveglio già concordato dopo una morte effettiva. La trasformazione diventa Rianimato e la dotazione massima scende a una carta. Le altre carte passano in riserva conservando usi e gettoni.')}</p>
      <p>{t('PF e Stress restano invariati: concorda e applica separatamente gli eventuali recuperi. Ogni mossa dedicata durante un riposo recupera un posto in dotazione, fino a cinque.')}</p>
      {active.length > 0 ? <Field label={t('Carta da conservare in dotazione')}><select value={keptCardId} onChange={(e) => setKeptCardId(e.target.value)}>{active.map((card) => <option key={card.id} value={card.id}>{card.card.name}</option>)}</select></Field> : <small>{t('Nessuna carta attualmente in dotazione. Il posto rimane disponibile.')}</small>}
      <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t('Il giocatore acconsente alla rinascita come Rianimato.')}</label>
      <label><input type="checkbox" checked={awake} onChange={(e) => setAwake(e.target.checked)} />{t('Il GM e il giocatore hanno concordato il risveglio e il momento in cui avviene.')}</label>
      <label><input type="checkbox" checked={body} onChange={(e) => setBody(e.target.checked)} />{t('Confermo un corpo disponibile; nessuna perdita permanente viene annullata.')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row between"><button onClick={onClose}>{t('Annulla')}</button><button className="primary" disabled={!consent || !awake || !body} onClick={() => {
        const error = applyReanimatedRebirth(pc.id, { confirmed: true, consent, awakeConfirmed: awake, bodyAvailableConfirmed: body, keptCardId }, expected)
        if (error) setProblem(error); else onClose()
      }}>{t('Conferma risveglio e dotazione 1')}</button></div>
    </div>
  </Modal>
}
