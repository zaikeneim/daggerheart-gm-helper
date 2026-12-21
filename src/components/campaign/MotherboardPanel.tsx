import { lazy, Suspense, useState } from 'react'
import { tierOfLevel } from '../../rules/constants.ts'
import { rollDie } from '../../rules/dice.ts'
import {
  addRelic,
  adjustCorruption,
  ALL_SCRAP,
  applySalvage,
  boundDamageBonus,
  CORRUPTION_TRACKER,
  corruptionMarks,
  dismantleUpgrade,
  emptyMotherboard,
  formatCost,
  grantStartingUpgrade,
  parseCost,
  pcOf,
  quantumToGold,
  RELIC_VALUE,
  RESIDUE_SHARE,
  rollSalvage,
  rollShopStock,
  SALVAGE_DIFFICULTY,
  SALVAGE_GUIDE,
  SCRAP,
  SCRAP_CATEGORIES,
  scrapItem,
  sellRelic,
  setInstalled,
  tradeScrap,
  upgradeSlots,
  type MotherboardState,
  type ResidueShare,
  type SalvageDifficulty,
  type SalvageRolls,
  type ScrapCounts,
} from '../../rules/motherboard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { PC, Tier } from '../../types.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { Icon } from '../ui/Icon.tsx'
import { sameText, t } from '../../i18n/i18n.ts'

const RestModal = lazy(() => import('../RestModal.tsx').then((m) => ({ default: m.RestModal })))

type Result = { state?: MotherboardState; problem?: string }

const current = () => useStore.getState().campaign.motherboard ?? emptyMotherboard()
const numbers = (text: string) => text.split(/[\s,;]+/).filter(Boolean).map(Number)

/** Modulo «La Scheda Madre»: si attiva per la campagna; nessun catalogo di potenziamenti dal libro */
export function MotherboardPanel() {
  const saved = useStore((s) => s.campaign.motherboard)
  const pcs = useStore((s) => s.pcs).filter((p) => !p.dead)
  const state = saved ?? emptyMotherboard()
  const [problem, setProblem] = useState('')

  const save = (next: MotherboardState, log?: string) => {
    useStore.getState().setCampaign({ motherboard: next })
    if (log) useStore.getState().addLog('note', log)
    setProblem('')
  }
  const run = (r: Result, log?: string) => (r.state ? save(r.state, log) : setProblem(r.problem ?? t('Operazione non valida.')))

  return (
    <details className="panel stack">
      <summary>
        <b>{t('Modulo La Scheda Madre')}</b> · {state.enabled ? t('attivo') : t('disattivato')}
      </summary>
      <div className="stack">
        <label>
          <input
            type="checkbox"
            checked={state.enabled}
            onChange={async (e) => {
              const enabled = e.target.checked
              const ok = await confirmDialog({
                title: enabled ? t('Attivare La Scheda Madre?') : t('Disattivare La Scheda Madre?'),
                message: enabled
                  ? t('Quantum al posto dell’oro, rottami, reliquie e potenziamenti dell’Ikonis per questa campagna. Ogni PG parte con 5 quantum.')
                  : t('Quantum, rottami e potenziamenti restano conservati e tornano attivando di nuovo il modulo.'),
                confirmLabel: enabled ? t('Attiva modulo') : t('Disattiva modulo'),
              })
              if (ok) save({ ...current(), enabled })
            }}
          />{' '}
          {t('Attiva le regole della Scheda Madre per questa campagna')}
        </label>
        {state.enabled && (
          <>
            <p className="muted">
              {t('L’Ikonis sostituisce le armi primarie e secondarie: è sempre a due mani e con «Vincolato» aggiunge il livello ai tiri di danno; registralo come arma primaria del PG. Nella modifica dell’arma puoi attivare Vincolato automatico, dopo aver escluso il bonus di livello dalla base. Il danno magico si chiama tecnologico. Ogni PG porta una briglia del Reticolo, che serve per le mosse d’interludio. Creare un potenziamento è una mossa d’interludio.')}
            </p>
            <Salvage pcs={pcs} run={run} />
            {pcs.map((pc) => (
              <PcInventory key={pc.id} pc={pc} state={state} run={run} />
            ))}
            <div className="grid cols-2">
              <Shop pcs={pcs} state={state} run={run} save={save} />
              <Designs state={state} save={save} setProblem={setProblem} />
            </div>
            <Corruption pcs={pcs} />
          </>
        )}
        {problem && <p role="alert">{problem}</p>}
      </div>
    </details>
  )
}

function Salvage({ pcs, run }: { pcs: PC[]; run: (r: Result, log?: string) => void }) {
  const [share, setShare] = useState<ResidueShare>('mostly')
  const [difficulty, setDifficulty] = useState<SalvageDifficulty>('normal')
  const [dice, setDice] = useState<ScrapCounts>(SALVAGE_GUIDE.mostly.normal)
  const [table, setTable] = useState<Record<string, string>>({})
  const pick = (s: ResidueShare, d: SalvageDifficulty) => {
    setShare(s)
    setDifficulty(d)
    setDice(SALVAGE_GUIDE[s][d])
  }
  return (
    <section className="card stack">
      <h3>{t('Recupero dopo lo scontro')}</h3>
      <small className="muted">{t('Il GM sceglie quanti dadi per categoria (la tabella guida li propone); ogni giocatore tira i suoi e prende un pezzo per dado.')}</small>
      <div className="row tight">
        <select aria-label={t('Residui nello scontro')} value={share} onChange={(e) => pick(e.target.value as ResidueShare, difficulty)}>
          {(Object.keys(RESIDUE_SHARE) as ResidueShare[]).map((k) => (
            <option key={k} value={k}>
              {RESIDUE_SHARE[k]}
            </option>
          ))}
        </select>
        <select aria-label={t('Difficoltà dello scontro')} value={difficulty} onChange={(e) => pick(share, e.target.value as SalvageDifficulty)}>
          {(Object.keys(SALVAGE_DIFFICULTY) as SalvageDifficulty[]).map((k) => (
            <option key={k} value={k}>
              {SALVAGE_DIFFICULTY[k]}
            </option>
          ))}
        </select>
        {SCRAP_CATEGORIES.map((c) => (
          <label key={c} className="row tight">
            {SCRAP[c].name} (d{SCRAP[c].die})
            <input aria-label={t('Dadi di {name}', { name: SCRAP[c].name })} type="number" min={0} max={10} value={dice[c]} onChange={(e) => setDice({ ...dice, [c]: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '4rem' }} />
          </label>
        ))}
      </div>
      {pcs.map((pc) => (
        <div key={pc.id} className="row tight">
          <b>{pc.name}</b>
          {SCRAP_CATEGORIES.filter((c) => dice[c] > 0).map((c) => (
            <input
              key={c}
              aria-label={t('{name}: dadi di {name2} tirati al tavolo', { name: pc.name, name2: SCRAP[c].name })}
              placeholder={t('{name} al tavolo', { name: SCRAP[c].name })}
              value={table[`${pc.id}:${c}`] ?? ''}
              onChange={(e) => setTable({ ...table, [`${pc.id}:${c}`]: e.target.value })}
              style={{ width: '9rem' }}
            />
          ))}
          <button
            className="small"
            onClick={() => {
              const app = rollSalvage(dice)
              const rolls = Object.fromEntries(SCRAP_CATEGORIES.map((c) => {
                const typed = (table[`${pc.id}:${c}`] ?? '').trim()
                return [c, typed ? numbers(typed) : app[c]]
              })) as SalvageRolls
              const typedWrong = SCRAP_CATEGORIES.some((c) => (table[`${pc.id}:${c}`] ?? '').trim() && rolls[c].length !== dice[c])
              if (typedWrong) return run({ problem: t('{name}: scrivi tanti risultati quanti sono i dadi di ogni categoria.', { name: pc.name }) })
              const r = applySalvage(current(), pc.id, rolls)
              run(r, r.gained ? t('{name} recupera rottami: {v}', { name: pc.name, v: r.gained.map((g) => g.name).join(', ') }) : undefined)
              setTable(Object.fromEntries(Object.entries(table).filter(([k]) => !k.startsWith(`${pc.id}:`))))
            }}
          >
            {t('Recupera · {name}', { name: pc.name })}
          </button>
        </div>
      ))}
    </section>
  )
}

function PcInventory({ pc, state, run }: { pc: PC; state: MotherboardState; run: (r: Result, log?: string) => void }) {
  const own = pcOf(state, pc.id)
  const [relic, setRelic] = useState('')
  const [designId, setDesignId] = useState('')
  const [crafting, setCrafting] = useState(false)
  const [interlude, setInterlude] = useState(false)
  const slots = upgradeSlots(pc.level)
  const installed = own.upgrades.filter((u) => u.installed).length
  const owned = ALL_SCRAP.filter((s) => (own.scrap[s.id] ?? 0) > 0)
  const isWarrior = pc.classId === 'warrior'
  return (
    <section className="card stack tight" aria-label={t('Scheda Madre di {name}', { name: pc.name })}>
      <div className="row between">
        <h3>{pc.name}</h3>
        <span className="row tight">
          <span className="tag">{t('{quantum} quantum ≈ {quantumToGold}', { quantum: own.quantum, quantumToGold: quantumToGold(own.quantum) })}</span>
          <span className="tag" title={t('Vincolato: il livello ai tiri di danno dell\'Ikonis')}>{t('Ikonis +{boundDamageBonus} danni', { boundDamageBonus: boundDamageBonus(pc.level) })}</span>
        </span>
      </div>
      <div className="row tight">
        {owned.length === 0 ? <small className="muted">{t('Nessun rottame.')}</small> : owned.map((s) => (
          <span key={s.id} className="tag">
            {s.name} {own.scrap[s.id]}
          </span>
        ))}
        {own.relics.map((r) => (
          <span key={r.id} className="tag">
            {t('Reliquia: {name}', { name: r.name })}{' '}
            <button className="small ghost" aria-label={t('Vendi la reliquia {name} per {RELIC_VALUE} quantum', { name: r.name, RELIC_VALUE })} onClick={() => run(sellRelic(current(), pc.id, r.id), t('{name} vende la reliquia {name2}', { name: pc.name, name2: r.name }))}>
              {t('vendi')}
            </button>
          </span>
        ))}
      </div>
      <div className="row tight">
        <input aria-label={t('Nuova reliquia di {name}', { name: pc.name })} placeholder={t('Reliquia dal residuo sconfitto')} value={relic} onChange={(e) => setRelic(e.target.value)} />
        <button
          className="small"
          onClick={() => {
            run(addRelic(current(), pc.id, { id: uid('relic'), name: relic }), t('{name} ottiene la reliquia {trim}', { name: pc.name, trim: relic.trim() }))
            setRelic('')
          }}
        >
          {t('Aggiungi reliquia')}
        </button>
      </div>
      <b>
        {t('Potenziamenti installati {installed}/{slots} (rango {tierOfLevel}', { installed, slots, tierOfLevel: tierOfLevel(pc.level) })})
      </b>
      {!!own.upgrades.length && <label><input type="checkbox" checked={interlude} onChange={(e) => setInterlude(e.target.checked)} />{t('Confermo che {name} si trova durante un interludio per scambiare potenziamenti', { name: pc.name })}</label>}
      {own.upgrades.map((u) => (
        <div key={u.id} className="row tight">
          <label>
            <input type="checkbox" checked={u.installed} onChange={(e) => { const changed = rollCommandProblem(rollCommandStamp()); if (changed) return run({ problem: changed }); const fresh = useStore.getState().pcs.find((p) => p.id === pc.id); if (fresh) run(setInstalled(current(), fresh, u.id, e.target.checked, interlude)) }} /> {u.name}
          </label>
          {u.note && <small className="muted">{u.note}</small>}
          <button
            className="small ghost"
            onClick={async () => {
              if (await confirmDialog({ title: t('Smontare {name}?', { name: u.name }), message: t('I materiali spesi tornano nell’inventario del PG.'), confirmLabel: t('Smonta') })) run(dismantleUpgrade(current(), pc.id, u.id), t('{name} smonta {name2}', { name: pc.name, name2: u.name }))
            }}
          >
            {t('Smonta')}
          </button>
        </div>
      ))}
      {state.designs.length > 0 && (
        <div className="row tight">
          <select aria-label={t('Progetto da costruire per {name}', { name: pc.name })} value={designId} onChange={(e) => setDesignId(e.target.value)}>
            <option value="">{t('Progetto…')}</option>
            {state.designs.map((d) => (
              <option key={d.id} value={d.id}>
                {t('{name} · rango {tier}', { name: d.name, tier: d.tier })} · {formatCost(d.cost, d.relics)}
              </option>
            ))}
          </select>
          <button className="small" disabled={!designId} onClick={() => { const s = useStore.getState(); if (!pcsInPlay(s.pcs, s.campaign).some((p) => p.id === pc.id)) return run({ problem: t('Il PG deve appartenere al gruppo in gioco per creare durante il riposo.') }); setCrafting(true) }}>
            {t('Crea (mossa d’interludio)')}
          </button>
          {isWarrior && !own.upgrades.some((u) => u.note.includes('Addestramento Ikonis')) && (
            <button className="small ghost" disabled={!designId} onClick={() => run(grantStartingUpgrade(current(), pc, designId, uid('upgrade')), t('{name}: potenziamento iniziale dell’Addestramento Ikonis', { name: pc.name }))}>
              {t('Potenziamento iniziale del Guerriero')}
            </button>
          )}
        </div>
      )}
      {crafting && <Suspense fallback={<p>{t('Apertura riposo…')}</p>}><RestModal initialCraft={{ pcId: pc.id, designId }} onClose={() => setCrafting(false)} /></Suspense>}
    </section>
  )
}

function Shop({ pcs, state, run, save }: { pcs: PC[]; state: MotherboardState; run: (r: Result, log?: string) => void; save: (next: MotherboardState, log?: string) => void }) {
  const [pcId, setPcId] = useState(pcs[0]?.id ?? '')
  const [scrapId, setScrapId] = useState(ALL_SCRAP[0].id)
  const [qty, setQty] = useState(1)
  const item = scrapItem(scrapId)
  const who = pcs.find((p) => p.id === pcId)
  return (
    <section className="card stack">
      <h3>{t('Baracca dei rottami')}</h3>
      <button className="small" onClick={() => save({ ...current(), shop: rollShopStock() }, t('Baracca dei rottami: nuove scorte del giorno'))}>
        {t('Tira le scorte di oggi')}
      </button>
      {state.shop && (
        <div className="row tight">
          {ALL_SCRAP.map((s) => (
            <span key={s.id} className="tag">
              {s.name} {state.shop?.[s.id] ?? 0}
            </span>
          ))}
        </div>
      )}
      <div className="row tight">
        <select aria-label={t('PG alla baracca')} value={pcId} onChange={(e) => setPcId(e.target.value)}>
          {pcs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label={t('Rottame')} value={scrapId} onChange={(e) => setScrapId(e.target.value)}>
          {ALL_SCRAP.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {t('{value} quantum', { value: s.value })}
            </option>
          ))}
        </select>
        <input aria-label={t('Quantità')} type="number" min={1} max={99} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} style={{ width: '4rem' }} />
        <button className="small" disabled={!who} onClick={() => run(tradeScrap(current(), pcId, scrapId, qty), t('{name} compra {qty} {name2}', { name: who?.name, qty, name2: item?.name }))}>
          {t('Compra')}
        </button>
        <button className="small" disabled={!who} onClick={() => run(tradeScrap(current(), pcId, scrapId, -qty), t('{name} vende {qty} {name2}', { name: who?.name, qty, name2: item?.name }))}>
          {t('Vendi')}
        </button>
      </div>
      <small className="muted">{t('Ogni pezzo vale il suo numero della tabella, in acquisto come in vendita; una reliquia vale {RELIC_VALUE}', { RELIC_VALUE })}.</small>
    </section>
  )
}

function Designs({ state, save, setProblem }: { state: MotherboardState; save: (next: MotherboardState, log?: string) => void; setProblem: (p: string) => void }) {
  const [name, setName] = useState('')
  const [tier, setTier] = useState<Tier>(1)
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  return (
    <section className="card stack">
      <h3>{t('Progetti di potenziamento')}</h3>
      <small className="muted">{t('Scritti dal GM (anche quelli del modulo cartaceo, con parole vostre). Il rango è la precompilazione dei potenziamenti base.')}</small>
      <input aria-label={t('Nome del progetto')} placeholder={t('Nome')} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row tight">
        <select aria-label={t('Rango minimo')} value={tier} onChange={(e) => setTier(Number(e.target.value) as Tier)}>
          {[1, 2, 3, 4].map((entry) => (
            <option key={entry} value={entry}>
              {t('Rango {t}', { t: entry })}
            </option>
          ))}
        </select>
        <input aria-label={t('Costo in rottami')} placeholder={t('Bobina 2, Argento 1, Reliquia 1')} value={cost} onChange={(e) => setCost(e.target.value)} className="grow" />
      </div>
      <input aria-label={t('Effetto in breve')} placeholder={t('Effetto in breve (caratteristica dell\'arma)')} value={note} onChange={(e) => setNote(e.target.value)} />
      <button
        className="small"
        onClick={() => {
          const parsed = parseCost(cost)
          if (!name.trim()) return setProblem(t('Dai un nome al progetto.'))
          if (!parsed.cost) return setProblem(parsed.problem ?? t('Costo non valido.'))
          save({ ...current(), designs: [...current().designs, { id: uid('design'), name: name.trim(), tier, cost: parsed.cost, relics: parsed.relics ?? 0, note: note.trim() }] })
          setName('')
          setCost('')
          setNote('')
        }}
      >
        {t('Aggiungi progetto')}
      </button>
      {state.designs.map((d) => (
        <div key={d.id} className="row between">
          <span>
            <b>{d.name}</b>{' '}{t('· rango {tier}', { tier: d.tier })} · {formatCost(d.cost, d.relics)}
            {d.note && <small className="muted"> · {d.note}</small>}
          </span>
          <button className="small ghost" aria-label={t('Elimina il progetto {name}', { name: d.name })} onClick={() => save({ ...current(), designs: current().designs.filter((x) => x.id !== d.id) })}>
            <Icon name="close" />
          </button>
        </div>
      ))}
    </section>
  )
}

/** Regola opzionale per i compagni residui: usa il tracciato per PG creato dal modello di campagna */
function Corruption({ pcs }: { pcs: PC[] }) {
  const tracker = useStore((s) => s.campaign.trackers.find((entry) => sameText(entry.name, CORRUPTION_TRACKER) && entry.perPc))
  const [fearDie, setFearDie] = useState<Record<string, string>>({})
  const [warning, setWarning] = useState('')
  const rangers = pcs.filter((p) => p.companion)
  if (!tracker || rangers.length === 0) return null
  const apply = (pc: PC, delta: number, log: string) => {
    const s = useStore.getState()
    const fresh = s.campaign.trackers.find((entry) => entry.id === tracker.id)
    if (!fresh) return
    const r = adjustCorruption(fresh, pc.id, delta)
    s.setCampaign({ trackers: s.campaign.trackers.map((entry) => (entry.id === fresh.id ? r.tracker : entry)) })
    s.addLog('note', log)
    setWarning(r.lost ? t('{name}: ultima casella di Corruzione. Il residuo diventa violento e non si comanda né si ripara più: nuovo compagno con due nuove Esperienze e le stesse opzioni d’avanzamento.', { name: pc.name }) : '')
  }
  return (
    <section className="card stack">
      <h3>{t('Compagno residuo · Corruzione')}</h3>
      <small className="muted">{t('A inizio interludio il ranger tira il Dado Paura: con 1 segna Corruzione. Un tecnomante può ripararne 1d4. Il massimo è quello del tracciato negli Strumenti.')}</small>
      {rangers.map((pc) => (
        <div key={pc.id} className="row tight">
          <b>{pc.name}</b>
          <span className="tag">
            {tracker.pcValues[pc.id] ?? 0}
            {tracker.max !== null ? t('/{max}', { max: tracker.max }) : ''}
          </span>
          <input aria-label={t('Dado Paura di {name} tirato al tavolo', { name: pc.name })} type="number" min={1} max={12} placeholder="d12" value={fearDie[pc.id] ?? ''} onChange={(e) => setFearDie({ ...fearDie, [pc.id]: e.target.value })} style={{ width: '5rem' }} />
          <button
            className="small"
            onClick={() => {
              const typed = Number(fearDie[pc.id])
              const value = fearDie[pc.id] ? typed : rollDie(12)
              if (!Number.isInteger(value) || value < 1 || value > 12) return setWarning(t('Il Dado Paura va da 1 a 12.'))
              setFearDie({ ...fearDie, [pc.id]: '' })
              if (corruptionMarks(value)) apply(pc, 1, t('{name}: Dado Paura {value} a inizio interludio, il compagno segna Corruzione', { name: pc.name, value }))
              else setWarning(t('{name}: Dado Paura {value}, nessuna Corruzione.', { name: pc.name, value }))
            }}
          >
            {t('Inizio interludio')}
          </button>
          <button className="small ghost" onClick={() => { const n = rollDie(4); apply(pc, -n, t('{name}: riparazione tecnomantica del compagno, −{n} Corruzione', { name: pc.name, n })) }}>
            {t('Riparazione (−1d4)')}
          </button>
        </div>
      ))}
      {warning && <p role="status">{warning}</p>}
    </section>
  )
}
