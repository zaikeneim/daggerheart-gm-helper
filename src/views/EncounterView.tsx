import { useMemo, useState } from 'react'
import { Empty, Field, NumberField } from '../components/common.tsx'
import { ADVERSARY_TYPE_INFO, ADVERSARY_TYPES, tierOfLevel } from '../rules/constants.ts'
import { ADJUSTMENTS, computeBudget, entryCost } from '../rules/encounter.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { AdversaryType, BattleAdjustment, EncounterPlan, Tier } from '../types.ts'
import type { View } from '../App.tsx'
import { thresholdsLabel } from '../utils.ts'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { adversaryTypeLabel } from '../i18n/labels.ts'

function newPlan(pcCount: number, partyTier: Tier): EncounterPlan {
  return { id: uid('enc'), name: 'Nuovo scontro', pcCount, partyTier, adjustments: [], entries: [], environmentId: null, notes: '' }
}

export function EncounterView({ go }: { go: (v: View) => void }) {
  const pcs = useStore((s) => s.pcs)
  const adversaries = useStore((s) => s.adversaries)
  const environments = useStore((s) => s.environments)
  const encounters = useStore((s) => s.encounters)
  const combat = useStore((s) => s.combat)
  const { saveEncounter, removeEncounter, startCombat } = useStore.getState()

  const defaultTier = tierOfLevel(Math.max(1, ...pcs.map((p) => p.level)))
  const [plan, setPlan] = useState<EncounterPlan>(() => newPlan(pcs.length || 4, defaultTier))
  const [query, setQuery] = useState('')
  const [tierFilter, setTierFilter] = useState<Tier | 0>(defaultTier)
  const [typeFilter, setTypeFilter] = useState<AdversaryType | ''>('')

  const lookup = (id: string) => adversaries.find((a) => a.id === id)
  const budget = computeBudget(plan.pcCount, plan.partyTier, plan.adjustments, plan.entries, lookup)
  const set = (patch: Partial<EncounterPlan>) => setPlan({ ...plan, ...patch })

  const list = useMemo(
    () =>
      adversaries
        .filter((a) => (tierFilter ? a.tier === tierFilter : true))
        .filter((a) => (typeFilter ? a.type === typeFilter : true))
        .filter((a) => !query.trim() || a.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)),
    [adversaries, tierFilter, typeFilter, query],
  )

  function add(templateId: string, delta: number) {
    const existing = plan.entries.find((e) => e.templateId === templateId)
    const entries = existing
      ? plan.entries.map((e) => (e.templateId === templateId ? { ...e, count: Math.max(0, e.count + delta) } : e)).filter((e) => e.count > 0)
      : delta > 0
        ? [...plan.entries, { templateId, count: delta }]
        : plan.entries
    set({ entries })
  }

  function toggleAdjustment(key: BattleAdjustment) {
    set({ adjustments: plan.adjustments.includes(key) ? plan.adjustments.filter((a) => a !== key) : [...plan.adjustments, key] })
  }

  async function start() {
    if (combat && !(await confirmDialog({ title: 'C’è già uno scontro in corso. Sostituirlo?', confirmLabel: 'Sostituisci', danger: true }))) return
    const templates = plan.entries.map((e) => ({ template: lookup(e.templateId)!, count: e.count })).filter((x) => x.template)
    startCombat(plan.name, templates, environments.find((e) => e.id === plan.environmentId) ?? null, plan.adjustments.includes('damageBoost') ? 2 : 0)
    go('combat')
  }

  return (
    <div className="stack">
      <div className="split">
        <aside className="stack">
          <h3>Aggiungi avversari</h3>
          <input placeholder="Cerca…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="row tight">
            <select value={tierFilter} onChange={(e) => setTierFilter(parseInt(e.target.value, 10) as Tier | 0)} aria-label="Filtra per rango">
              <option value={0}>Tutti i ranghi</option>
              {[1, 2, 3, 4].map((t) => (
                <option key={t} value={t}>
                  Rango {t}
                </option>
              ))}
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as AdversaryType | '')} aria-label="Filtra per tipo">
              <option value="">Tutti i tipi</option>
              {ADVERSARY_TYPES.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.name} ({t.cost})
                </option>
              ))}
            </select>
          </div>
          {adversaries.length === 0 ? (
            <Empty>
              Bestiario vuoto: importa le schede dal manuale o crea avversari nel <button onClick={() => go('bestiary')}>Bestiario</button>.
            </Empty>
          ) : (
            <div className="stack tight" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
              {list.map((a) => (
                <div key={a.id} className="card" style={{ padding: '0.4rem 0.6rem' }}>
                  <div className="row between">
                    <span>
                      <b>{a.name}</b> <small className="muted" title="Rango">R{a.tier}</small>
                    </span>
                    <button className="small" onClick={() => add(a.id, a.type === 'Minion' ? plan.pcCount : 1)}>
                      + {a.type === 'Minion' ? `${plan.pcCount}` : ''} ({a.type === 'Minion' ? 1 : ADVERSARY_TYPE_INFO[a.type].cost} PB)
                    </button>
                  </div>
                  <small className="muted">
                    {adversaryTypeLabel(a.type)} · Diff {a.difficulty} · {thresholdsLabel(a.major, a.severe)} · PF {a.hp} · {a.damage}
                  </small>
                </div>
              ))}
              {list.length === 0 && <p className="muted">Nessun avversario con questi filtri.</p>}
            </div>
          )}
        </aside>

        <section className="stack">
          <div className="panel stack">
            <div className="fields">
              <Field label="Nome scontro">
                <input value={plan.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <NumberField label="PG nello scontro" value={plan.pcCount} min={1} max={8} onChange={(n) => set({ pcCount: Math.max(1, n) })} />
              <Field label="Rango del gruppo">
                <select value={plan.partyTier} onChange={(e) => set({ partyTier: parseInt(e.target.value, 10) as Tier })}>
                  {[1, 2, 3, 4].map((t) => (
                    <option key={t} value={t}>
                      Rango {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Ambiente">
                <select value={plan.environmentId ?? ''} onChange={(e) => set({ environmentId: e.target.value || null })}>
                  <option value="">— nessuno —</option>
                  {environments.map((env) => (
                    <option key={env.id} value={env.id}>
                      {env.name} (T{env.tier})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="row">
              {ADJUSTMENTS.map((a) => (
                <label key={a.key} className="tag">
                  <input type="checkbox" checked={plan.adjustments.includes(a.key)} onChange={() => toggleAdjustment(a.key)} />
                  {a.label} ({a.delta > 0 ? '+' : ''}
                  {a.delta})
                </label>
              ))}
            </div>
          </div>

          <div className="grid cols-2">
            <div className="panel stack tight">
              <h3>Punti Battaglia</h3>
              <table>
                <tbody>
                  <tr>
                    <td>Base (3 × {plan.pcCount} PG + 2)</td>
                    <td>{budget.base}</td>
                  </tr>
                  {budget.lines.map((l) => (
                    <tr key={l.label}>
                      <td>
                        {l.label} {l.auto && <span className="tag">auto</span>}
                      </td>
                      <td>
                        {l.delta > 0 ? '+' : ''}
                        {l.delta}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <b>Budget</b>
                    </td>
                    <td>
                      <b>{budget.budget}</b>
                    </td>
                  </tr>
                  <tr>
                    <td>Spesi</td>
                    <td>{budget.spent}</td>
                  </tr>
                </tbody>
              </table>
              <div className="row between">
                <span>Rimanenti</span>
                <span className={`budget ${budget.remaining < 0 ? 'over' : budget.remaining === 0 ? 'ok' : ''}`}>{budget.remaining}</span>
              </div>
              <small className="muted">Gli avversari evocati durante lo scontro non contano nel budget.</small>
            </div>

            <div className="panel stack tight">
              <h3>Composizione</h3>
              {plan.entries.length === 0 && <p className="muted">Aggiungi avversari dalla lista.</p>}
              {plan.entries.map((e) => {
                const t = lookup(e.templateId)
                if (!t) return null
                return (
                  <div key={e.templateId} className="row between">
                    <span>
                      <b>{t.name}</b> <small className="muted">{adversaryTypeLabel(t.type)}</small>
                    </span>
                    <span className="row tight">
                      <button className="small" onClick={() => add(t.id, -1)} aria-label={`Un ${t.name} in meno`}>
                        −
                      </button>
                      <b>{e.count}</b>
                      <button className="small" onClick={() => add(t.id, 1)} aria-label={`Un ${t.name} in più`}>
                        +
                      </button>
                      <span className="tag">{entryCost(t, e.count, plan.pcCount)} PB</span>
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <Field label="Note tattiche (obiettivo, terreno, cosa succede se i PG fuggono…)">
            <textarea rows={3} value={plan.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <div className="row">
            <button className="primary" onClick={start} disabled={plan.entries.length === 0}>
              Avvia scontro
            </button>
            <button onClick={() => saveEncounter(plan)}>Salva</button>
            <button className="ghost" onClick={() => setPlan(newPlan(pcs.length || 4, defaultTier))}>
              Nuovo
            </button>
          </div>
        </section>
      </div>

      {encounters.length > 0 && (
        <section className="panel">
          <h3>Scontri salvati</h3>
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Avversari</th>
                <th>PB</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {encounters.map((enc) => {
                const b = computeBudget(enc.pcCount, enc.partyTier, enc.adjustments, enc.entries, lookup)
                return (
                  <tr key={enc.id}>
                    <td>{enc.name}</td>
                    <td>{enc.entries.map((e) => `${e.count}× ${lookup(e.templateId)?.name ?? '?'}`).join(', ')}</td>
                    <td>
                      {b.spent}/{b.budget}
                    </td>
                    <td className="nowrap">
                      <button className="small" onClick={() => setPlan(enc)}>
                        Apri
                      </button>{' '}
                      <button className="small danger" onClick={async () => (await confirmDialog({ title: `Eliminare «${enc.name}»?`, confirmLabel: 'Elimina', danger: true })) && removeEncounter(enc.id)}>
                        Elimina
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
