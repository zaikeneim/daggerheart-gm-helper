import { useId, useState } from 'react'
import { BATTLE_PHASES, BEFORE_THE_ROLL, CHASE, DIFFICULTY_BY_TRAIT, DIFFICULTY_LEVELS, PROJECT_PROGRESS, SCENE_OBJECTIVES, SOCIAL_CONFLICT } from '../../data/gmTables.ts'
import { GM_MOVES, type GmMove } from '../../data/narrative.ts'
import { RULES } from '../../data/rules.ts'
import { useStore } from '../../store/useStore.ts'
import type { TraitKey } from '../../types.ts'
import { pick } from '../../utils.ts'
import { Icon } from '../ui/Icon.tsx'
import { TabList } from '../ui/Tabs.tsx'
import { tabPanel } from '../ui/tabPanel.ts'
import { WhatNow } from '../WhatNow.tsx'
import { RuleCard } from './RulesBrowser.tsx'

export type GmTableTab = 'esiti' | 'difficolta' | 'mosse' | 'paura' | 'conti' | 'scontri' | 'sociale'

const GM_TABLE_TABS: { key: GmTableTab; label: string }[] = [
  { key: 'esiti', label: 'Esiti del tiro' },
  { key: 'difficolta', label: 'Difficoltà' },
  { key: 'mosse', label: 'Mosse del GM' },
  { key: 'paura', label: 'Paura' },
  { key: 'conti', label: 'Conti alla rovescia' },
  { key: 'scontri', label: 'Scontri' },
  { key: 'sociale', label: 'Conflitti sociali' },
]

const TAB_KEY = 'gm-tables-tab'

function savedTab(): GmTableTab {
  try {
    const t = localStorage.getItem(TAB_KEY)
    if (GM_TABLE_TABS.some((x) => x.key === t)) return t as GmTableTab
  } catch {
    // archivio del browser non disponibile: si parte dagli esiti
  }
  return 'esiti'
}

const rule = (id: string) => RULES.find((r) => r.id === id)

/**
 * Tabelle del GM da richiamare al volo durante il gioco: cosa dire dopo un tiro, quale
 * Difficoltà dare, quale mossa fare, quanta Paura spendere.
 */
export function GmTables() {
  const tabsId = useId()
  const [tab, setTabState] = useState<GmTableTab>(savedTab)
  const setTab = (t: GmTableTab) => {
    setTabState(t)
    try {
      localStorage.setItem(TAB_KEY, t)
    } catch {
      // nessun problema: la scheda non viene ricordata
    }
  }
  return (
    <div className="stack gm-tables">
      <TabList id={tabsId} tabs={GM_TABLE_TABS} active={tab} onSelect={setTab} label="Tabelle del GM" tabClassName="small" />
      <div className="stack" {...tabPanel(tabsId, tab)}>
        {tab === 'esiti' && <Outcomes />}
        {tab === 'difficolta' && <Difficulty />}
        {tab === 'mosse' && <Moves />}
        {tab === 'paura' && (
          <>
            <Card id="paura" />
            <Card id="mossa-paura" />
          </>
        )}
        {tab === 'conti' && <Countdowns />}
        {tab === 'scontri' && <Fights />}
        {tab === 'sociale' && (
          <section className="panel stack tight rule-card">
            <h3>Conflitti sociali</h3>
            <ul>
              {SOCIAL_CONFLICT.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <small className="muted">Manuale p. 180. Tratto: di solito Presenza; un altro tratto con un buon argomento può avere vantaggio e svantaggio insieme.</small>
          </section>
        )}
      </div>
    </div>
  )
}

function Card({ id }: { id: string }) {
  const r = rule(id)
  return r ? <RuleCard rule={r} /> : null
}

function Outcomes() {
  return (
    <>
      <section className="panel stack tight rule-card">
        <h3>Cosa dire dopo il tiro</h3>
        <div className="table-wrap">
          <table>
            <tbody>
              <tr>
                <td><b>Critico</b></td>
                <td>Sì, e di più: +1 Speranza, −1 Stress, un vantaggio extra</td>
              </tr>
              <tr>
                <td><b>Successo con Speranza</b></td>
                <td>Sì, e… il giocatore racconta, +1 Speranza</td>
              </tr>
              <tr>
                <td><b>Successo con Paura</b></td>
                <td>Sì, ma… +1 Paura, un costo che non annulla il successo</td>
              </tr>
              <tr>
                <td><b>Fallimento con Speranza</b></td>
                <td>No, ma… +1 Speranza, complicazione minore (mossa morbida)</td>
              </tr>
              <tr>
                <td><b>Fallimento con Paura</b></td>
                <td>No, e… +1 Paura, complicazione grave (mossa dura)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <small className="muted">Tocca un esito per mosse e complicazioni adatte. Non sminuire il successo: la conseguenza arriva dopo o altrove.</small>
      </section>
      <WhatNow />
    </>
  )
}

function Difficulty() {
  const [trait, setTrait] = useState<TraitKey>('agility')
  const t = DIFFICULTY_BY_TRAIT.find((x) => x.trait === trait) ?? DIFFICULTY_BY_TRAIT[0]
  return (
    <>
      <section className="panel stack tight rule-card">
        <div className="row tight" role="group" aria-label="Tratto">
          {DIFFICULTY_BY_TRAIT.map((x) => (
            <button key={x.trait} className={`small ${trait === x.trait ? 'active' : ''}`} onClick={() => setTrait(x.trait)}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="table-wrap">
          <table className="difficulty-table">
            <thead>
              <tr>
                <th>Diff.</th>
                {t.actions.map((a) => (
                  <th key={a}>{a}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((row, i) => (
                <tr key={i}>
                  <td>
                    <b>{DIFFICULTY_LEVELS[i].dc}</b>
                    <br />
                    <small className="muted">{DIFFICULTY_LEVELS[i].label}</small>
                  </td>
                  {row.map((c) => (
                    <td key={c}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="muted">Esempi per un avventuriero qualunque; non serve un multiplo di 5. Una situazione favorevole o sfavorevole si rende meglio con vantaggio o svantaggio che cambiando il numero. Contro un avversario vale la sua Difficoltà, più un’Esperienza pertinente se ha senso; un PNG senza scheda può tirare d20 + Esperienza.</small>
      </section>
      <section className="panel stack tight rule-card">
        <h3>Prima di chiedere un tiro</h3>
        <ul>
          {BEFORE_THE_ROLL.map((b) => (
            <li key={b.title}>
              <b>{b.title}</b>: {b.text}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Moves() {
  const [filter, setFilter] = useState<'all' | 'soft' | 'hard'>('all')
  const [drawn, setDrawn] = useState<{ move: GmMove; example: string } | null>(null)
  const inFilter = (m: GmMove) => filter === 'all' || (filter === 'soft' ? m.weight <= 2 : m.weight >= 4)
  const list = [...GM_MOVES].sort((a, b) => a.weight - b.weight).filter(inFilter)
  return (
    <section className="panel stack tight rule-card">
      <div className="row tight">
        {(
          [
            ['all', 'Tutte'],
            ['soft', 'Morbide'],
            ['hard', 'Dure'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`small ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
            {l}
          </button>
        ))}
        <button
          className="small"
          onClick={() => {
            const move = pick(list)
            setDrawn({ move, example: pick(move.examples) })
          }}
        >
          <Icon name="dice" /> Mossa a caso
        </button>
      </div>
      {drawn && (
        <p className="roll-result">
          <b>{drawn.move.name}</b> — {drawn.example}
        </p>
      )}
      <small className="muted">Dalle più morbide (danno modo di reagire) alle più dure (la storia va avanti senza chiedere). Morbide per i fallimenti con Speranza, dure per i tiri con Paura. Raccontale nella scena, non con il loro nome.</small>
      <ol className="moves-list">
        {list.map((m) => (
          <li key={m.name}>
            <b>{m.name}</b> <span className="muted">{'●'.repeat(m.weight)}</span>
            <br />
            <small>{m.hint}</small>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Countdowns() {
  return (
    <>
      <Card id="conti-alla-rovescia" />
      <section className="panel stack tight rule-card">
        <h3>Inseguimenti</h3>
        <ul>
          {CHASE.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>
      <section className="panel stack tight rule-card">
        <h3>Progetti d’interludio</h3>
        <small className="muted">Valore iniziale basso se il progetto sblocca la storia, alto se richiede solo tempo. Con la variante del progresso garantito:</small>
        <div className="table-wrap">
          <table>
            <tbody>
              {PROJECT_PROGRESS.map(([o, n]) => (
                <tr key={o}>
                  <td>
                    <b>{o}</b>
                  </td>
                  <td>−{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function Fights() {
  const [roll, setRoll] = useState<number | null>(null)
  return (
    <>
      <section className="panel stack tight rule-card">
        <div className="row between">
          <h3>Obiettivi della scena (d12)</h3>
          <button
            className="small"
            onClick={() => {
              const r = Math.floor(Math.random() * SCENE_OBJECTIVES.length) + 1
              setRoll(r)
              useStore.getState().addLog('roll', `Obiettivo della scena (d12): ${r} — ${SCENE_OBJECTIVES[r - 1]}`)
            }}
          >
            <Icon name="dice" /> Tira
          </button>
        </div>
        {roll !== null && (
          <p className="roll-result">
            <b>{roll}</b> — {SCENE_OBJECTIVES[roll - 1]}
          </p>
        )}
        <small className="muted">Per gli avversari o per i PG: una battaglia con due o tre obiettivi in conflitto obbliga a scegliere.</small>
        <ol>
          {SCENE_OBJECTIVES.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ol>
      </section>
      <section className="panel stack tight rule-card">
        <h3>Battaglie a fasi</h3>
        <ul>
          {BATTLE_PHASES.map((p) => (
            <li key={p.title}>
              <b>{p.title}</b>: {p.text}
            </li>
          ))}
        </ul>
      </section>
      <Card id="punti-battaglia" />
    </>
  )
}
