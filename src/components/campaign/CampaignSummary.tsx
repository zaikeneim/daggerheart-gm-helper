import { useState } from 'react'
import { sectionTitles, trackerValue } from '../../rules/campaign.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { RichText } from '../RichText.tsx'
import { TableCard } from './TableCard.tsx'
import { isDoomRule } from '../../rules/destiny.ts'
import { t } from '../../i18n/i18n.ts'

/** Riquadro compatto della campagna per la dashboard al tavolo */
export function CampaignSummary({ onOpen }: { onOpen: () => void }) {
  const campaign = useStore((s) => s.campaign)
  const setCampaign = useStore((s) => s.setCampaign)
  const [principles, setPrinciples] = useState(false)
  const frame = campaign.frame
  const campaignTrackers = campaign.trackers.filter((item) => !item.perPc)
  const gmPrinciples = sectionTitles(frame?.sections.gmPrinciples)
  const sz = campaign.sessionZero

  if (!frame && campaignTrackers.length === 0 && campaign.tables.length === 0 && sz.lines.length === 0 && sz.veils.length === 0) return null

  const bump = (id: string, delta: number) => {
    const fresh = useStore.getState(), tracker = fresh.campaign.trackers.find((item) => item.id === id)
    if (!tracker || fresh.campaign.destiny !== undefined && isDoomRule(tracker.rule)) return
    const value = trackerValue(tracker, delta)
    setCampaign({ trackers: fresh.campaign.trackers.map((item) => item.id === id ? { ...item, value } : item) })
    if (tracker.rule === 'doom-4' && delta > 0 && value > tracker.value && tracker.value > 0) fresh.changeFear(tracker.value, t('{name}: caselle già marcate', { name: tracker.name }))
  }

  return (
    <section className="panel stack">
      <div className="row between">
        <h3>
          {campaign.name}
          {frame && <small className="muted"> · {frame.name}</small>}
        </h3>
        <span className="row tight">
          {frame?.sections.gmPrinciples && (
            <button className="small" onClick={() => setPrinciples(true)}>
              {t('Principi del GM')}
            </button>
          )}
          <button className="small ghost" onClick={onOpen}>
            {t('Apri la campagna')}
          </button>
        </span>
      </div>
      {frame && (
        <div className="row tight">
          {frame.toneFeel.slice(0, 5).map((item) => (
            <span key={item} className="tag hope wrap">
              {item}
            </span>
          ))}
          {frame.themes.slice(0, 4).map((item) => (
            <span key={item} className="tag fear wrap">
              {item}
            </span>
          ))}
        </div>
      )}
      {gmPrinciples.length > 0 && <small className="muted">{t('Ricorda: {join}', { join: gmPrinciples.join(' · ') })}</small>}
      {(sz.lines.length > 0 || sz.veils.length > 0) && (
        <small>
          {sz.lines.length > 0 && (
            <>
              <b>{t('Linee:')}</b> {sz.lines.join(', ')}{' '}
            </>
          )}
          {sz.veils.length > 0 && (
            <>
              <b>{t('Veli:')}</b> {sz.veils.join(', ')}
            </>
          )}
        </small>
      )}
      {campaignTrackers.length > 0 && (
        <div className="row">
          {campaignTrackers.map((item) => (
            <span key={item.id} className="tag" title={item.note}>
              {item.name}
              <button className="small ghost" disabled={campaign.destiny !== undefined && isDoomRule(item.rule)} style={{ padding: '0 0.3rem' }} onClick={() => bump(item.id, -1)} aria-label={t('{name} meno', { name: item.name })}>
                −
              </button>
              <b>{item.value}</b>
              {item.max !== null && t('/{max}', { max: item.max })}
              <button className="small ghost" disabled={campaign.destiny !== undefined && isDoomRule(item.rule)} style={{ padding: '0 0.3rem' }} onClick={() => bump(item.id, 1)} aria-label={t('{name} più', { name: item.name })}>
                +
              </button>
            </span>
          ))}
        </div>
      )}
      {campaign.tables.length > 0 && (
        <details>
          <summary>{t('Tabelle casuali ({tablesCount})', { tablesCount: campaign.tables.length })}</summary>
          <div className="stack tight">
            {campaign.tables.map((item) => (
              <TableCard key={item.id} table={item} />
            ))}
          </div>
        </details>
      )}
      {principles && frame?.sections.gmPrinciples && (
        <Modal title={t('Principi del GM — {name}', { name: frame.name })} onClose={() => setPrinciples(false)} wide>
          <RichText text={frame.sections.gmPrinciples} />
        </Modal>
      )}
    </section>
  )
}
