import { useState } from 'react'
import { dieLabel } from '../../rules/npcs.ts'
import type { CampaignNpc, NpcFeature } from '../../types.ts'
import { triggerNpcFeature } from './npcActions.ts'
import { t } from '../../i18n/i18n.ts'

/** Caratteristica di un PNG al tavolo: innesco, effetto e dado d'uso */
export function NpcFeatureCard({ npc, feature, readOnly }: { npc: CampaignNpc; feature: NpcFeature; readOnly?: boolean }) {
  const [last, setLast] = useState('')
  const exhausted = feature.dieMax !== null && (feature.die ?? 0) <= 0
  return (
    <div className="stack tight" style={{ opacity: exhausted ? 0.6 : 1 }}>
      <div className="row between">
        <b>{feature.name || t('Caratteristica senza nome')}</b>
        <span className="row tight">
          <span className={`tag ${exhausted ? 'warn' : ''}`} title={t('Dado d’uso: cala a ogni attivazione')}>
            {dieLabel(feature)}
          </span>
          {!readOnly && (
            <button className="small" disabled={exhausted} onClick={() => setLast(triggerNpcFeature(npc.id, feature.id))}>
              {t('Attiva')}
            </button>
          )}
        </span>
      </div>
      {feature.choice && (
        <small>
          <b>{t('Scelta:')}</b> {feature.choice}
        </small>
      )}
      <small>
        <b>{t('Innesco:')}</b> {feature.trigger || '—'}
      </small>
      <small>
        <b>{t('Effetto:')}</b> {feature.effect || '—'}
      </small>
      {last && <small className="generated">{last}</small>}
    </div>
  )
}
