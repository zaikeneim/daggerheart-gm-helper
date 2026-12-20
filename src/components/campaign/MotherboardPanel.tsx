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
  const run = (r: Result, log?: string) => (r.state ? save(r.state, log) : setProblem(r.problem ?? 'Operazione non valida.'))

  return (
    <details className="panel stack">
      <summary>
        <b>Modulo La Scheda Madre</b> · {state.enabled ? 'attivo' : 'disattivato'}
      </summary>
      <div className="stack">
        <label>
          <input
            type="checkbox"
            checked={state.enabled}
            onChange={async (e) => {
              const enabled = e.target.checked
              const ok = await confirmDialog({
                title: enabled ? 'Attivare La Scheda Madre?' : 'Disattivare La Scheda Madre?',
                message: enabled
                  ? 'Quantum al posto dell’oro, rottami, reliquie e potenziamenti dell’Ikonis per questa campagna. Ogni PG parte con 5 quantum.'
                  : 'Quantum, rottami e potenziamenti restano conservati e tornano attivando di nuovo il modulo.',
                confirmLabel: enabled ? 'Attiva modulo' : 'Disattiva modulo',
              })
              if (ok) save({ ...current(), enabled })
            }}
          />{' '}
          Attiva le regole della Scheda Madre per questa campagna
        </label>
        {state.enabled && (
          <>
            <p className="muted">
              L’Ikonis sostituisce le armi primarie e secondarie: è sempre a due mani e con «Vincolato» aggiunge il livello ai tiri di danno; registralo come arma primaria del PG. Nella modifica dell’arma puoi attivare Vincolato automatico, dopo aver escluso il bonus di livello dalla base. Il danno magico si chiama tecnologico. Ogni PG porta una briglia del Reticolo, che serve per le mosse d’interludio. Creare un potenziamento è una mossa d’interludio.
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
      <h3>Recupero dopo lo scontro</h3>
      <small className="muted">Il GM sceglie quanti dadi per categoria (la tabella guida li propone); ogni giocatore tira i suoi e prende un pezzo per dado.</small>
      <div className="row tight">
        <select aria-label="Residui nello scontro" value={share} onChange={(e) => pick(e.target.value as ResidueShare, difficulty)}>
          {(Object.keys(RESIDUE_SHARE) as ResidueShare[]).map((k) => (
            <option key={k} value={k}>
              {RESIDUE_SHARE[k]}
            </option>
          ))}
        </select>
        <select aria-label="Difficoltà dello scontro" value={difficulty} onChange={(e) => pick(share, e.target.value as SalvageDifficulty)}>
          {(Object.keys(SALVAGE_DIFFICULTY) as SalvageDifficulty[]).map((k) => (
            <option key={k} value={k}>
              {SALVAGE_DIFFICULTY[k]}
            </option>
          ))}
        </select>
        {SCRAP_CATEGORIES.map((c) => (
          <label key={c} className="row tight">
            {SCRAP[c].name} (d{SCRAP[c].die})
            <input aria-label={`Dadi di ${SCRAP[c].name}`} type="number" min={0} max={10} value={dice[c]} onChange={(e) => setDice({ ...dice, [c]: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '4rem' }} />
          </label>
        ))}
      </div>
      {pcs.map((pc) => (
        <div key={pc.id} className="row tight">
          <b>{pc.name}</b>
          {SCRAP_CATEGORIES.filter((c) => dice[c] > 0).map((c) => (
            <input
              key={c}
              aria-label={`${pc.name}: dadi di ${SCRAP[c].name} tirati al tavolo`}
              placeholder={`${SCRAP[c].name} al tavolo`}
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
              if (typedWrong) return run({ problem: `${pc.name}: scrivi tanti risultati quanti sono i dadi di ogni categoria.` })
              const r = applySalvage(current(), pc.id, rolls)
              run(r, r.gained ? `${pc.name} recupera rottami: ${r.gained.map((g) => g.name).join(', ')}` : undefined)
              setTable(Object.fromEntries(Object.entries(table).filter(([k]) => !k.startsWith(`${pc.id}:`))))
            }}
          >
            Recupera · {pc.name}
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
    <section className="card stack tight" aria-label={`Scheda Madre di ${pc.name}`}>
      <div className="row between">
        <h3>{pc.name}</h3>
        <span className="row tight">
          <span className="tag">{own.quantum} quantum ≈ {quantumToGold(own.quantum)}</span>
          <span className="tag" title="Vincolato: il livello ai tiri di danno dell'Ikonis">Ikonis +{boundDamageBonus(pc.level)} danni</span>
        </span>
      </div>
      <div className="row tight">
        {owned.length === 0 ? <small className="muted">Nessun rottame.</small> : owned.map((s) => (
          <span key={s.id} className="tag">
            {s.name} {own.scrap[s.id]}
          </span>
        ))}
        {own.relics.map((r) => (
          <span key={r.id} className="tag">
            Reliquia: {r.name}{' '}
            <button className="small ghost" aria-label={`Vendi la reliquia ${r.name} per ${RELIC_VALUE} quantum`} onClick={() => run(sellRelic(current(), pc.id, r.id), `${pc.name} vende la reliquia ${r.name}`)}>
              vendi
            </button>
          </span>
        ))}
      </div>
      <div className="row tight">
        <input aria-label={`Nuova reliquia di ${pc.name}`} placeholder="Reliquia dal residuo sconfitto" value={relic} onChange={(e) => setRelic(e.target.value)} />
        <button
          className="small"
          onClick={() => {
            run(addRelic(current(), pc.id, { id: uid('relic'), name: relic }), `${pc.name} ottiene la reliquia ${relic.trim()}`)
            setRelic('')
          }}
        >
          Aggiungi reliquia
        </button>
      </div>
      <b>
        Potenziamenti installati {installed}/{slots} (rango {tierOfLevel(pc.level)})
      </b>
      {!!own.upgrades.length && <label><input type="checkbox" checked={interlude} onChange={(e) => setInterlude(e.target.checked)} />Confermo che {pc.name} si trova durante un interludio per scambiare potenziamenti</label>}
      {own.upgrades.map((u) => (
        <div key={u.id} className="row tight">
          <label>
            <input type="checkbox" checked={u.installed} onChange={(e) => { const changed = rollCommandProblem(rollCommandStamp()); if (changed) return run({ problem: changed }); const fresh = useStore.getState().pcs.find((p) => p.id === pc.id); if (fresh) run(setInstalled(current(), fresh, u.id, e.target.checked, interlude)) }} /> {u.name}
          </label>
          {u.note && <small className="muted">{u.note}</small>}
          <button
            className="small ghost"
            onClick={async () => {
              if (await confirmDialog({ title: `Smontare ${u.name}?`, message: 'I materiali spesi tornano nell’inventario del PG.', confirmLabel: 'Smonta' })) run(dismantleUpgrade(current(), pc.id, u.id), `${pc.name} smonta ${u.name}`)
            }}
          >
            Smonta
          </button>
        </div>
      ))}
      {state.designs.length > 0 && (
        <div className="row tight">
          <select aria-label={`Progetto da costruire per ${pc.name}`} value={designId} onChange={(e) => setDesignId(e.target.value)}>
            <option value="">Progetto…</option>
            {state.designs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · rango {d.tier} · {formatCost(d.cost, d.relics)}
              </option>
            ))}
          </select>
          <button className="small" disabled={!designId} onClick={() => { const s = useStore.getState(); if (!pcsInPlay(s.pcs, s.campaign).some((p) => p.id === pc.id)) return run({ problem: 'Il PG deve appartenere al gruppo in gioco per creare durante il riposo.' }); setCrafting(true) }}>
            Crea (mossa d’interludio)
          </button>
          {isWarrior && !own.upgrades.some((u) => u.note.includes('Addestramento Ikonis')) && (
            <button className="small ghost" disabled={!designId} onClick={() => run(grantStartingUpgrade(current(), pc, designId, uid('upgrade')), `${pc.name}: potenziamento iniziale dell’Addestramento Ikonis`)}>
              Potenziamento iniziale del Guerriero
            </button>
          )}
        </div>
      )}
      {crafting && <Suspense fallback={<p>Apertura riposo…</p>}><RestModal initialCraft={{ pcId: pc.id, designId }} onClose={() => setCrafting(false)} /></Suspense>}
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
      <h3>Baracca dei rottami</h3>
      <button className="small" onClick={() => save({ ...current(), shop: rollShopStock() }, 'Baracca dei rottami: nuove scorte del giorno')}>
        Tira le scorte di oggi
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
        <select aria-label="PG alla baracca" value={pcId} onChange={(e) => setPcId(e.target.value)}>
          {pcs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label="Rottame" value={scrapId} onChange={(e) => setScrapId(e.target.value)}>
          {ALL_SCRAP.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.value} quantum
            </option>
          ))}
        </select>
        <input aria-label="Quantità" type="number" min={1} max={99} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} style={{ width: '4rem' }} />
        <button className="small" disabled={!who} onClick={() => run(tradeScrap(current(), pcId, scrapId, qty), `${who?.name} compra ${qty} ${item?.name}`)}>
          Compra
        </button>
        <button className="small" disabled={!who} onClick={() => run(tradeScrap(current(), pcId, scrapId, -qty), `${who?.name} vende ${qty} ${item?.name}`)}>
          Vendi
        </button>
      </div>
      <small className="muted">Ogni pezzo vale il suo numero della tabella, in acquisto come in vendita; una reliquia vale {RELIC_VALUE}.</small>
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
      <h3>Progetti di potenziamento</h3>
      <small className="muted">Scritti dal GM (anche quelli del modulo cartaceo, con parole vostre). Il rango è la precompilazione dei potenziamenti base.</small>
      <input aria-label="Nome del progetto" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row tight">
        <select aria-label="Rango minimo" value={tier} onChange={(e) => setTier(Number(e.target.value) as Tier)}>
          {[1, 2, 3, 4].map((t) => (
            <option key={t} value={t}>
              Rango {t}
            </option>
          ))}
        </select>
        <input aria-label="Costo in rottami" placeholder="Bobina 2, Argento 1, Reliquia 1" value={cost} onChange={(e) => setCost(e.target.value)} className="grow" />
      </div>
      <input aria-label="Effetto in breve" placeholder="Effetto in breve (caratteristica dell'arma)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button
        className="small"
        onClick={() => {
          const parsed = parseCost(cost)
          if (!name.trim()) return setProblem('Dai un nome al progetto.')
          if (!parsed.cost) return setProblem(parsed.problem ?? 'Costo non valido.')
          save({ ...current(), designs: [...current().designs, { id: uid('design'), name: name.trim(), tier, cost: parsed.cost, relics: parsed.relics ?? 0, note: note.trim() }] })
          setName('')
          setCost('')
          setNote('')
        }}
      >
        Aggiungi progetto
      </button>
      {state.designs.map((d) => (
        <div key={d.id} className="row between">
          <span>
            <b>{d.name}</b> · rango {d.tier} · {formatCost(d.cost, d.relics)}
            {d.note && <small className="muted"> · {d.note}</small>}
          </span>
          <button className="small ghost" aria-label={`Elimina il progetto ${d.name}`} onClick={() => save({ ...current(), designs: current().designs.filter((x) => x.id !== d.id) })}>
            <Icon name="close" />
          </button>
        </div>
      ))}
    </section>
  )
}

/** Regola opzionale per i compagni residui: usa il tracciato per PG creato dal modello di campagna */
function Corruption({ pcs }: { pcs: PC[] }) {
  const tracker = useStore((s) => s.campaign.trackers.find((t) => t.name === CORRUPTION_TRACKER && t.perPc))
  const [fearDie, setFearDie] = useState<Record<string, string>>({})
  const [warning, setWarning] = useState('')
  const rangers = pcs.filter((p) => p.companion)
  if (!tracker || rangers.length === 0) return null
  const apply = (pc: PC, delta: number, log: string) => {
    const s = useStore.getState()
    const fresh = s.campaign.trackers.find((t) => t.id === tracker.id)
    if (!fresh) return
    const r = adjustCorruption(fresh, pc.id, delta)
    s.setCampaign({ trackers: s.campaign.trackers.map((t) => (t.id === fresh.id ? r.tracker : t)) })
    s.addLog('note', log)
    setWarning(r.lost ? `${pc.name}: ultima casella di Corruzione. Il residuo diventa violento e non si comanda né si ripara più: nuovo compagno con due nuove Esperienze e le stesse opzioni d’avanzamento.` : '')
  }
  return (
    <section className="card stack">
      <h3>Compagno residuo · Corruzione</h3>
      <small className="muted">A inizio interludio il ranger tira il Dado Paura: con 1 segna Corruzione. Un tecnomante può ripararne 1d4. Il massimo è quello del tracciato negli Strumenti.</small>
      {rangers.map((pc) => (
        <div key={pc.id} className="row tight">
          <b>{pc.name}</b>
          <span className="tag">
            {tracker.pcValues[pc.id] ?? 0}
            {tracker.max !== null ? `/${tracker.max}` : ''}
          </span>
          <input aria-label={`Dado Paura di ${pc.name} tirato al tavolo`} type="number" min={1} max={12} placeholder="d12" value={fearDie[pc.id] ?? ''} onChange={(e) => setFearDie({ ...fearDie, [pc.id]: e.target.value })} style={{ width: '5rem' }} />
          <button
            className="small"
            onClick={() => {
              const typed = Number(fearDie[pc.id])
              const value = fearDie[pc.id] ? typed : rollDie(12)
              if (!Number.isInteger(value) || value < 1 || value > 12) return setWarning('Il Dado Paura va da 1 a 12.')
              setFearDie({ ...fearDie, [pc.id]: '' })
              if (corruptionMarks(value)) apply(pc, 1, `${pc.name}: Dado Paura ${value} a inizio interludio, il compagno segna Corruzione`)
              else setWarning(`${pc.name}: Dado Paura ${value}, nessuna Corruzione.`)
            }}
          >
            Inizio interludio
          </button>
          <button className="small ghost" onClick={() => { const n = rollDie(4); apply(pc, -n, `${pc.name}: riparazione tecnomantica del compagno, −${n} Corruzione`) }}>
            Riparazione (−1d4)
          </button>
        </div>
      ))}
      {warning && <p role="status">{warning}</p>}
    </section>
  )
}
