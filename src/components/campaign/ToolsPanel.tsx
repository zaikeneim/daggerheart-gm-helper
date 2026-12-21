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
import { t } from '../../i18n/i18n.ts'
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
  const update = (id: string, patch: Partial<CampaignTracker>) => setCampaign({ trackers: trackers.map((item) => (item.id === id ? { ...item, ...patch } : item)) })

  /** Nuova casella: la Paura usa il totale precedente, non include la casella appena marcata. */
  function step(item: CampaignTracker, delta: number) {
    if (useStore.getState().campaign.destiny !== undefined && isDoomRule(item.rule)) return
    const value = trackerValue(item, delta)
    update(item.id, { value })
    if (item.rule === 'doom-4' && delta > 0 && value > item.value && item.value > 0) useStore.getState().changeFear(item.value, `${item.name}: ${item.value} ${item.value === 1 ? t('casella già segnata') : t('caselle già segnate')}`)
  }

  return (
    <section className="panel stack">
      <div className="row between">
        <h3>{t('Tracciati e segnalini')}</h3>
        <button
          className="small primary"
          onClick={() => setEditing({ id: '', name: '', perPc: false, value: 0, pcValues: {}, min: 0, max: null, sessionReset: 'none', note: '' })}
        >
          {t('+ Nuovo')}
        </button>
      </div>
      <small className="muted">{t('Contatori di campagna (es. il potere di un nemico) o segnalini per ogni PG (es. corruzione). I segnalini dei PG compaiono anche nelle loro schede al tavolo.')}</small>
      {trackers.length === 0 && <p className="muted">{t('Nessun tracciato.')}</p>}
      {trackers.map((item) => (
        <div key={item.id} className="card">
          <div className="row between">
            <span className="row tight">
              <b>{item.name}</b>
              {item.perPc && <span className="tag">{t('per PG')}</span>}
              {item.sessionReset === 'clearToFear' && <span className="tag fear">{t('a inizio sessione → Paura')}</span>}
              {item.sessionReset === 'clear' && <span className="tag">{t('azzerati a inizio sessione')}</span>}
              {item.rule && item.rule !== 'endurance' && (
                <span className={`tag ${item.rule === 'doom-4' || item.value >= DOOM_THRESHOLD ? 'danger' : ''}`} title={TRACKER_RULE_HINT[item.rule]}>
                  {item.rule === 'doom-4' ? t('Paura a ogni casella') : item.value >= DOOM_THRESHOLD ? t('effetto attivo') : t('effetto a {DOOM_THRESHOLD}', { DOOM_THRESHOLD })}
                </span>
              )}
            </span>
            <span className="row tight">
              <button className="small ghost" disabled={destiny !== undefined && isDoomRule(item.rule)} onClick={() => setEditing(item)}>
                {t('Modifica')}
              </button>
              <button className="small ghost" disabled={destiny !== undefined && isDoomRule(item.rule)} onClick={async () => (await confirmDialog({ title: t('Eliminare «{name}»?', { name: item.name }), confirmLabel: t('Elimina'), danger: true })) && setCampaign({ trackers: trackers.filter((x) => x.id !== item.id) })} aria-label={t('Elimina {name}', { name: item.name })}>
                <Icon name="close" />
              </button>
            </span>
          </div>
          {item.note && <small className="muted">{item.note}</small>}
          {destiny !== undefined && isDoomRule(item.rule) ? <p><b>{t('{value} caselle', { value: item.value })}</b>{' '}{t('· Gestite dalla Traccia del Destino: usa le caselle o una rettifica GM, non un contatore indipendente.')}</p> : !item.perPc ? (
            <div className="row tight">
              <button className="small" onClick={() => step(item, -1)} aria-label={t('{name}: −1', { name: item.name })}>
                −
              </button>
              <input type="number" aria-label={t('Valore di {name}', { name: item.name })} value={item.value} onChange={(e) => update(item.id, { value: trackerValue({ ...item, value: 0 }, parseInt(e.target.value, 10) || 0) })} />
              <button className="small" onClick={() => step(item, 1)} aria-label={t('{name}: +1', { name: item.name })}>
                +
              </button>
              {item.max !== null && (
                <>
                  <span className="muted">/ {item.max}</span>
                  <div className="progress grow" style={{ maxWidth: 240 }}>
                    <div style={{ width: `${Math.min(100, (item.value / Math.max(1, item.max)) * 100)}%` }} />
                  </div>
                </>
              )}
            </div>
          ) : pcs.length === 0 ? (
            <small className="muted">{t('Nessun PG.')}</small>
          ) : (
            <div className="row">
              {pcs.map((pc) => {
                const v = pcTrackerValue(item, pc.id)
                const setV = (n: number) => update(item.id, { pcValues: { ...item.pcValues, [pc.id]: Math.max(item.min, item.max === null ? n : Math.min(item.max, n)) } })
                return (
                  <span key={pc.id} className="tag">
                    {pc.name}
                    <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => setV(v - 1)} aria-label={t('{name} {name2} meno', { name: item.name, name2: pc.name })}>
                      −
                    </button>
                    <b>{v}</b>
                    {item.max !== null && t('/{max}', { max: item.max })}
                    <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => setV(v + 1)} aria-label={t('{name} {name2} più', { name: item.name, name2: pc.name })}>
                      +
                    </button>
                  </span>
                )
              })}
              {item.rule === 'endurance' && (
                <button className="small" onClick={() => setEnduranceId(item.id)} title={t('Scegli il Dado Speranza e conferma i risultati prima di modificare il tavolo')}>
                  {t('Esagono selvaggio')}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {enduranceId && <Suspense fallback={<p role="status">{t('Caricamento Resistenza…')}</p>}><EnduranceDialog trackerId={enduranceId} onClose={() => setEnduranceId(null)} /></Suspense>}
      {editing && (
        <TrackerModal
          tracker={editing}
          onSave={(item) => {
            setCampaign({ trackers: item.id ? trackers.map((x) => (x.id === item.id ? item : x)) : [...trackers, { ...item, id: uid('trk') }] })
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function TrackerModal({ tracker, onSave, onClose }: { tracker: CampaignTracker; onSave: (item: CampaignTracker) => void; onClose: () => void }) {
  const [item, setT] = useState(tracker)
  const set = (patch: Partial<CampaignTracker>) => setT({ ...item, ...patch })
  return (
    <Modal title={tracker.id ? t('Modifica tracciato') : t('Nuovo tracciato')} onClose={onClose}>
      <div className="fields">
        <Field label={t('Nome')}>
          <input autoFocus value={item.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <NumberField label={t('Minimo')} value={item.min} onChange={(n) => set({ min: n })} />
        <NumberField label={t('Massimo (0 = nessuno)')} value={item.max ?? 0} onChange={(n) => set({ max: n > 0 ? n : null })} />
      </div>
      <label>
        <input type="checkbox" checked={item.perPc} onChange={(e) => set({ perPc: e.target.checked })} />{' '}{t('Segnalini separati per ogni PG')}
      </label>
      {item.perPc && (
        <Field label={t('All\'inizio di una nuova sessione')}>
          <select value={item.sessionReset} onChange={(e) => set({ sessionReset: e.target.value as CampaignTracker['sessionReset'] })}>
            <option value="none">{t('Restano')}</option>
            <option value="clear">{t('Si azzerano')}</option>
            <option value="clearToFear">{t('Si azzerano e il GM guadagna altrettanta Paura')}</option>
          </select>
        </Field>
      )}
      <Field label={t('Promemoria (come si usa)')}>
        <textarea rows={3} value={item.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <div className="row">
        <button className="primary" disabled={!item.name.trim()} onClick={() => onSave(item)}>
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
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
      <h3>{t('Fazioni e relazioni')}</h3>
      <small className="muted">{t('Da −3 (nemesi) a +3 (alleati stretti): più la relazione è intensa, più la fazione agirà per o contro l\'altra.')}</small>
      <div className="row tight">
        <input className="grow" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={t('Nome della fazione')} />
        <button className="small" onClick={add}>
          {t('Aggiungi')}
        </button>
      </div>
      {factions.length === 0 ? (
        <p className="muted">{t('Nessuna fazione.')}</p>
      ) : (
        <>
          <div className="row tight">
            {factions.map((f) => (
              <span key={f.id} className="tag">
                {f.name}
                <button className="small ghost" style={{ padding: '0 0.2rem' }} onClick={async () => (await confirmDialog({ title: t('Eliminare {name}?', { name: f.name }), confirmLabel: t('Elimina'), danger: true })) && remove(f.id)} aria-label={t('Rimuovi {name}', { name: f.name })}>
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
        <h3>{t('Tabelle casuali')}</h3>
        <button className="small primary" onClick={() => setEditing({ id: '', name: '', die: 6, entries: [], afterRest: false, note: '' })}>
          {t('+ Nuova')}
        </button>
      </div>
      {tables.length === 0 && <p className="muted">{t('Nessuna tabella. Utili per incontri casuali, meteo, voci di taverna, eventi durante i riposi.')}</p>}
      {tables.map((item) => (
        <TableCard key={item.id} table={item} onEdit={() => setEditing(item)} onDelete={async () => (await confirmDialog({ title: t('Eliminare «{name}»?', { name: item.name }), confirmLabel: t('Elimina'), danger: true })) && setCampaign({ tables: tables.filter((x) => x.id !== item.id) })} />
      ))}
      {editing && (
        <TableModal
          table={editing}
          onSave={(item) => {
            setCampaign({ tables: item.id ? tables.map((x) => (x.id === item.id ? item : x)) : [...tables, { ...item, id: uid('tab') }] })
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function TableModal({ table, onSave, onClose }: { table: RandomTable; onSave: (item: RandomTable) => void; onClose: () => void }) {
  const [item, setT] = useState(table)
  const [text, setText] = useState(formatTableEntries(table.entries))
  const entries = parseTableEntries(text)
  const covered = new Set(entries.flatMap((e) => Array.from({ length: e.to - e.from + 1 }, (_, i) => e.from + i)))
  const missing = Array.from({ length: item.die }, (_, i) => i + 1).filter((n) => !covered.has(n))
  return (
    <Modal title={table.id ? t('Modifica tabella') : t('Nuova tabella')} onClose={onClose} wide>
      <div className="fields">
        <Field label={t('Nome')}>
          <input autoFocus value={item.name} onChange={(e) => setT({ ...item, name: e.target.value })} />
        </Field>
        <Field label={t('Dado')}>
          <select value={item.die} onChange={(e) => setT({ ...item, die: parseInt(e.target.value, 10) })}>
            {[4, 6, 8, 10, 12, 20, 100].map((d) => (
              <option key={d} value={d}>
                d{d}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t('Voci, una per riga: \'1-2: testo\'. Effetti automatici tra parentesi: [+1 Paura], [+1 Speranza a ogni PG]')}>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('1-3: Pioggia battente\n4-5: Nebbia fitta [+1 Paura]\n6: Cielo limpido [+1 Speranza a ogni PG]')} />
      </Field>
      {missing.length > 0 && entries.length > 0 && <small className="tag warn">{t('Risultati senza voce: {join}', { join: missing.join(', ') })}</small>}
      <label>
        <input type="checkbox" checked={item.afterRest} onChange={(e) => setT({ ...item, afterRest: e.target.checked })} />{' '}{t('Proponi il tiro alla fine dei riposi')}
      </label>
      <Field label={t('Promemoria')}>
        <input value={item.note} onChange={(e) => setT({ ...item, note: e.target.value })} />
      </Field>
      <div className="row">
        <button className="primary" disabled={!item.name.trim() || entries.length === 0} onClick={() => onSave({ ...item, entries })}>
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}
