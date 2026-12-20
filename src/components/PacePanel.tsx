import { useStore } from '../store/useStore.ts'
import { advanceFixed, GM_SLOT, isGmSlot, markActed, moveInOrder, newPace, PACE_MODES, spendToken, syncPace } from '../rules/variants.ts'
import type { CombatPace, PaceMode } from '../types.ts'
import { Pips } from './common.tsx'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'

/** Gettoni azione e iniziative della casa per lo scontro in corso */
export function PacePanel() {
  const combat = useStore((s) => s.combat)
  const pcs = usePcsInPlay()
  const settings = useStore((s) => s.settings)
  const { setPace, addLog } = useStore.getState()
  if (!combat) return null

  const pcIds = pcs.map((p) => p.id)
  const pace = combat.pace ? syncPace(combat.pace, pcIds) : null
  const mode: PaceMode = pace?.mode ?? 'spotlight'
  const nameOf = (id: string) => (isGmSlot(id) ? 'GM' : (pcs.find((p) => p.id === id)?.name ?? '?'))
  const info = PACE_MODES[mode]

  function change(next: PaceMode) {
    if (next === 'spotlight') return setPace(null)
    setPace(newPace(next, pcs.map((p) => ({ id: p.id, name: p.name, agility: p.traits.agility })), settings.actionTokens ?? pace?.tokensPerPc ?? 3))
    addLog('combat', t('Ritmo dello scontro: {label}', { label: PACE_MODES[next].label }))
  }

  function update(next: CombatPace, note?: string) {
    if (next.round !== pace?.round) addLog('combat', t('Giro {round}', { round: next.round }))
    if (note) addLog('combat', note)
    setPace(next)
  }

  return (
    <div className="panel stack tight" aria-label={t('Ritmo dello scontro')}>
      <div className="row between">
        <div className="row tight">
          <b>{t('Ritmo')}</b>
          <select value={mode} onChange={(e) => change(e.target.value as PaceMode)} aria-label={t('Ritmo dello scontro')}>
            {(Object.keys(PACE_MODES) as PaceMode[]).map((id) => (
              <option key={id} value={id}>
                {PACE_MODES[id].label}
                {PACE_MODES[id].source === 'casa' ? t(' (della casa)') : ''}
              </option>
            ))}
          </select>
          {pace && <span className="tag">{t('Giro {round}', { round: pace.round })}</span>}
        </div>
        <small className="muted">{info.source === 'manuale' ? t('Manuale p. {page}', { page: info.page }) : t('Variante della casa')}</small>
      </div>
      <small className="muted">{info.hint}</small>

      {pace?.mode === 'tokens' && (
        <div className="stack tight">
          {pcs.map((pc) => {
            const left = pace.tokens[pc.id] ?? 0
            return (
              <div key={pc.id} className="row between">
                <span>{pc.name}</span>
                <span className="row tight">
                  <Pips max={pace.tokensPerPc} filled={left} kind="hope" round title={t('Gettoni azione rimasti')} />
                  <button className="small" disabled={left <= 0} onClick={() => update(spendToken(pace, pc.id))}>
                    {t('Usa gettone')}
                  </button>
                </span>
              </div>
            )
          })}
          <button className="small ghost" onClick={() => update({ ...pace, round: pace.round + 1, tokens: Object.fromEntries(pcIds.map((id) => [id, pace.tokensPerPc])) })}>
            {t('Ricarica tutti i gettoni')}
          </button>
          <small className="muted">{t('Prima di spendere due gettoni di fila, chiedi se qualcun altro vuole agire.')}</small>
        </div>
      )}

      {(pace?.mode === 'popcorn' || pace?.mode === 'alternating') && (
        <div className="stack tight">
          {pace.mode === 'alternating' && (
            <div className={`callout ${pace.nextSide === 'gm' ? 'fear' : 'hope'}`}>{t('Tocca a:')}{' '}{pace.nextSide === 'gm' ? t('GM (una mossa o un avversario)') : t('un PG che non ha ancora agito')}</div>
          )}
          <div className="row tight">
            {[...pcIds, ...(pace.mode === 'popcorn' ? [GM_SLOT] : [])].map((id) => {
              const done = pace.acted.includes(id)
              return (
                <button key={id} className={`small ${done ? 'ghost' : ''}`} disabled={done} onClick={() => update(markActed(pace, id, pcIds), t('{nameOf} agisce', { nameOf: nameOf(id) }))} title={done ? t('Ha già agito in questo giro') : t('Segna che agisce ora')}>
                  {done && <><Icon name="check" /> </>}
                  {nameOf(id)}
                </button>
              )
            })}
            {pace.mode === 'alternating' && (
              <button className="small fear" disabled={pace.nextSide !== 'gm'} onClick={() => update(markActed(pace, GM_SLOT, pcIds), t('Il GM agisce'))}>
                {t('Il GM ha agito')}
              </button>
            )}
          </div>
          <button className="small ghost" onClick={() => update({ ...pace, acted: [], round: pace.round + 1 })}>
            {t('Nuovo giro')}
          </button>
        </div>
      )}

      {pace?.mode === 'fixed' && (
        <div className="stack tight">
          <ol className="stack tight" style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {pace.order.map((id, i) => (
              <li key={id} className="row between" style={{ fontWeight: i === pace.current ? 700 : 400 }}>
                <span>
                  {i === pace.current && <><Icon name="forward" /> </>}
                  {nameOf(id)}
                </span>
                <span className="row tight">
                  <button className="small ghost" onClick={() => update(moveInOrder(pace, i, -1))} disabled={i === 0} aria-label={t('Sposta {nameOf} prima', { nameOf: nameOf(id) })}>
                    ▲
                  </button>
                  <button className="small ghost" onClick={() => update(moveInOrder(pace, i, 1))} disabled={i === pace.order.length - 1} aria-label={t('Sposta {nameOf} dopo', { nameOf: nameOf(id) })}>
                    ▼
                  </button>
                </span>
              </li>
            ))}
          </ol>
          <div className="row tight">
            <button className="small ghost" onClick={() => update(advanceFixed(pace, -1))}>
              {t('Indietro')}
            </button>
            <button className="small primary" onClick={() => update(advanceFixed(pace, 1))}>
              {t('Avanti')}
            </button>
            <button className="small ghost" onClick={() => update({ ...pace, order: [...pace.order, `${GM_SLOT}-${pace.order.length + 1}`] })} title={t('Un altro turno del GM nell\'ordine')}>
              {t('+ turno GM')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
