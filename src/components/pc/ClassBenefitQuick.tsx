import { useState } from 'react'
import type { PC } from '../../types.ts'
import { availableClassBenefits, BENEFIT_NAMES, prepareClassBenefit, type ClassBenefit } from '../../rules/classBenefits.ts'
import { useStore, uid } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function ClassBenefitQuick({ pc }: { pc: PC }) {
  const kinds = availableClassBenefits(pc), [open, setOpen] = useState(false), [kind, setKind] = useState<ClassBenefit>(kinds[0] ?? 'reprisal')
  const [item, setItem] = useState(''), [enemy, setEnemy] = useState(''), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const combat = useStore((s) => s.combat)
  if (!kinds.length) return null
  return <><button className="small" onClick={() => setOpen(true)}>{t('Contatti e benefici preparati…')}</button>{open && <Modal title={t('Benefici preparati · {name}', { name: pc.name })} onClose={() => setOpen(false)}>
    <label className="field"><span>{t('Beneficio da preparare')}</span><select aria-label={t('Beneficio da preparare')} value={kind} onChange={(e) => { setKind(e.target.value as ClassBenefit); setConfirmed(false); setProblem('') }}>{kinds.map((k) => <option key={k} value={k}>{BENEFIT_NAMES[k]}</option>)}</select></label>
    <p className="muted">{t('I contatti condividono 1 uso per sessione, 3 a Maestria. Eloquente condivide l’uso con Aiuto e riposo. I benefici in attesa si consumano al momento pertinente, non cambiando pagina.')}</p>
    {kind.endsWith('-item') && <label className="field">{t('Oggetto comune concordato')}<input value={item} onChange={(e) => setItem(e.target.value)} /></label>}
    {(kind === 'nemesis' || kind === 'reprisal') && <label className="field"><span>{t('Avversario del beneficio')}</span><select aria-label={t('Avversario del beneficio')} value={enemy} onChange={(e) => setEnemy(e.target.value)}><option value="">{t('Scegli…')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>}
    <p>{kind === 'reprisal' ? t('Conferma che questo avversario ha appena danneggiato un alleato in Mischia: +1 Competenza solo al prossimo attacco riuscito contro di lui.') : kind === 'nemesis' ? t('2 Speranze: consente di scambiare i Dualità contro questo nemico prima delle risorse del tiro, fino al riposo.') : kind === 'contact-conversation' ? t('Conferma il contatto durante una conversazione: d20 Speranza sul tiro di Presenza pertinente.') : t('Scegli il contatto o l’oggetto con il GM. Nessuna voce del manuale viene inventata o aggiunta automaticamente.')}</p>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo contesto e beneficio non già applicato')}</label>
    {problem && <p role="alert">{problem}</p>}
    <button className="primary" disabled={!confirmed} onClick={() => { const s = useStore.getState(), fresh = s.pcs.find((p) => p.id === pc.id); if (!fresh) return; const r = prepareClassBenefit(fresh, kind, confirmed, item, enemy, s.combat, uid('benefit')); if (!r.pc) return setProblem(r.problem ?? t('Beneficio non disponibile')); s.updatePc(pc.id, r.pc); s.addLog('note', r.note!); setOpen(false) }}>{t('Prepara beneficio e paga')}</button>
  </Modal>}</>
}
