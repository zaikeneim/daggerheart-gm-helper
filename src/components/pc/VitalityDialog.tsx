import { useState } from 'react'
import { VITALITY_LABEL, type VitalityBenefit } from '../../rules/coreDomainCards.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function VitalityDialog({ pcId, cardId, onClose }: { pcId: string; cardId: string; onClose: () => void }) {
  const [benefits, setBenefits] = useState<VitalityBenefit[]>([]), [confirmed, setConfirmed] = useState(false), [alreadyApplied, setAlreadyApplied] = useState(false), [problem, setProblem] = useState('')
  return <Modal title={t('Vitalità · due benefici permanenti')} onClose={onClose}>
    <div className="stack"><p>{t('Scegli due benefici diversi. La conferma applica i valori e ritira la carta nello stesso passaggio; la provenienza resta negli export e nelle copie pulite.')}</p>
      {(Object.keys(VITALITY_LABEL) as VitalityBenefit[]).map((benefit) => <label key={benefit}><input type="checkbox" checked={benefits.includes(benefit)} onChange={(e) => { setBenefits(e.target.checked ? [...benefits, benefit] : benefits.filter((b) => b !== benefit)); setConfirmed(false); setProblem('') }} />{VITALITY_LABEL[benefit]}</label>)}
      <label><input type="checkbox" checked={alreadyApplied} onChange={(e) => { setAlreadyApplied(e.target.checked); setConfirmed(false) }} />{t('Ho già applicato questi benefici manualmente: registra solo la provenienza e il ritiro')}</label>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo i due benefici e il ritiro permanente di Vitalità')}</label>
      {problem && <p role="alert">{problem}</p>}
      <button className="primary" disabled={!confirmed || benefits.length !== 2} onClick={() => { const issue = useStore.getState().actPcCard(pcId, { kind: 'vitality', cardId, benefits, confirmed, alreadyApplied }); if (issue) setProblem(issue); else onClose() }}>{t('Acquisisci benefici e ritira Vitalità')}</button>
    </div>
  </Modal>
}
