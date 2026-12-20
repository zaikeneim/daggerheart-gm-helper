import { lazy, Suspense, useState } from 'react'
import { formatTableEntries, parseTableEntries, relationKey, RELATION_LABELS, trackerValue } from '../../rules/campaign.ts'
import { DOOM_THRESHOLD, pcTrackerValue, TRACKER_RULE_HINT } from '../../rules/hopeFear.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { CampaignTracker, RandomTable } from '../../types.ts'
import { Field, Modal, NumberField } from '../common.tsx'
import { confirmDialog } from '../ui/dialogStore.ts'
import { FeastPanel } from './FeastPanel.tsx'
import { MotherboardPanel } from './MotherboardPanel.tsx'
import { ColossusPanel } from './ColossusPanel.tsx'
import { BannersPanel } from './BannersPanel.tsx'
import { BlessedBranchPanel } from './BlessedBranchPanel.tsx'
import { SoulBlightPanel } from './SoulBlightPanel.tsx'
import { DestinyPanel } from './DestinyPanel.tsx'
import { JourneyEncounterPanel } from './JourneyEncounterPanel.tsx'
import { JourneyEchoPanel } from './JourneyEchoPanel.tsx'
import { JourneyGenerationPanel } from './JourneyGenerationPanel.tsx'
import { RitualsPanel } from './RitualsPanel.tsx'
import { RevelationsPanel } from './RevelationsPanel.tsx'
import { isDoomRule } from '../../rules/destiny.ts'
import { TableCard } from './TableCard.tsx'
import { VillainPanel } from './VillainPanel.tsx'
import { Icon } from '../ui/Icon.tsx'
export { TableCard } from './TableCard.tsx'
const EnduranceDialog = lazy(() => import('./EnduranceDialog.tsx'))

export function ToolsPanel() {
  return (
    <div className="stack">
      <FeastPanel />
      <MotherboardPanel />
      <ColossusPanel />
      <BannersPanel />
      <BlessedBranchPanel />
      <SoulBlightPanel />
      <DestinyPanel />
      <JourneyEncounterPanel />
      <JourneyEchoPanel />
      <JourneyGenerationPanel />
      <RitualsPanel />
      <RevelationsPanel />
      <VillainPanel />
      <TrackersSection />
      <div className="grid cols-2">
        <FactionsSection />
        <TablesSection />
      </div>
    </div>
  )
}

// --- Tracciati e segnalini ------------------------------------------------------

function TrackersSection() {
  const trackers = useStore((s) => s.campaign.trackers)
  const destiny = useStore((s) => s.campaign.destiny)
  const pcs = useStore((s) => s.pcs)
  const setCampaign = useStore((s) => s.setCampaign)
  const [editing, setEditing] = useState<CampaignTracker | null>(null)
  const [enduranceId, setEnduranceId] = useState<string | null>(null)
  const update = (id: string, patch: Partial<CampaignTracker>) => setCampaign({ trackers: trackers.map((t) => (t.id === id ? { ...t, ...patch } : t)) })

  /** Nuova casella: la Paura usa il totale precedente, non include la casella appena marcata. */
  function step(t: CampaignTracker, delta: number) {
    if (useStore.getState().campaign.destiny !== undefined && isDoomRule(t.rule)) return
    const value = trackerValue(t, delta)
    update(t.id, { value })
    if (t.rule === 'doom-4' && delta > 0 && value > t.value && t.value > 0) useStore.getState().changeFear(t.value, `${t.name}: ${t.value} ${t.value === 1 ? 'casella già segnata' : 'caselle già segnate'}`)
  }

  return (
    <section className="panel stack">
      <div className="row between">
        <h3>Tracciati e segnalini</h3>
        <button
          className="small primary"
          onClick={() => setEditing({ id: '', name: '', perPc: false, value: 0, pcValues: {}, min: 0, max: null, sessionReset: 'none', note: '' })}
        >
          + Nuovo
        </button>
      </div>
      <small className="muted">Contatori di campagna (es. il potere di un nemico) o segnalini per ogni PG (es. corruzione). I segnalini dei PG compaiono anche nelle loro schede al tavolo.</small>
      {trackers.length === 0 && <p className="muted">Nessun tracciato.</p>}
      {trackers.map((t) => (
        <div key={t.id} className="card">
          <div className="row between">
            <span className="row tight">
              <b>{t.name}</b>
              {t.perPc && <span className="tag">per PG</span>}
              {t.sessionReset === 'clearToFear' && <span className="tag fear">a inizio sessione → Paura</span>}
              {t.sessionReset === 'clear' && <span className="tag">azzerati a inizio sessione</span>}
              {t.rule && t.rule !== 'endurance' && (
                <span className={`tag ${t.rule === 'doom-4' || t.value >= DOOM_THRESHOLD ? 'danger' : ''}`} title={TRACKER_RULE_HINT[t.rule]}>
                  {t.rule === 'doom-4' ? 'Paura a ogni casella' : t.value >= DOOM_THRESHOLD ? 'effetto attivo' : `effetto a ${DOOM_THRESHOLD}`}
                </span>
              )}
            </span>
            <span className="row tight">
              <button className="small ghost" disabled={destiny !== undefined && isDoomRule(t.rule)} onClick={() => setEditing(t)}>
                Modifica
              </button>
              <button className="small ghost" disabled={destiny !== undefined && isDoomRule(t.rule)} onClick={async () => (await confirmDialog({ title: `Eliminare «${t.name}»?`, confirmLabel: 'Elimina', danger: true })) && setCampaign({ trackers: trackers.filter((x) => x.id !== t.id) })} aria-label={`Elimina ${t.name}`}>
                <Icon name="close" />
              </button>
            </span>
          </div>
          {t.note && <small className="muted">{t.note}</small>}
          {destiny !== undefined && isDoomRule(t.rule) ? <p><b>{t.value} caselle</b> · Gestite dalla Traccia del Destino: usa le caselle o una rettifica GM, non un contatore indipendente.</p> : !t.perPc ? (
            <div className="row tight">
              <button className="small" onClick={() => step(t, -1)} aria-label={`${t.name}: −1`}>
                −
              </button>
              <input type="number" aria-label={`Valore di ${t.name}`} value={t.value} onChange={(e) => update(t.id, { value: trackerValue({ ...t, value: 0 }, parseInt(e.target.value, 10) || 0) })} />
              <button className="small" onClick={() => step(t, 1)} aria-label={`${t.name}: +1`}>
                +
              </button>
              {t.max !== null && (
                <>
                  <span className="muted">/ {t.max}</span>
                  <div className="progress grow" style={{ maxWidth: 240 }}>
                    <div style={{ width: `${Math.min(100, (t.value / Math.max(1, t.max)) * 100)}%` }} />
                  </div>
                </>
              )}
            </div>
          ) : pcs.length === 0 ? (
            <small className="muted">Nessun PG.</small>
          ) : (
            <div className="row">
              {pcs.map((pc) => {
                const v = pcTrackerValue(t, pc.id)
                const setV = (n: number) => update(t.id, { pcValues: { ...t.pcValues, [pc.id]: Math.max(t.min, t.max === null ? n : Math.min(t.max, n)) } })
                return (
                  <span key={pc.id} className="tag">
                    {pc.name}
                    <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => setV(v - 1)} aria-label={`${t.name} ${pc.name} meno`}>
                      −
                    </button>
                    <b>{v}</b>
                    {t.max !== null && `/${t.max}`}
                    <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => setV(v + 1)} aria-label={`${t.name} ${pc.name} più`}>
                      +
                    </button>
                  </span>
                )
              })}
              {t.rule === 'endurance' && (
                <button className="small" onClick={() => setEnduranceId(t.id)} title="Scegli il Dado Speranza e conferma i risultati prima di modificare il tavolo">
                  Esagono selvaggio
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {enduranceId && <Suspense fallback={<p role="status">Caricamento Resistenza…</p>}><EnduranceDialog trackerId={enduranceId} onClose={() => setEnduranceId(null)} /></Suspense>}
      {editing && (
        <TrackerModal
          tracker={editing}
          onSave={(t) => {
            setCampaign({ trackers: t.id ? trackers.map((x) => (x.id === t.id ? t : x)) : [...trackers, { ...t, id: uid('trk') }] })
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function TrackerModal({ tracker, onSave, onClose }: { tracker: CampaignTracker; onSave: (t: CampaignTracker) => void; onClose: () => void }) {
  const [t, setT] = useState(tracker)
  const set = (patch: Partial<CampaignTracker>) => setT({ ...t, ...patch })
  return (
    <Modal title={tracker.id ? 'Modifica tracciato' : 'Nuovo tracciato'} onClose={onClose}>
      <div className="fields">
        <Field label="Nome">
          <input autoFocus value={t.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <NumberField label="Minimo" value={t.min} onChange={(n) => set({ min: n })} />
        <NumberField label="Massimo (0 = nessuno)" value={t.max ?? 0} onChange={(n) => set({ max: n > 0 ? n : null })} />
      </div>
      <label>
        <input type="checkbox" checked={t.perPc} onChange={(e) => set({ perPc: e.target.checked })} /> Segnalini separati per ogni PG
      </label>
      {t.perPc && (
        <Field label="All'inizio di una nuova sessione">
          <select value={t.sessionReset} onChange={(e) => set({ sessionReset: e.target.value as CampaignTracker['sessionReset'] })}>
            <option value="none">Restano</option>
            <option value="clear">Si azzerano</option>
            <option value="clearToFear">Si azzerano e il GM guadagna altrettanta Paura</option>
          </select>
        </Field>
      )}
      <Field label="Promemoria (come si usa)">
        <textarea rows={3} value={t.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <div className="row">
        <button className="primary" disabled={!t.name.trim()} onClick={() => onSave(t)}>
          Salva
        </button>
        <button onClick={onClose}>Annulla</button>
      </div>
    </Modal>
  )
}

// --- Fazioni ---------------------------------------------------------------------

function FactionsSection() {
  const factions = useStore((s) => s.campaign.factions)
  const relations = useStore((s) => s.campaign.relations)
  const setCampaign = useStore((s) => s.setCampaign)
  const [name, setName] = useState('')

  function add() {
    if (!name.trim()) return
    setCampaign({ factions: [...factions, { id: uid('fac'), name: name.trim(), note: '' }] })
    setName('')
  }

  function remove(id: string) {
    const rest = Object.fromEntries(Object.entries(relations).filter(([k]) => !k.split('|').includes(id)))
    setCampaign({ factions: factions.filter((f) => f.id !== id), relations: rest })
  }

  return (
    <section className="panel stack">
      <h3>Fazioni e relazioni</h3>
      <small className="muted">Da −3 (nemesi) a +3 (alleati stretti): più la relazione è intensa, più la fazione agirà per o contro l'altra.</small>
      <div className="row tight">
        <input className="grow" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Nome della fazione" />
        <button className="small" onClick={add}>
          Aggiungi
        </button>
      </div>
      {factions.length === 0 ? (
        <p className="muted">Nessuna fazione.</p>
      ) : (
        <>
          <div className="row tight">
            {factions.map((f) => (
              <span key={f.id} className="tag">
                {f.name}
                <button className="small ghost" style={{ padding: '0 0.2rem' }} onClick={async () => (await confirmDialog({ title: `Eliminare ${f.name}?`, confirmLabel: 'Elimina', danger: true })) && remove(f.id)} aria-label={`Rimuovi ${f.name}`}>
                  <Icon name="close" />
                </button>
              </span>
            ))}
          </div>
          {factions.length > 1 && (
            <div className="table-wrap">
              <table className="relations">
                <thead>
                  <tr>
                    <th />
                    {factions.map((f) => (
                      <th key={f.id}>{f.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {factions.map((a, i) => (
                    <tr key={a.id}>
                      <th>{a.name}</th>
                      {factions.map((b, j) => {
                        if (j <= i) return <td key={b.id} className="muted">{j === i ? '—' : ''}</td>
                        const key = relationKey(a.id, b.id)
                        const v = relations[key] ?? 0
                        return (
                          <td key={b.id}>
                            <select
                              value={v}
                              title={RELATION_LABELS[v]}
                              style={{ color: v > 0 ? 'var(--ok)' : v < 0 ? 'var(--danger)' : undefined }}
                              onChange={(e) => setCampaign({ relations: { ...relations, [key]: parseInt(e.target.value, 10) } })}
                            >
                              {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
                                <option key={n} value={n}>
                                  {n > 0 ? `+${n}` : n} {RELATION_LABELS[n]}
                                </option>
                              ))}
                            </select>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// --- Tabelle casuali ---------------------------------------------------------------

function TablesSection() {
  const tables = useStore((s) => s.campaign.tables)
  const setCampaign = useStore((s) => s.setCampaign)
  const [editing, setEditing] = useState<RandomTable | null>(null)

  return (
    <section className="panel stack">
      <div className="row between">
        <h3>Tabelle casuali</h3>
        <button className="small primary" onClick={() => setEditing({ id: '', name: '', die: 6, entries: [], afterRest: false, note: '' })}>
          + Nuova
        </button>
      </div>
      {tables.length === 0 && <p className="muted">Nessuna tabella. Utili per incontri casuali, meteo, voci di taverna, eventi durante i riposi.</p>}
      {tables.map((t) => (
        <TableCard key={t.id} table={t} onEdit={() => setEditing(t)} onDelete={async () => (await confirmDialog({ title: `Eliminare «${t.name}»?`, confirmLabel: 'Elimina', danger: true })) && setCampaign({ tables: tables.filter((x) => x.id !== t.id) })} />
      ))}
      {editing && (
        <TableModal
          table={editing}
          onSave={(t) => {
            setCampaign({ tables: t.id ? tables.map((x) => (x.id === t.id ? t : x)) : [...tables, { ...t, id: uid('tab') }] })
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function TableModal({ table, onSave, onClose }: { table: RandomTable; onSave: (t: RandomTable) => void; onClose: () => void }) {
  const [t, setT] = useState(table)
  const [text, setText] = useState(formatTableEntries(table.entries))
  const entries = parseTableEntries(text)
  const covered = new Set(entries.flatMap((e) => Array.from({ length: e.to - e.from + 1 }, (_, i) => e.from + i)))
  const missing = Array.from({ length: t.die }, (_, i) => i + 1).filter((n) => !covered.has(n))
  return (
    <Modal title={table.id ? 'Modifica tabella' : 'Nuova tabella'} onClose={onClose} wide>
      <div className="fields">
        <Field label="Nome">
          <input autoFocus value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
        </Field>
        <Field label="Dado">
          <select value={t.die} onChange={(e) => setT({ ...t, die: parseInt(e.target.value, 10) })}>
            {[4, 6, 8, 10, 12, 20, 100].map((d) => (
              <option key={d} value={d}>
                d{d}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Voci, una per riga: '1-2: testo'. Effetti automatici tra parentesi: [+1 Paura], [+1 Speranza a ogni PG]">
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'1-3: Pioggia battente\n4-5: Nebbia fitta [+1 Paura]\n6: Cielo limpido [+1 Speranza a ogni PG]'} />
      </Field>
      {missing.length > 0 && entries.length > 0 && <small className="tag warn">Risultati senza voce: {missing.join(', ')}</small>}
      <label>
        <input type="checkbox" checked={t.afterRest} onChange={(e) => setT({ ...t, afterRest: e.target.checked })} /> Proponi il tiro alla fine dei riposi
      </label>
      <Field label="Promemoria">
        <input value={t.note} onChange={(e) => setT({ ...t, note: e.target.value })} />
      </Field>
      <div className="row">
        <button className="primary" disabled={!t.name.trim() || entries.length === 0} onClick={() => onSave({ ...t, entries })}>
          Salva
        </button>
        <button onClick={onClose}>Annulla</button>
      </div>
    </Modal>
  )
}
