import { useState } from 'react'
import type { DualityResult } from '../../rules/dice.ts'
import { outcomeOf } from '../../rules/dice.ts'
import { resolveDreadVoice, type DreadVoiceContext, type DreadVoiceReport } from '../../rules/dreadVoice.ts'
import { resolveDreadTerror, type DreadTerrorContext, type DreadTerrorReport } from '../../rules/dreadTerror.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { outcomeLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

export interface VoiceControlDialogProps { kind?: 'voice'; context: DreadVoiceContext & { roll: DualityResult }; rollStamp: number; courageGain: number; onResolved: (roll: DualityResult) => void; onClose: () => void }
interface TerrorControlDialogProps extends Omit<VoiceControlDialogProps, 'kind' | 'context'> { kind: 'terror'; context: DreadTerrorContext & { roll: DualityResult } }

export default function DreadControlSpellDialog(props: VoiceControlDialogProps | TerrorControlDialogProps) {
  const { context, rollStamp, courageGain, onResolved, onClose } = props
  const terror = props.kind === 'terror', spell = terror ? t('Terrorizzare') : t('Voce del Terrore')
  const combat = useStore((s) => s.combat)
  const target = combat?.id === context.combatId ? combat.adversaries.find((a) => a.id === context.targetId) : undefined
  const [stamp] = useState(rollCommandStamp), [confirmed, setConfirmed] = useState(false), [successConfirmed, setSuccessConfirmed] = useState(false), [problem, setProblem] = useState(''), [report, setReport] = useState<DreadVoiceReport | DreadTerrorReport | null>(null)
  const [tableStress, setTableStress] = useState(false), [stressDie, setStressDie] = useState<number | ''>(''), [push, setPush] = useState(false)
  const validStressDie = stressDie !== '' && Number.isSafeInteger(stressDie) && stressDie >= 1 && stressDie <= 4
  return <Modal title={t('{spell} · conseguenza', { spell })} onClose={onClose}>
    {report ? <div className="stack">
      <p role="status">{report.targetLabel}: {'stressRoll' in report ? t('d4 Stress = {stressRoll}; ', { stressRoll: report.stressRoll }) : ''}{t('Stress forzato risolto')}{report.hp ? t(', {hp} PF da traboccamento', { hp: report.hp }) : ''}{'vulnerable' in report ? report.vulnerable ? t('; Vulnerabile temporaneo aggiunto come causa distinta.') : '.' : t('; Trattenuto temporaneo aggiunto come causa distinta.')}</p>
      {'pushed' in report && report.pushed && <p>{t('Allontana il bersaglio di una categoria di distanza dall’incantatore. Il GM risolve lo spostamento al tavolo.')}</p>}
      <p>{terror ? t('Il GM decide quando termina l’eventuale causa temporanea di Vulnerabile.') : t('Il GM decide quando termina questa causa di Trattenuto.')}{' '}{t('Le condizioni manuali e le altre fonti restano indipendenti.')}</p>
      <button onClick={onClose}>{t('Chiudi')}</button>
    </div> : <div className="stack">
      <p>{t('Bersaglio fissato al tiro:')}{' '}<b>{target?.label ?? t('non più disponibile nello scontro')}</b>.</p>
      <p>{terror ? t('Distanza entro Ravvicinata confermata prima del Tiro Incantesimo. Il successo di Terrorizzare applica 1d4 Stress forzati; con Paura aggiunge Vulnerabile temporaneo. Puoi allontanare il bersaglio di una categoria di distanza, con spostamento risolto dal GM al tavolo.') : t('Creatura visibile confermata prima del Tiro Incantesimo. Il successo di Voce del Terrore applica insieme uno Stress forzato e Trattenuto temporaneo.')}{' '}{t('Attivazione gratuita; nessun danno ordinario o nuovo premio di Dualità.')}</p>
      {courageGain > 0 && <p>{t('Il successo revoca anche la Speranza ottenuta confermando il fallimento con Coraggio.')}</p>}
      {terror && <>
        <label><input type="checkbox" checked={tableStress} onChange={(e) => { setTableStress(e.target.checked); setStressDie(''); setConfirmed(false); setProblem('') }} />{t('Stress tirato al tavolo (d4)')}</label>
        {tableStress && <label className="field">{t('Risultato Stress di Terrorizzare (d4)')}<input aria-label={t('Risultato Stress di Terrorizzare (d4)')} type="number" min={1} max={4} step={1} value={stressDie} onChange={(e) => { setStressDie(e.target.value === '' ? '' : Number(e.target.value)); setConfirmed(false); setProblem('') }} /></label>}
        <label><input type="checkbox" checked={push} onChange={(e) => { setPush(e.target.checked); setConfirmed(false); setProblem('') }} />{t('Allontana il bersaglio di una categoria di distanza')}</label>
      </>}
      {context.roll.success === undefined && !context.roll.crit && <label><input type="checkbox" checked={successConfirmed} onChange={(e) => setSuccessConfirmed(e.target.checked)} />{terror ? t('Confermo che Terrorizzare senza Difficoltà sia riuscito') : t('Confermo che Voce del Terrore senza Difficoltà sia riuscita')}</label>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo {spell} sul bersaglio fissato ed effetti non ancora applicati', { spell })}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!target || !confirmed || (context.roll.success === undefined && !context.roll.crit && !successConfirmed) || (terror && tableStress && !validStressDie)} onClick={() => {
        if (report) return
        const changed = rollCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const state = useStore.getState(), current = state.lastRoll
        if (!current || current.ts !== rollStamp) return setProblem(t('Questo non è più l’ultimo tiro: nessun effetto applicato.'))
        const owner = state.pcs.find((p) => p.id === context.actorId)
        if (!Number.isSafeInteger(courageGain) || courageGain < 0 || courageGain > 1 || (courageGain > 0 && (!owner || !Number.isSafeInteger(owner.hope) || owner.hope < courageGain))) return setProblem(t('Speranza insufficiente per revocare il premio del fallimento di Coraggio: verifica al tavolo.'))
        const out = props.kind === 'terror' ? { ...resolveDreadTerror(state.pcs, pcsInPlay(state.pcs, state.campaign), state.combat, props.context, { confirmed, successConfirmed, push, ...(tableStress ? { stressDie: stressDie === '' ? 0 : stressDie } : {}) }), kind: 'terror' as const } : { ...resolveDreadVoice(state.pcs, pcsInPlay(state.pcs, state.campaign), state.combat, props.context, { confirmed, successConfirmed }), kind: 'voice' as const }
        if (!out.pcs || !out.combat || !out.report) return setProblem(out.problem ?? t('{spell} non più disponibile.', { spell }))
        const roll: DualityResult = { ...context.roll, success: true, outcome: outcomeOf(true, context.roll.withHope, context.roll.crit) }
        const pcs = out.pcs.map((p) => p.id === context.actorId && courageGain ? { ...p, hope: p.hope - courageGain } : p)
        useStore.setState({ pcs, combat: out.combat, lastRoll: { ...current, label: outcomeLabel(roll.outcome!) } })
        const consequence = out.kind === 'terror' ? t('d4 Stress = {stressRoll}{vulnerable}{pushed}', { stressRoll: out.report.stressRoll, vulnerable: out.report.vulnerable ? t('; Vulnerabile temporaneo') : '', pushed: out.report.pushed ? t('; allontanamento di una categoria affidato al GM') : '' }) : t('1 Stress forzato e Trattenuto temporaneo')
        state.addLog('note', t('{spell}: {targetLabel}, {consequence}{hp}{courageGain}; nessun danno ordinario o nuovo tiro.', { spell, targetLabel: out.report.targetLabel, consequence, hp: out.report.hp ? t(' con {hp} PF da traboccamento', { hp: out.report.hp }) : '', courageGain: courageGain ? t('; revocata la Speranza del fallimento di Coraggio') : '' }))
        setReport(out.report); onResolved(roll)
      }}>{terror ? t('Applica Stress e conseguenze di Terrorizzare') : t('Applica Stress e Trattenuto')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
