import { useState } from 'react'
import { flushSync } from 'react-dom'
import { CombatSummaryPrint } from '../components/CombatSummaryPrint.tsx'
import { combatSummary, type CombatSummary } from '../rules/combatSummary.ts'
import { useLastCombat } from '../store/lastCombat.ts'
import { Empty, Modal } from '../components/common.tsx'
import { DeathMoveModal, PcQuickCard } from '../components/PcCard.tsx'
import { EnvironmentBlock } from '../components/StatBlocks.tsx'
import { useStore } from '../store/useStore.ts'
import type { Feature } from '../types.ts'
import type { View } from '../App.tsx'
import { PacePanel } from '../components/PacePanel.tsx'
import { AlliesPanel } from '../components/campaign/AlliesPanel.tsx'
import { StagePanel } from '../components/StagePanel.tsx'
import { FearGuide } from '../components/FearGuide.tsx'
import { confirmDialog, notify } from '../components/ui/dialogStore.ts'
import { notifyUndoable } from '../components/ui/undoActions.ts'
import { Icon } from '../components/ui/Icon.tsx'
import { usePcsInPlay } from '../components/usePcsInPlay.ts'
import { AdversaryPoolsPanel } from '../components/AdversaryPoolsPanel.tsx'
import { ColossusCombatPanel } from '../components/ColossusCombatPanel.tsx'
import { AdversaryCombatCard } from '../components/AdversaryCombatCard.tsx'
import { adversaryTypeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'
import { useTableUi } from '../features/table/actions/tableUi.ts'
import { TableActors } from '../features/table/components/TableActors.tsx'
import { EnvironmentAtTable } from '../components/adventure/EnvironmentAtTable.tsx'

export function CombatView({ go }: { go: (v: View) => void }) {
  const layout = useTableUi((s) => s.layout)
  const combat = useStore((s) => s.combat)
  const pcs = usePcsInPlay()
  const fear = useStore((s) => s.fear)
  const { newGmTurn, endCombat, changeFear, addLog } = useStore.getState()
  const [adding, setAdding] = useState(false)
  const [showEnv, setShowEnv] = useState(true)
  const [printing, setPrinting] = useState<CombatSummary | null>(null)
  const [deathPcId, setDeathPcId] = useState<string | null>(null)
  const deathPc = useStore((s) => s.pcs.find((pc) => pc.id === deathPcId))
  const last = useLastCombat((s) => s.summary)

  // il riepilogo deve essere nel documento prima che si apra la stampa
  const print = (summary: CombatSummary) => {
    flushSync(() => setPrinting(summary))
    window.print()
    setPrinting(null)
  }
  const summaryNow = () => {
    const s = useStore.getState()
    return combatSummary(s.combat!, s.pcs, s.log, Date.now())
  }

  if (!combat) {
    return (
      <Empty>
        {t('Nessuno scontro in corso.')}
        <br />
        <span className="row tight" style={{ marginTop: '0.6rem', justifyContent: 'center' }}>
          <button className="primary" onClick={() => go('encounters')}>
            {t('Prepara uno scontro')}
          </button>
          {last && <button onClick={() => print(last)}>{t('Stampa il riepilogo di «{name}', { name: last.name })}»</button>}
        </span>
        {printing && <CombatSummaryPrint summary={printing} />}
      </Empty>
    )
  }

  const active = combat.adversaries.filter((a) => !a.defeated)
  const actedCount = combat.adversaries.filter((a) => a.acted).length
  const Tools = layout === 'compact' ? 'details' : 'div'

  function spendEnvFear(f: Feature) {
    if (!f.fearCost) return
    if (fear < f.fearCost) return void notify(t('Paura insufficiente.'), { kind: 'warning' })
    changeFear(-f.fearCost, `${combat!.environment?.name}: ${f.name}`)
  }

  return (
    <div className="stack">
      <div className="panel row between">
        <div className="stack tight">
          <h2>{combat.name}</h2>
          <small className="muted">
            {t('{activeCount} avversari attivi · {actedCount} protagonisti in questo turno GM · prima attivazione gratis, successive 1 Paura (anche Inesorabile)', { activeCount: active.length, actedCount })}
          </small>
        </div>
        <div className="row tight">
          <button onClick={() => newGmTurn()} title={t('Azzera chi ha agito: inizia un nuovo turno del GM')}>
            {t('Nuovo turno GM')}
          </button>
          <button
            className="fear"
            disabled={fear < 1}
            onClick={() => {
              changeFear(-1, t('interrompe i giocatori'))
              addLog('combat', t('Il GM spende 1 Paura per interrompere e fare una mossa'))
            }}
          >
            {t('Interrompi (−1 Paura)')}
          </button>
          <button onClick={() => setAdding(true)}>{t('+ Avversario')}</button>
          <button onClick={() => print(summaryNow())} title={t('Avversari, PG, Paura e diario dello scontro: da stampare o salvare in PDF')}>
            <Icon name="print" />{' '}{t('Riepilogo')}
          </button>
          <button
            className="danger"
            onClick={async () => {
              if (!(await confirmDialog({ title: t('Terminare lo scontro?'), message: t('Il riepilogo resta da stampare in Scontro finché la pagina è aperta.'), confirmLabel: t('Termina') }))) return
              useLastCombat.setState({ summary: summaryNow() })
              endCombat()
              notifyUndoable(t('Scontro terminato.'))
            }}
          >
            {t('Termina')}
          </button>
        </div>
      </div>

      {printing && <CombatSummaryPrint summary={printing} />}
      {layout === 'compact' && <TableActors />}
      <Tools className="panel">{layout === 'compact' && <summary>{t('Ambiente e strumenti dello scontro')}</summary>}
      <PacePanel />
      <FearGuide />
      <StagePanel />
      <AdversaryPoolsPanel />

      {combat.environment && (
        <div className="panel">
          <div className="row between">
            <h3>{t('Ambiente: {name}', { name: combat.environment.name })}</h3>
            <button className="small ghost" onClick={() => setShowEnv(!showEnv)}>
              {showEnv ? t('Nascondi') : t('Mostra')}
            </button>
          </div>
          {showEnv && (layout === 'compact' ? <EnvironmentAtTable environment={combat.environment} embedded /> : <EnvironmentBlock e={combat.environment} onUseFear={spendEnvFear} />)}
        </div>
      )}

      {layout === 'compact' && <AlliesPanel />}
      <ColossusCombatPanel />
      </Tools>
      {layout === 'cards' && <div className="split">
        <aside className="stack">
          <h3>{t('Personaggi')}</h3>
          {pcs.map((pc) => (
            <PcQuickCard key={pc.id} pc={pc} compact onDeathMove={(pc) => setDeathPcId(pc.id)} />
          ))}
          <AlliesPanel />
        </aside>
        <section className="stack">
          <h3>{t('Avversari')}</h3>
          <div className="grid cards">
            {combat.adversaries.map((a) => (
              <AdversaryCombatCard key={a.id} inst={a} pcs={pcs} />
            ))}
          </div>
        </section>
      </div>}
      {adding && <AddAdversaryModal onClose={() => setAdding(false)} />}
      {deathPc && <DeathMoveModal pc={deathPc} onClose={() => setDeathPcId(null)} />}
    </div>
  )
}

function AddAdversaryModal({ onClose }: { onClose: () => void }) {
  const adversaries = useStore((s) => s.adversaries)
  const addToCombat = useStore((s) => s.addToCombat)
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(1)
  const list = adversaries.filter((a) => !query.trim() || a.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 40)
  return (
    <Modal title={t('Aggiungi allo scontro')} onClose={onClose}>
      <div className="row">
        <input className="grow" autoFocus placeholder={t('Cerca…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label>
          {t('Quanti')}
          <input type="number" min={1} value={count} onChange={(e) => setCount(Math.max(1, parseInt(e.target.value, 10) || 1))} />
        </label>
      </div>
      <small className="muted">{t('Rinforzi ed evocazioni non consumano Punti Battaglia.')}</small>
      <div className="stack tight" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
        {list.map((a) => (
          <div key={a.id} className="row between">
            <span>
              {a.name} <small className="muted" title={t('Rango')}>R{a.tier} {adversaryTypeLabel(a.type)}</small>
            </span>
            <button
              className="small"
              onClick={() => {
                addToCombat(a, count)
                onClose()
              }}
            >
              {t('Aggiungi')}
            </button>
          </div>
        ))}
        {list.length === 0 && <p className="muted">{t('Nessun avversario nel bestiario.')}</p>}
      </div>
    </Modal>
  )
}
