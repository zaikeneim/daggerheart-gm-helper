import { lazy, Suspense, useState } from 'react'
import { rollDamage } from '../../rules/dice.ts'
import { goldLabel, MAX_CONSUMABLE_STACK, type ConsumableEffect } from '../../rules/equipment.ts'
import { consumablePlan } from '../../rules/consumableChoices.ts'
import { applyTemporaryConsumable, temporaryConsumable } from '../../rules/temporaryConsumables.ts'
import { giveItem } from '../../store/factories.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { InventoryItem, LootKind, PC } from '../../types.ts'
import { Field, Modal } from '../common.tsx'
import { frontierAvailable } from '../../rules/frontierTools.ts'
import { GoldStoragePanel } from './GoldStoragePanel.tsx'
import { changeCarriedGold } from '../../store/goldStorageActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { notify } from '../ui/dialogStore.ts'
import { herbalRemedyBonus, herbalRemedySources } from '../../rules/witchWarlock.ts'
import { pcsInPlay } from '../../rules/party.ts'

const FrontierToolsDialog = lazy(() => import('./FrontierToolsDialog.tsx'))
import { PickerModal } from '../PickerModal.tsx'
import { t } from '../../i18n/i18n.ts'

const TRACK_IT = { hp: 'PF', stress: t('Stress'), hope: t('Speranza') } as const

export function InventoryPanel({ pc }: { pc: PC }) {
  const loot = useStore((s) => s.loot)
  const coins = useStore((s) => !!s.settings.goldCoins)
  const campaign = useStore((s) => s.campaign)
  const [frontierOpen, setFrontierOpen] = useState(false)
  const { updatePc, markPc, addLog } = useStore.getState()
  const [picker, setPicker] = useState<LootKind | null>(null)
  const [custom, setCustom] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const set = (patch: Partial<PC>) => updatePc(pc.id, patch)
  // Erbe Officinali: attiva da sé per la Strega Liminale, confermata dal GM per gli alleati nella scena
  const herbalists = herbalRemedySources(pcsInPlay(useStore((s) => s.pcs), campaign))
  const [herbsFrom, setHerbsFrom] = useState(() => herbalists.some((w) => w.id === pc.id) ? pc.id : '')

  function setQty(item: InventoryItem, quantity: number) {
    const max = item.kind === 'consumable' ? MAX_CONSUMABLE_STACK : 99
    set({ items: quantity <= 0 ? pc.items.filter((i) => i.id !== item.id) : pc.items.map((i) => (i.id === item.id ? { ...i, quantity: Math.min(max, quantity) } : i)) })
  }

  // alternativa esplicita: il giocatore sceglie il ramo prima che la scorta venga consumata
  const [choosing, setChoosing] = useState<{ item: InventoryItem; options: ConsumableEffect[][] } | null>(null)
  // Olio di Melma Verde: l'arma bagnata si sceglie prima di consumare la scorta
  const [oiling, setOiling] = useState<InventoryItem | null>(null)
  function applyTemporary(item: InventoryItem, weaponId?: string) {
    const current = useStore.getState().pcs.find((p) => p.id === pc.id)
    if (!current) return
    const result = applyTemporaryConsumable(current, { itemId: item.id, confirmed: true, ...(weaponId ? { weaponId } : {}) })
    if (!result.pc) return void notify(result.problem, { kind: 'warning' })
    const problem = updatePc(pc.id, { items: result.pc.items, effects: result.pc.effects })
    if (problem) return void notify(problem, { kind: 'warning' })
    addLog('note', result.note)
    setOiling(null)
  }
  function consumeItem(item: InventoryItem) {
    const temporary = temporaryConsumable(item)
    if (temporary === 'green-ooze') return setOiling(item)
    if (temporary) return applyTemporary(item)
    const plan = consumablePlan(item.text)
    if (plan.kind === 'choice') return setChoosing({ item, options: plan.options })
    setQty(item, item.quantity - 1)
    if (plan.kind === 'assisted') {
      // condizioni, tabelle o effetti successivi: promemoria visibile sulla scheda finché il tavolo lo risolve
      const current = useStore.getState().pcs.find((p) => p.id === pc.id)!
      updatePc(pc.id, { effects: [...(current.effects ?? []), { id: uid('consumable'), name: t('Da risolvere: {name}', { name: item.name }), source: 'Consumabile', expires: 'manual', conditions: [] }] })
      addLog('note', t('{name} usa {name2}: effetto condizionato o successivo da risolvere al tavolo; promemoria aggiunto alla scheda', { name: pc.name, name2: item.name }))
      return
    }
    if (plan.kind === 'none') {
      addLog('note', t('{name} usa {name2}', { name: pc.name, name2: item.name }))
      return
    }
    applyConsumable(item, plan.effects)
  }
  function applyConsumable(item: InventoryItem, effects: ConsumableEffect[]) {
    const done: string[] = []
    for (const e of effects) {
      const current = useStore.getState().pcs.find((p) => p.id === pc.id)!
      const max = e.track === 'hp' ? current.hpMarked : e.track === 'stress' ? (e.sign > 0 ? current.stressMax : current.stressMarked) : 6
      const rolled = e.amount === 'all' ? max : (rollDamage(e.amount)?.total ?? 0)
      const state = useStore.getState(), herbs = e.sign < 0 && e.amount !== 'all' && e.track !== 'hope' ? herbalRemedyBonus(pcsInPlay(state.pcs, state.campaign), herbsFrom || undefined, rolled) : 0
      const value = rolled + herbs
      markPc(pc.id, e.track, e.sign * value, item.name)
      done.push(`${e.sign > 0 ? (e.track === 'hope' ? t('guadagna') : t('segna')) : t('libera')} ${value} ${TRACK_IT[e.track]}${herbs ? t(' (Erbe Officinali +1)') : ''}`)
    }
    addLog('note', t('{name} usa {name2}: {v}', { name: pc.name, name2: item.name, v: done.join(', ') }))
  }

  const items = pc.items.filter((i) => i.kind === 'item')
  const consumables = pc.items.filter((i) => i.kind === 'consumable')

  const renderItem = (item: InventoryItem) => {
    const plan = item.kind === 'consumable' ? temporaryConsumable(item) ? 'temporary' : consumablePlan(item.text).kind : 'none'
    return (
      <div key={item.id} className="stack tight">
        <div className="row between">
          <span className="row tight">
            <b>{item.name}</b>
            {plan === 'immediate' && <span className="tag ok" title={t('Effetto applicato in automatico')}>{t('auto')}</span>}
            {plan === 'choice' && <span className="tag" title={t('All’uso scegli il ramo dell’alternativa')}>{t('a scelta')}</span>}
            {plan === 'assisted' && <span className="tag warn" title={t('Condizioni o effetti successivi: all’uso resta un promemoria sulla scheda')}>{t('al tavolo')}</span>}
            {plan === 'temporary' && <span className="tag ok" title={t('Beneficio temporaneo sulla scheda: scade da solo con l’evento previsto')}>{t('temporaneo')}</span>}
          </span>
          <span className="row tight">
            <button className="small ghost" onClick={() => setOpenId(openId === item.id ? null : item.id)}>
              {openId === item.id ? t('Chiudi') : t('Testo')}
            </button>
            <button className="small ghost" onClick={() => setQty(item, item.quantity - 1)} aria-label={t('Meno')}>
              −
            </button>
            <b>{item.quantity}</b>
            <button className="small ghost" onClick={() => setQty(item, item.quantity + 1)} aria-label={t('Più')}>
              +
            </button>
            {item.kind === 'consumable' && (
              <button className="small hope" onClick={() => consumeItem(item)}>
                {t('Usa')}
              </button>
            )}
          </span>
        </div>
        {openId === item.id && <small style={{ whiteSpace: 'pre-line' }}>{item.text || t('Nessuna descrizione.')}</small>}
      </div>
    )
  }

  return (
    <div className="panel stack">
      <div className="row between">
        <h3>{t('Inventario')}</h3>
        {frontierAvailable(campaign) && <button onClick={() => setFrontierOpen(true)}>{t('Ferri del Mestiere · Dinamite e Lazo…')}</button>}
        <span className="row tight">
          <button className="small" onClick={() => setPicker('item')}>
            {t('+ Oggetto')}
          </button>
          <button className="small" onClick={() => setPicker('consumable')}>
            {t('+ Consumabile')}
          </button>
          <button className="small ghost" onClick={() => setCustom(true)}>
            {t('Personalizzato')}
          </button>
        </span>
      </div>

      <div className="row">
        <b>{t('Oro:')}</b> <span>{goldLabel(pc.gold)}</span>
        <span className="row tight right">
          {coins &&
            ([
              [t('−1 moneta'), -1],
              [t('+1 moneta'), 1],
            ] as [string, number][]).map(([label, delta]) => (
              <button key={label} className="small ghost" onClick={() => { const issue = changeCarriedGold(rollCommandStamp(), pc.id, delta, 'coins'); if (issue) notify(issue) }}>
                {label}
              </button>
            ))}
          {([
            [t('−1 manciata'), -1],
            [t('+1 manciata'), 1],
            [t('+1 sacco'), 10],
            [t('+1 forziere'), 100],
          ] as [string, number][]).map(([label, delta]) => (
            <button key={label} className="small ghost" onClick={() => { const issue = changeCarriedGold(rollCommandStamp(), pc.id, delta, 'handfuls'); if (issue) notify(issue) }}>
              {label}
            </button>
          ))}
        </span>
      </div>
      <small className="muted">
        {coins && t('10 monete = 1 manciata · ')}{t('10 manciate = 1 sacco · 10 sacchi = 1 forziere. Oltre un forziere, l\'oro va custodito altrove.')}
      </small>

      <GoldStoragePanel pc={pc} coins={coins} />

      <h4>{t('Oggetti')}</h4>
      {items.length === 0 ? <p className="muted">{t('Nessun oggetto.')}</p> : items.map(renderItem)}
      <h4>{t('Consumabili (max {MAX_CONSUMABLE_STACK} per tipo)', { MAX_CONSUMABLE_STACK })}</h4>
      {herbalists.length > 0 && <label className="field">{t('Erbe Officinali · +1 PF o Stress liberati dai consumabili')}<select aria-label={t('Erbe Officinali')} value={herbsFrom} onChange={(e) => setHerbsFrom(e.target.value)}><option value="">{t('Non applicare')}</option>{herbalists.map((w) => <option key={w.id} value={w.id}>{w.id === pc.id ? t('{name} · proprie scorte', { name: w.name }) : t('{name} presente nella scena (conferma del GM)', { name: w.name })}</option>)}</select></label>}
      {consumables.length === 0 ? <p className="muted">{t('Nessun consumabile.')}</p> : consumables.map(renderItem)}
      {oiling && <Modal title={t('Su quale arma? · {name}', { name: oiling.name })} onClose={() => setOiling(null)}>
        <div className="stack">
          <p>{t('Il prossimo attacco riuscito con l’arma scelta aggiunge 1d8 magico nello stesso totale e rende il bersaglio Corroso. Somma le componenti prima delle soglie; resistenza o immunità devono coprire entrambi i tipi.')}</p>
          {[pc.primaryWeapon, pc.secondaryWeapon].filter((w): w is NonNullable<typeof w> => !!w).map((w) => <button key={w.id} onClick={() => applyTemporary(oiling, w.id)}>{w.name}</button>)}
          {!pc.primaryWeapon && !pc.secondaryWeapon && <p role="alert">{t('Nessuna arma equipaggiata.')}</p>}
        </div>
      </Modal>}
      {choosing && <Modal title={t('Scegli l’effetto · {name}', { name: choosing.item.name })} onClose={() => setChoosing(null)}>
        <p className="muted">{t('La scorta offre un’alternativa: scegli un ramo. Solo il ramo scelto viene applicato.')}</p>
        <div className="stack tight">{choosing.options.map((option, i) => <button key={i} onClick={() => { const item = choosing.item; setChoosing(null); setQty(item, item.quantity - 1); applyConsumable(item, option) }}>{option.map((e) => `${e.sign > 0 ? (e.track === 'hope' ? t('Guadagna') : t('Segna')) : t('Libera')} ${e.amount === 'all' ? t('tutto') : e.amount} ${TRACK_IT[e.track]}`).join(' e ')}</button>)}</div>
      </Modal>}

      {picker && (
        <PickerModal
          title={picker === 'item' ? t('Aggiungi oggetto') : t('Aggiungi consumabile')}
          items={loot
            .filter((l) => l.kind === picker)
            .sort((a, b) => a.roll - b.roll)
            .map((l) => ({ id: l.id, title: l.name, subtitle: t('Tiro {padStart}', { padStart: String(l.roll).padStart(2, '0') }), detail: l.text }))}
          empty={t('Nessun bottino nel compendio: importalo dal PDF o aggiungi un oggetto personalizzato.')}
          onPick={(id) => {
            const entry = loot.find((l) => l.id === id)!
            set(giveItem(pc, entry))
            setPicker(null)
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {frontierOpen && <Suspense fallback={<p>{t('Caricamento…')}</p>}><FrontierToolsDialog pcId={pc.id} onClose={() => setFrontierOpen(false)} /></Suspense>}
      {custom && (
        <CustomItemModal
          onSave={(entry) => {
            set(giveItem(pc, entry))
            setCustom(false)
          }}
          onClose={() => setCustom(false)}
        />
      )}
    </div>
  )
}

function CustomItemModal({ onSave, onClose }: { onSave: (e: { kind: LootKind; name: string; text: string }) => void; onClose: () => void }) {
  const [kind, setKind] = useState<LootKind>('item')
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  return (
    <Modal title={t('Oggetto personalizzato')} onClose={onClose}>
      <div className="fields">
        <Field label={t('Nome')}>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('Tipo')}>
          <select value={kind} onChange={(e) => setKind(e.target.value as LootKind)}>
            <option value="item">{t('Oggetto')}</option>
            <option value="consumable">{t('Consumabile')}</option>
          </select>
        </Field>
      </div>
      <Field label={t('Descrizione (consumabili: \'Libera 1d4 PF\', \'guadagna 2 Speranza\'… si applicano da soli)')}>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="row">
        <button className="primary" disabled={!name.trim()} onClick={() => onSave({ kind, name: name.trim(), text })}>
          {t('Aggiungi')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}
