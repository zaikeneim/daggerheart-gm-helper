import { useState } from 'react'
import type { Condition, EffectExpiry, EnvironmentTemplate } from '../../types.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { applyEnvironmentAction, environmentCommandStamp } from '../../store/environmentActions.ts'
import { EXPIRY_LABEL } from '../../rules/effects.ts'
import { Field, Modal, NumberField } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function EnvironmentActionDialog({ environment, featureIndex, onClose }: { environment: EnvironmentTemplate; featureIndex: number; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), countdowns = useStore((s) => s.countdowns), adversaries = useStore((s) => s.adversaries)
  const combat = useStore((s) => s.combat)
  const [expected] = useState(environmentCommandStamp)
  const [source] = useState(() => JSON.stringify(environment))
  const [countdownId, setCountdownId] = useState(''), [ticks, setTicks] = useState(1)
  const [pcId, setPcId] = useState(''), [name, setName] = useState(t('Effetto ambientale'))
  const [condition, setCondition] = useState<Condition | ''>(''), [modifier, setModifier] = useState(''), [amount, setAmount] = useState(0)
  const [expires, setExpires] = useState<EffectExpiry>('scene'), [templateId, setTemplateId] = useState('')
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const feature = environment.features[featureIndex]
  const submit = async () => {
    if (busy) return
    if (source !== JSON.stringify(environment)) return setProblem(t('La caratteristica è cambiata. Riapri la procedura.'))
    if (pcId && !condition && (!modifier || amount === 0)) return setProblem(t('Scegli una condizione o un modificatore non nullo per l’effetto.'))
    setBusy(true)
    const error = await applyEnvironmentAction({ environmentId: environment.id, featureIndex, confirmed, links: {
      ...(countdownId ? { countdown: { id: countdownId, ticks } } : {}),
      ...(pcId ? { effect: { pcId, effect: { id: uid('effect'), name: name.trim(), source: environment.name.slice(0, 120), expires, conditions: condition ? [condition] : [], ...(modifier ? { modifiers: { [modifier]: amount } } : {}) } } } : {}),
      ...(templateId ? { adversary: { templateId, instanceId: uid('adv') } } : {}),
    } }, expected, environment)
    setBusy(false)
    if (error) setProblem(error)
    else onClose()
  }
  return <Modal title={t('Mossa ambientale: {n}', { n: feature?.name ?? 'Caratteristica rimossa' })} onClose={onClose} wide>
    <div className="stack">
      <p>{feature?.text}</p>
      <p>{t('Costo:')}{' '}<b>{t('{n} Paura', { n: feature?.fearCost ?? 0 })}</b>{t('. Seleziona soltanto le conseguenze previste dalla caratteristica. Geometria e innesco sono confermati dal GM.')}</p>
      <Field label={t('Conto collegato')}><select value={countdownId} onChange={(e) => setCountdownId(e.target.value)}><option value="">{t('Nessun conto')}</option>{countdowns.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.current})</option>)}</select></Field>
      {countdownId && <NumberField label={t('Avanzamento del conto')} value={ticks} onChange={setTicks} min={-100} max={100} />}
      <Field label={t('Destinatario dell’effetto')}><select value={pcId} onChange={(e) => setPcId(e.target.value)}><option value="">{t('Nessun effetto')}</option>{pcs.map((pc) => <option key={pc.id} value={pc.id}>{pc.name}</option>)}</select></Field>
      {pcId && <div className="stack tight">
        <Field label={t('Nome dell’effetto')}><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('Condizione ambientale')}><select value={condition} onChange={(e) => setCondition(e.target.value as Condition | '')}><option value="">{t('Nessuna condizione')}</option><option value="vulnerable">{t('Vulnerabile')}</option><option value="restrained">{t('Trattenuto')}</option><option value="hidden">{t('Nascosto')}</option></select></Field>
        <Field label={t('Modificatore ambientale')}><select value={modifier} onChange={(e) => setModifier(e.target.value)}><option value="">{t('Nessun modificatore')}</option><option value="evasion">{t('Evasione')}</option><option value="attack">{t('Attacco')}</option><option value="damage">{t('Danni')}</option><option value="major">{t('Soglia Maggiore')}</option><option value="severe">{t('Soglia Grave')}</option><option value="armorScore">{t('Punteggio Armatura')}</option><option value="proficiency">{t('Competenza')}</option></select></Field>
        {modifier && <NumberField label={t('Valore del modificatore')} value={amount} onChange={setAmount} min={-20} max={20} />}
        <Field label={t('Durata dell’effetto')}><select value={expires} onChange={(e) => setExpires(e.target.value as EffectExpiry)}>{Object.entries(EXPIRY_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      </div>}
      <Field label={t('Avversario collegato da aggiungere')}><select value={templateId} onChange={(e) => setTemplateId(e.target.value)} disabled={!combat}><option value="">{t('Nessun avversario')}</option>{adversaries.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      {!combat && <small className="muted">{t('Avvia uno scontro per aggiungere un avversario.')}</small>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{' '}{t('Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row between"><button onClick={onClose} disabled={busy}>{t('Annulla')}</button><button className="primary" disabled={!confirmed || busy} onClick={() => void submit()}>{t('Applica mossa e costo insieme')}</button></div>
    </div>
  </Modal>
}
