import { useMemo } from 'react'
import type { SessionSnapshot } from '../../types.ts'
import { diffSnapshots, snapshotAdventures } from '../../rules/snapshot.ts'
import { SessionStatsView } from '../SessionStatsView.tsx'
import { CONDITIONS } from '../../rules/constants.ts'
import { goldLabel } from '../../rules/equipment.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'

export function SnapshotView({
  snapshot,
  prevSnapshot,
  onClear,
}: {
  snapshot: SessionSnapshot
  prevSnapshot?: SessionSnapshot
  onClear?: () => void
}) {
  const diff = useMemo(
    () => (prevSnapshot ? diffSnapshots(prevSnapshot, snapshot) : undefined),
    [prevSnapshot, snapshot],
  )

  const handleClear = async () => {
    if (
      await confirmDialog({
        title: 'Rimuovere l’istantanea di questa sessione?',
        message: 'Livelli, PF, Paura e tracciati salvati in questa istantanea non si potranno recuperare.',
        confirmLabel: 'Rimuovi',
        danger: true,
      })
    ) {
      onClear?.()
    }
  }

  const removedPcs = diff?.pcs.filter((p) => p.status === 'removed') ?? []
  const removedCds = diff?.countdowns.filter((c) => c.status === 'removed') ?? []
  const removedTrk = diff?.trackers.filter((t) => t.status === 'removed') ?? []
  const adventures = snapshotAdventures(snapshot)
  const legacyAdventure = snapshot.adventure
  const previous = legacyAdventure && prevSnapshot
    ? snapshotAdventures(prevSnapshot).find((adventure) => adventure.adventureId === legacyAdventure.adventureId)
    : undefined
  const playedScenes = snapshot.playedScenes ?? (previous && legacyAdventure
    ? legacyAdventure.playedScenes.filter((scene) => !previous.playedSceneIds.includes(scene.id)).map((scene) => scene.title ?? scene.id)
    : [])

  return (
    <div
      className="stack tight"
      style={{
        borderLeft: '3px solid var(--accent, #6366f1)',
        paddingLeft: '0.8rem',
        marginTop: '0.4rem',
      }}
    >
      <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div className="stack tight">
          <div className="row tight" style={{ alignItems: 'center' }}>
            <b style={{ color: 'var(--accent, #6366f1)' }}><Icon name="camera" /> Stato del tavolo a fine sessione</b>
            <span className="tag" title="Visibile unicamente al GM, mai condiviso con i giocatori">
              <Icon name="lock" /> Solo GM
            </span>
          </div>
          <small className="muted">
            Registrato il {new Date(snapshot.takenAt).toLocaleString('it-IT')}
            {diff?.hasPrev && ' • Confronto con la sessione precedente'}
          </small>
        </div>

        {onClear && (
          <button
            type="button"
            className="small ghost"
            onClick={handleClear}
            title="Rimuovi definitivamente questa istantanea"
          >
            <Icon name="trash" /> Rimuovi istantanea
          </button>
        )}
      </div>

      <div
        className="stack"
        style={{
          background: 'var(--bg-2)',
          padding: '0.7rem 0.9rem',
          borderRadius: 'var(--radius)',
          gap: '0.8rem',
        }}
      >
        {/* Paura */}
        {adventures.length > 0 && (
          <div className="stack tight">
            <b>Avventure alla chiusura</b>
            {adventures.map((a) => (
              <div key={a.adventureId}>
                <b>{a.title}</b>{a.status === 'active' ? ' · In corso' : a.status === 'done' ? ' · Conclusa' : ' · Preparata'}
                {a.currentSceneId && <div>Scena corrente: {a.currentSceneTitle ?? a.currentSceneId}</div>}
                <div>Scene segnate come giocate ({a.playedSceneIds.length}): {a.playedSceneIds.length ? a.playedSceneIds.map((id) => a.playedSceneTitles?.[id] ?? id).join(', ') : 'nessuna'}</div>
              </div>
            ))}
          </div>
        )}
        {playedScenes.length > 0 && (
          <div><b>Scene giocate in questa sessione</b><ul>{playedScenes.map((title, i) => <li key={i}>{title}</li>)}</ul></div>
        )}
        <div className="row tight" style={{ alignItems: 'baseline', gap: '0.6rem' }}>
          <b>Paura:</b>
          <span style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--fear, #f87171)' }}>
            {snapshot.fear}
          </span>
          {diff?.fearDiff && (
            <small className="muted">
              {`(${diff.fearDiff.from} → ${diff.fearDiff.to})`}
            </small>
          )}
        </div>

        {/* Tabella PG */}
        {snapshot.pcs.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Personaggio</th>
                  <th>Livello</th>
                  <th>PF</th>
                  <th>Stress</th>
                  <th>Speranza</th>
                  <th>Oro</th>
                  <th>Condizioni</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.pcs.map((pc) => {
                  const pcDiff = diff?.pcs.find((p) => p.id === pc.id)
                  return (
                    <tr key={pc.id}>
                      <td>
                        <div className="row tight" style={{ alignItems: 'center' }}>
                          <b>{pc.name}</b>
                          {pc.dead && (
                            <span className="tag" style={{ color: 'var(--fear, #f87171)', borderColor: 'var(--fear, #f87171)' }}>
                              Morto
                            </span>
                          )}
                          {!pc.dead && pc.unconscious && (
                            <span className="tag" style={{ color: '#fbbf24', borderColor: '#fbbf24' }}>
                              Incosciente
                            </span>
                          )}
                          {pcDiff?.status === 'added' && (
                            <span className="tag" style={{ color: '#34d399', borderColor: '#34d399' }}>
                              Nuovo
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span>{`Liv. ${pc.level}`}</span>
                        {pcDiff?.levelDiff !== undefined && pcDiff.levelDiff > 0 && (
                          <small style={{ color: '#34d399', marginLeft: '0.3rem', fontWeight: 600 }}>
                            {`(+${pcDiff.levelDiff})`}
                          </small>
                        )}
                      </td>
                      <td>
                        <span>{`${pc.hpMarked}/${pc.hpMax}`}</span>
                        {pcDiff?.hpDiff !== undefined && (
                          <small className="muted" style={{ marginLeft: '0.3rem' }}>
                            {`(${pcDiff.hpDiff > 0 ? `+${pcDiff.hpDiff}` : pcDiff.hpDiff})`}
                          </small>
                        )}
                      </td>
                      <td>
                        <span>{`${pc.stressMarked}/${pc.stressMax}`}</span>
                        {pcDiff?.stressDiff !== undefined && (
                          <small className="muted" style={{ marginLeft: '0.3rem' }}>
                            {`(${pcDiff.stressDiff > 0 ? `+${pcDiff.stressDiff}` : pcDiff.stressDiff})`}
                          </small>
                        )}
                      </td>
                      <td>
                        <span>{pc.hope}</span>
                        {pcDiff?.hopeDiff !== undefined && (
                          <small className="muted" style={{ marginLeft: '0.3rem' }}>
                            {`(${pcDiff.hopeDiff > 0 ? `+${pcDiff.hopeDiff}` : pcDiff.hopeDiff})`}
                          </small>
                        )}
                      </td>
                      <td>
                        <span title={goldLabel(pc.gold)}>
                          {`${pc.gold.handfuls}m${pc.gold.bags > 0 ? ` • ${pc.gold.bags}b` : ''}${pc.gold.chests > 0 ? ` • ${pc.gold.chests}f` : ''}`}
                        </span>
                        {pcDiff?.goldDiff !== undefined && (
                          <small className="muted" style={{ marginLeft: '0.3rem' }}>
                            {`(${pcDiff.goldDiff > 0 ? `+${pcDiff.goldDiff}` : pcDiff.goldDiff}m)`}
                          </small>
                        )}
                      </td>
                      <td>
                        {pc.conditions.length > 0 ? (
                          <div className="row tight" style={{ flexWrap: 'wrap', gap: '0.2rem' }}>
                            {pc.conditions.map((c) => (
                              <span key={c} className="tag" style={{ fontSize: 'var(--fs-xs)' }}>
                                {CONDITIONS.find((co) => co.key === c)?.name ?? c}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                        {pcDiff?.conditionsAdded && pcDiff.conditionsAdded.length > 0 && (
                          <div style={{ color: '#f87171', fontSize: 'var(--fs-xs)', marginTop: '0.1rem' }}>
                            {`+${pcDiff.conditionsAdded.map((c) => CONDITIONS.find((co) => co.key === c)?.name ?? c).join(', ')}`}
                          </div>
                        )}
                        {pcDiff?.conditionsRemoved && pcDiff.conditionsRemoved.length > 0 && (
                          <div style={{ color: '#34d399', fontSize: 'var(--fs-xs)', marginTop: '0.1rem' }}>
                            {`-${pcDiff.conditionsRemoved.map((c) => CONDITIONS.find((co) => co.key === c)?.name ?? c).join(', ')}`}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <small className="muted">Nessun personaggio registrato nell'istantanea.</small>
        )}

        {removedPcs.length > 0 && (
          <small className="muted">
            {`Personaggi assenti rispetto alla sessione precedente: ${removedPcs.map((p) => p.name).join(', ')}`}
          </small>
        )}

        {/* Conti alla rovescia */}
        {(snapshot.countdowns.length > 0 || removedCds.length > 0) && (
          <div className="stack tight">
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Conti alla rovescia</span>
            <div className="row tight" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
              {snapshot.countdowns.map((cd) => {
                const cdDiff = diff?.countdowns.find((c) => c.id === cd.id)
                return (
                  <div
                    key={cd.id}
                    style={{
                      background: 'var(--panel-2, var(--bg-1))',
                      padding: '0.3rem 0.6rem',
                      borderRadius: 'var(--radius)',
                      fontSize: '0.85rem',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <span>
                      {`${cd.name}: `}<b>{`${cd.current}/${cd.start}`}</b>
                    </span>
                    {cdDiff?.status === 'changed' && (
                      <small className="muted">{` (${cdDiff.from} → ${cdDiff.to})`}</small>
                    )}
                    {cdDiff?.status === 'added' && (
                      <small style={{ color: '#34d399', fontWeight: 600 }}> (Nuovo)</small>
                    )}
                  </div>
                )
              })}
              {removedCds.map((cd) => (
                <div
                  key={cd.id}
                  className="muted"
                  style={{
                    background: 'var(--panel-2, var(--bg-1))',
                    padding: '0.3rem 0.6rem',
                    borderRadius: 'var(--radius)',
                    fontSize: '0.85rem',
                    border: '1px dashed var(--line)',
                  }}
                >
                  <s>{cd.name}</s> (Concluso/Rimosso)
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tracciati della campagna */}
        {(snapshot.trackers.length > 0 || removedTrk.length > 0) && (
          <div className="stack tight">
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Tracciati di campagna</span>
            <div className="row tight" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
              {snapshot.trackers.map((tr) => {
                const trDiff = diff?.trackers.find((t) => t.id === tr.id)
                return (
                  <div
                    key={tr.id}
                    style={{
                      background: 'var(--panel-2, var(--bg-1))',
                      padding: '0.3rem 0.6rem',
                      borderRadius: 'var(--radius)',
                      fontSize: '0.85rem',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <span>
                      {`${tr.name}: `}<b>{tr.value}</b>
                    </span>
                    {trDiff?.status === 'changed' && (
                      <small className="muted">{` (${trDiff.from} → ${trDiff.to})`}</small>
                    )}
                    {trDiff?.status === 'added' && (
                      <small style={{ color: '#34d399', fontWeight: 600 }}> (Nuovo)</small>
                    )}
                  </div>
                )
              })}
              {removedTrk.map((tr) => (
                <div
                  key={tr.id}
                  className="muted"
                  style={{
                    background: 'var(--panel-2, var(--bg-1))',
                    padding: '0.3rem 0.6rem',
                    borderRadius: 'var(--radius)',
                    fontSize: '0.85rem',
                    border: '1px dashed var(--line)',
                  }}
                >
                  <s>{tr.name}</s> (Rimosso)
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {snapshot.stats && (
        <details className="stack tight">
          <summary>Statistiche della sessione</summary>
          <SessionStatsView stats={snapshot.stats} />
        </details>
      )}
    </div>
  )
}
