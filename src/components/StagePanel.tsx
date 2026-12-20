import { useState } from 'react'
import { BATTLE_SENSES, HIT_LABEL, SCENE_ELEMENTS, SCENE_SETTINGS, type HitKind, type SceneSetting } from '../data/theater.ts'
import { RANGES } from '../rules/constants.ts'
import { addZone, distanceBetween, isEngaged, moveTo, newStage, rangeKey, removeZone, setDistance, stageSummary, syncStage, toggleAirborne } from '../rules/stage.ts'
import { rangeWithGrid } from '../rules/variants.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { CombatStage, RangeBand } from '../types.ts'
import { copyText, pick } from '../utils.ts'
import { QuestionsPanel } from './QuestionsPanel.tsx'
import { describeHit } from '../rules/describe.ts'
import { confirmDialog } from './ui/dialogStore.ts'
import { Icon } from './ui/Icon.tsx'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { rangeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

export function StagePanel() {
  const combat = useStore((s) => s.combat)
  const pcs = usePcsInPlay()
  const grid = useStore((s) => !!s.settings.gridRanges)
  const { setStage, addLog } = useStore.getState()
  const [selected, setSelected] = useState<string | null>(null)
  const [setting, setSetting] = useState<SceneSetting>('interno')
  const [line, setLine] = useState('')
  const [readAloud, setReadAloud] = useState(false)
  if (!combat) return null

  const livePcs = pcs.filter((p) => !p.dead)
  const liveAdv = combat.adversaries.filter((a) => !a.defeated)
  const pcIds = livePcs.map((p) => p.id)
  const advIds = liveAdv.map((a) => a.id)

  if (!combat.stage) {
    return (
      <div className="panel row between">
        <span>
          <b>{t('Teatro della mente')}</b> <small className="muted">{t('— zone narrative al posto della mappa: chi è dove, chi è in mischia, cosa c’è intorno.')}</small>
        </span>
        <button onClick={() => setStage(newStage(pcIds, advIds, () => uid('zone')))}>{t('Apri le zone')}</button>
      </div>
    )
  }

  const stage = syncStage(combat.stage, pcIds, advIds)
  const focusId = selected && stage.where[selected] ? selected : pcIds[0] ?? advIds[0]
  const nameOf = (id: string) => livePcs.find((p) => p.id === id)?.name || liveAdv.find((a) => a.id === id)?.label || '?'
  const isPc = (id: string) => pcIds.includes(id)
  const save = (next: CombatStage) => setStage(next)
  const summary = stageSummary(stage, nameOf)

  return (
    <div className="panel stack tight">
      <div className="row between">
        <b>{t('Teatro della mente')}</b>
        <span className="row tight">
          <button className="small ghost" onClick={() => setReadAloud(!readAloud)}>
            {readAloud ? t('Nascondi riepilogo') : t('Chi è dove')}
          </button>
          <button className="small ghost" onClick={() => save(addZone(stage, uid('zone')))}>
            {t('+ Zona')}
          </button>
          <button className="small ghost" onClick={async () => (await confirmDialog({ title: t('Chiudere le zone di questo scontro?'), confirmLabel: t('Chiudi le zone') })) && setStage(null)}>
            {t('Chiudi')}
          </button>
        </span>
      </div>
      <small className="muted">{t('Seleziona un partecipante per vedere e assegnare la sua distanza dagli altri. Le zone suggeriscono la distanza iniziale; una distanza assegnata prevale finché quel partecipante non cambia zona.')}</small>
      {readAloud && (
        <div className="callout stack tight">
          {summary.map((l) => (
            <span key={l}>{l}</span>
          ))}
          <button className="small ghost" onClick={() => copyText(summary.join('\n'))}>
            {t('Copia')}
          </button>
        </div>
      )}
      <div className="stage">
        {stage.zones.map((z) => {
          const here = Object.keys(stage.where).filter((id) => stage.where[id] === z.id)
          return (
            <div key={z.id} className="stage-zone">
              <div className="row between stage-zone-heading">
                <input className="stage-name" value={z.name} aria-label={t('Nome della zona')} onChange={(e) => save({ ...stage, zones: stage.zones.map((x) => (x.id === z.id ? { ...x, name: e.target.value } : x)) })} />
                {selected && stage.where[selected] !== z.id && (
                  <button className="small ghost" onClick={() => {
                    save(moveTo(stage, selected, z.id))
                    addLog('combat', t('{nameOf} si sposta: {name}', { nameOf: nameOf(selected), name: z.name }))
                  }}>{t('Sposta qui')}</button>
                )}
              </div>
              <div className="row tight">
                <input
                  value={z.feature}
                  placeholder={t('Terreno, riparo, pericolo…')}
                  aria-label={t('Elemento di scena in {name}', { name: z.name })}
                  style={{ flex: 1, minWidth: 0 }}
                  onChange={(e) => save({ ...stage, zones: stage.zones.map((x) => (x.id === z.id ? { ...x, feature: e.target.value } : x)) })}
                />
                <button className="small ghost" title={t('Suggerisci un elemento di scena')} aria-label={t('Suggerisci un elemento di scena')} onClick={() => save({ ...stage, zones: stage.zones.map((x) => (x.id === z.id ? { ...x, feature: pick(SCENE_ELEMENTS[setting]) } : x)) })}>
                  <Icon name="dice" />
                </button>
                {here.length === 0 && stage.zones.length > 1 && (
                  <button className="small ghost" aria-label={t('Elimina {name}', { name: z.name })} onClick={() => save(removeZone(stage, z.id))}>
                    <Icon name="close" />
                  </button>
                )}
              </div>
              <div className="stack tight">
                {here.map((id) => {
                  const partners = stage.engaged.filter(([a, b]) => a === id || b === id).map(([a, b]) => (a === id ? b : a))
                  const dist = focusId && focusId !== id ? distanceBetween(stage, focusId, id) : null
                  return (
                    <button
                      key={id}
                      className={`small stage-chip ${isPc(id) ? 'hope' : 'fear'} ${focusId === id ? 'active' : ''}`}
                      aria-pressed={focusId === id}
                      onClick={() => setSelected(id)}
                      title={partners.length ? t('In mischia con {join}', { join: partners.map(nameOf).join(', ') }) : undefined}
                    >
                      {nameOf(id)}
                      {stage.airborne?.includes(id) && t(' · In volo')}
                      {partners.length > 0 && <Icon name="session-encounter" label={t('In mischia')} />}
                      {dist && <small> · {rangeWithGrid(rangeLabel(dist), dist, grid)}</small>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {focusId && (
        <section className="stage-distances" aria-label={t('Distanze individuali')}>
          <div className="row between">
            <div className="stack tight">
              <h3>{t('Distanze da {nameOf}', { nameOf: nameOf(focusId) })}</h3>
              <small className="muted">{t('La distanza è tra due partecipanti, quindi vale in entrambi i versi. «Da zone» ripristina il calcolo automatico.')}</small>
            </div>
            {advIds.includes(focusId) && <button className={`small stage-flight ${stage.airborne?.includes(focusId) ? 'active' : 'ghost'}`} aria-pressed={stage.airborne?.includes(focusId) ?? false} onClick={() => save(toggleAirborne(stage, focusId))}>{stage.airborne?.includes(focusId) ? t('In volo') : t('A terra')}{' '}{t('· cambia')}</button>}
          </div>
          <div className="stage-distance-list">
            {[...livePcs.map((p) => p.id), ...liveAdv.map((a) => a.id)].filter((id) => id !== focusId).map((id) => {
              const assigned = stage.ranges?.[rangeKey(focusId, id)]
              const engaged = isEngaged(stage, focusId, id)
              const byZone = distanceBetween({ ...stage, engaged: [], ranges: {} }, focusId, id)
              return (
                <div className="stage-distance-row" key={id}>
                  <span className="stage-distance-name">{nameOf(id)} {engaged && <small className="muted">{t('· in mischia')}</small>}</span>
                  <label className="stage-distance-control">
                    <span className="sr-only">{t('Distanza tra {nameOf}', { nameOf: nameOf(focusId) })} e {nameOf(id)}</span>
                    <select value={engaged ? 'Melee' : assigned ?? ''} onChange={(e) => {
                      const next = e.target.value as RangeBand | ''
                      save(setDistance(stage, focusId, id, next || null))
                      addLog('combat', `${nameOf(focusId)} e ${nameOf(id)}: ${next ? rangeLabel(next) : t('distanza dalle zone')}`)
                    }}>
                      <option value="">{t('Da zone ({rangeLabel}', { rangeLabel: rangeLabel(byZone) })})</option>
                      {RANGES.map((r) => <option key={r.en} value={r.en}>{r.name}</option>)}
                    </select>
                  </label>
                  {advIds.includes(id) && <button className={`small stage-flight ${stage.airborne?.includes(id) ? 'active' : 'ghost'}`} aria-pressed={stage.airborne?.includes(id) ?? false} aria-label={`${nameOf(id)}: ${stage.airborne?.includes(id) ? t('in volo, porta a terra') : t('a terra, metti in volo')}`} onClick={() => save(toggleAirborne(stage, id))}>{stage.airborne?.includes(id) ? t('In volo') : t('A terra')}</button>}
                </div>
              )
            })}
          </div>
        </section>
      )}

      <details className="stage-narration">
        <summary>{t('Spunti e descrizioni dello scontro')}</summary>
        <div className="row tight">
        <select value={setting} onChange={(e) => setSetting(e.target.value as SceneSetting)} aria-label={t('Tipo di luogo per gli elementi di scena')}>
          {SCENE_SETTINGS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        {(Object.keys(HIT_LABEL) as HitKind[]).map((k) => (
          <button key={k} className="small ghost" onClick={() => setLine(describeHit(k, selected ? nameOf(selected) : t('l’attaccante'), t('il bersaglio')))}>
            {HIT_LABEL[k]}
          </button>
        ))}
        <button className="small ghost" onClick={() => setLine(t('Intorno: {pick}.', { pick: pick(BATTLE_SENSES) }))}>
          {t('Sensi')}
        </button>
        </div>
        {line && <p className="generated">{line}</p>}
      </details>
      <details>
        <summary>{t('Domande per descrivere la scena')}</summary>
        <QuestionsPanel defaultMoment="scontro" compact />
      </details>
    </div>
  )
}
