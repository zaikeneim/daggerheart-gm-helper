import { useState } from 'react'
import { TRAITS } from '../rules/constants.ts'
import { requestDetails, requestTitle } from '../rules/rollRequest.ts'
import { useStore } from '../store/useStore.ts'
import type { RollRequest, TraitKey } from '../types.ts'
import { Field } from './common.tsx'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { publishPlayerRequest, withdrawPlayerRequest } from '../store/playerRequestActions.ts'
import { t } from '../i18n/i18n.ts'
import { traitLabel } from '../i18n/labels.ts'

/** Il GM chiede un tiro: compare a tutta pagina sullo schermo giocatori finché il tiro non arriva */
export function RollRequestForm({ initialPcId = '', readOnly = false, onPublished }: { initialPcId?: string; readOnly?: boolean; onPublished?: (request: RollRequest) => void } = {}) {
  const pcs = usePcsInPlay()
  const request = useStore((s) => s.playerScreen.rollRequest)
  const [campaignId] = useState(() => useStore.getState().activeCampaignId)
  const [problem, setProblem] = useState('')
  const [pcId, setPcId] = useState<string>(initialPcId)
  const [trait, setTrait] = useState<TraitKey | ''>('agility')
  const [reason, setReason] = useState('')
  const [advantage, setAdvantage] = useState<RollRequest['advantage']>('none')
  const [difficulty, setDifficulty] = useState<number | ''>(12)
  const [showDifficulty, setShowDifficulty] = useState(true)
  const [reaction, setReaction] = useState(false)

  const send = () => {
    const result = publishPlayerRequest({
      pcId: pcId || null,
      trait: trait || null,
      reason: reason.trim(),
      advantage,
      difficulty: difficulty === '' ? null : difficulty,
      showDifficulty,
      reaction,
    }, { campaignId, requestId: request?.id ?? null })
    setProblem(result.problem ?? '')
    if (result.request) onPublished?.(result.request)
  }

  return (
    <section className="stack tight">
      <h3>{t('Richiesta di tiro')}</h3>
      {problem && <p role="alert">{problem}</p>}
      {request ? (
        <div className="callout row between">
          <span>
            <b>{requestTitle(request)}</b> · {request.pcName ?? t('tutto il gruppo')}
            {requestDetails(request).length > 0 && ` · ${requestDetails(request).join(' · ')}`}
            {!request.pcName && request.rolled.length > 0 && t(' · hanno tirato: {names}', { names: request.rolled.join(', ') })}
          </span>
          <button className="small" onClick={() => setProblem(withdrawPlayerRequest({ campaignId, requestId: request.id }) ?? '')}>
            {t('Ritira')}
          </button>
        </div>
      ) : (
        <small className="muted">{t('Compare a tutta pagina sullo schermo giocatori e sparisce quando il tiro arriva dal pannello dei dadi (per il gruppo, quando hanno tirato tutti).')}</small>
      )}
      <div hidden={readOnly}>
      <div className="fields">
        <Field label={t('Chi tira')}>
          <select value={pcId} onChange={(e) => setPcId(e.target.value)}>
            <option value="">{t('Tutto il gruppo')}</option>
            {pcs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Tratto')}>
          <select value={trait} onChange={(e) => setTrait(e.target.value as TraitKey | '')}>
            <option value="">{t('A scelta')}</option>
            {TRAITS.map((trait) => (
              <option key={trait.key} value={trait.key}>
                {traitLabel(trait.key)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Vantaggio')}>
          <select value={advantage} onChange={(e) => setAdvantage(e.target.value as RollRequest['advantage'])}>
            <option value="none">{t('Nessuno')}</option>
            <option value="advantage">{t('Vantaggio')}</option>
            <option value="disadvantage">{t('Svantaggio')}</option>
          </select>
        </Field>
        <Field label={t('Difficoltà')}>
          <input type="number" min={1} max={40} value={difficulty} onChange={(e) => setDifficulty(e.target.value === '' ? '' : Number(e.target.value))} />
        </Field>
      </div>
      <Field label={t('Che cosa (facoltativo)')}>
        <input value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} placeholder={t('Saltare il crepaccio prima che crolli')} />
      </Field>
      <div className="row tight">
        <label>
          <input type="checkbox" checked={showDifficulty} onChange={(e) => setShowDifficulty(e.target.checked)} /> {t('Mostra la Difficoltà')}
        </label>
        <label>
          <input type="checkbox" checked={reaction} onChange={(e) => setReaction(e.target.checked)} /> {t('Tiro di reazione')}
        </label>
      </div>
      <div className="row">
        <button className="primary" onClick={send} disabled={!pcs.length}>
          {request ? t('Sostituisci la richiesta') : t('Mostra la richiesta')}
        </button>
      </div>
      </div>
    </section>
  )
}
