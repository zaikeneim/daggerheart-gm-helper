import { useState } from 'react'
import { sectionTitles, trackerValue } from '../../rules/campaign.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { RichText } from '../RichText.tsx'
import { TableCard } from './TableCard.tsx'
import { isDoomRule } from '../../rules/destiny.ts'

/** Riquadro compatto della campagna per la dashboard al tavolo */
export function CampaignSummary({ onOpen }: { onOpen: () => void }) {
  const campaign = useStore((s) => s.campaign)
  const setCampaign = useStore((s) => s.setCampaign)
  const [principles, setPrinciples] = useState(false)
  const frame = campaign.frame
  const campaignTrackers = campaign.trackers.filter((t) => !t.perPc)
  const gmPrinciples = sectionTitles(frame?.sections.gmPrinciples)
  const sz = campaign.sessionZero

  if (!frame && campaignTrackers.length === 0 && campaign.tables.length === 0 && sz.lines.length === 0 && sz.veils.length === 0) return null

  const bump = (id: string, delta: number) => {
    const fresh = useStore.getState(), tracker = fresh.campaign.trackers.find((t) => t.id === id)
    if (!tracker || fresh.campaign.destiny !== undefined && isDoomRule(tracker.rule)) return
    const value = trackerValue(tracker, delta)
    setCampaign({ trackers: fresh.campaign.trackers.map((t) => t.id === id ? { ...t, value } : t) })
    if (tracker.rule === 'doom-4' && delta > 0 && value > tracker.value && tracker.value > 0) fresh.changeFear(tracker.value, `${tracker.name}: caselle già marcate`)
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
              Principi del GM
            </button>
          )}
          <button className="small ghost" onClick={onOpen}>
            Apri la campagna
          </button>
        </span>
      </div>
      {frame && (
        <div className="row tight">
          {frame.toneFeel.slice(0, 5).map((t) => (
            <span key={t} className="tag hope wrap">
              {t}
            </span>
          ))}
          {frame.themes.slice(0, 4).map((t) => (
            <span key={t} className="tag fear wrap">
              {t}
            </span>
          ))}
        </div>
      )}
      {gmPrinciples.length > 0 && <small className="muted">Ricorda: {gmPrinciples.join(' · ')}</small>}
      {(sz.lines.length > 0 || sz.veils.length > 0) && (
        <small>
          {sz.lines.length > 0 && (
            <>
              <b>Linee:</b> {sz.lines.join(', ')}{' '}
            </>
          )}
          {sz.veils.length > 0 && (
            <>
              <b>Veli:</b> {sz.veils.join(', ')}
            </>
          )}
        </small>
      )}
      {campaignTrackers.length > 0 && (
        <div className="row">
          {campaignTrackers.map((t) => (
            <span key={t.id} className="tag" title={t.note}>
              {t.name}
              <button className="small ghost" disabled={campaign.destiny !== undefined && isDoomRule(t.rule)} style={{ padding: '0 0.3rem' }} onClick={() => bump(t.id, -1)} aria-label={`${t.name} meno`}>
                −
              </button>
              <b>{t.value}</b>
              {t.max !== null && `/${t.max}`}
              <button className="small ghost" disabled={campaign.destiny !== undefined && isDoomRule(t.rule)} style={{ padding: '0 0.3rem' }} onClick={() => bump(t.id, 1)} aria-label={`${t.name} più`}>
                +
              </button>
            </span>
          ))}
        </div>
      )}
      {campaign.tables.length > 0 && (
        <details>
          <summary>Tabelle casuali ({campaign.tables.length})</summary>
          <div className="stack tight">
            {campaign.tables.map((t) => (
              <TableCard key={t.id} table={t} />
            ))}
          </div>
        </details>
      )}
      {principles && frame?.sections.gmPrinciples && (
        <Modal title={`Principi del GM — ${frame.name}`} onClose={() => setPrinciples(false)} wide>
          <RichText text={frame.sections.gmPrinciples} />
        </Modal>
      )}
    </section>
  )
}
