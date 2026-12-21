import { useState } from 'react'
import { pcsInPlay } from '../../rules/party.ts'
import { acknowledgeRitualConsequence, emptyRituals, recordRitualPreparation } from '../../rules/rituals.ts'
import { runRitualAction } from '../../store/ritualActions.ts'
import { useStore } from '../../store/useStore.ts'
import { Field, NumberField } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function RitualPreparationControls({ ritualId }: { ritualId: string }) {
  const state = useStore((s) => s.campaign.domainRituals)
  const roll = useStore((s) => s.lastRoll)
  const rite = state?.rites.find((r) => r.id === ritualId)
  const [confirmed, setConfirmed] = useState(false)
  const [eventResolved, setEventResolved] = useState(false)
  const [newThreat, setNewThreat] = useState('')
  const [difficulty, setDifficulty] = useState(rite?.preparationDC ?? 13)
  const [problem, setProblem] = useState('')
  if (!rite || !state?.enabled) return null
  if (rite.consequencePending) return <div className="callout fear stack">
    <b>{t('Evento annunciato: {threat}', { threat: rite.threat })}</b>
    <p>{t('Il Conto esaurito fa accadere l’evento. I progressi del rituale restano acquisiti.')}</p>
    <label><input type="checkbox" checked={eventResolved} onChange={(e) => setEventResolved(e.target.checked)} />{t('Il GM ha risolto l’evento e conferma che il rito può continuare: il progresso resta.')}</label>
    <Field label={t('Nuova minaccia concreta (facoltativa)')}><input value={newThreat} onChange={(e) => setNewThreat(e.target.value)} /></Field>
    <small>{t('Se la scena lo permette, il Conto riparte dal valore iniziale con una nuova conseguenza plausibile. Il campo vuoto conclude soltanto l’evento.')}</small>
    <button disabled={!eventResolved} onClick={() => {
      const issue = runRitualAction((s) => acknowledgeRitualConsequence(s.campaign.domainRituals ?? emptyRituals(), ritualId, eventResolved, newThreat))
      setProblem(issue ?? '')
      if (!issue) { setEventResolved(false); setNewThreat('') }
    }}>{t('Conferma evento e prosegui')}</button>
    {problem && <p role="alert">{problem}</p>}
  </div>
  if (rite.status === 'ready') return <p className="callout">{t('Preparazione conclusa. Il rito non si attiva da solo: serve una nuova azione del celebrante.')}</p>
  if (rite.status !== 'preparing') return null
  return <div className="card stack">
    <b>{t('Registra un’azione preparatoria')}</b>
    <p className="muted">{t('Risolvi un normale tiro d’azione dal comando «Tira dadi», poi registra qui la sua pertinenza. Speranza, Paura ed effetti ordinari sono già applicati.')}</p>
    <NumberField label={t('Difficoltà preparatoria concordata')} value={difficulty} onChange={setDifficulty} min={1} />
    {roll ? <p>{t('Ultimo tiro:')}{' '}<b>{roll.who}</b> · {roll.total} · {roll.kind === 'crit' ? 'critico' : roll.kind === 'hope' ? t('con Speranza') : t('con Paura')}{roll.reaction ? t(' · reazione: non valida') : ''}</p> : <p>{t('Nessun tiro disponibile.')}</p>}
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Il GM conferma: azione pertinente a questo rito, non ancora contata.')}</label>
    <button disabled={!roll || !confirmed} onClick={() => {
      const issue = runRitualAction((s) => s.lastRoll ? recordRitualPreparation(s.campaign.domainRituals ?? emptyRituals(), pcsInPlay(s.pcs, s.campaign), ritualId, s.lastRoll, confirmed, difficulty) : { problem: t('Nessun tiro da registrare.') })
      setProblem(issue ?? '')
      if (!issue) setConfirmed(false)
    }}>{t('Registra preparazione')}</button>
    <small>{t('Critico: 3 progressi. Successo con Speranza: 2. Successo con Paura: 1 e 1 conseguenza. Fallimenti: 0 progressi, 2/3 conseguenze con Speranza/Paura.')}</small>
    {problem && <p role="alert" className="callout fear">{problem}</p>}
  </div>
}
