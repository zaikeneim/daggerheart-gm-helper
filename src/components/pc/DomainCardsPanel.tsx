import { lazy, Suspense, useState, type ReactNode } from 'react'
import { CARD_TYPE_IT, DOMAINS, domainLabel } from '../../rules/constants.ts'
import { multiclassDomains } from '../../rules/classAccess.ts'
import { availableCards, cardUsage } from '../../rules/equipment.ts'
import { effectiveLoadoutMax, loadoutCount, loadoutExempt } from '../../rules/loadoutCapacity.ts'
import { CoreCardControls } from './CoreCardControls.tsx'
import { CoreCardActionPanel } from './CoreCardActionPanel.tsx'
import { applyHfArmor, hfArmorUseAvailable } from '../../rules/hfEquipment.ts'
import { moveDomainCard } from '../../rules/domainCardMoves.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { DomainCard, DomainCardType, PC, PcDomainCard } from '../../types.ts'
import { Field, Modal, NumberField } from '../common.tsx'
import { PickerModal } from '../PickerModal.tsx'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { classInfo } from '../../rules/classes.ts'
import { memoryAvailable, recallPrice } from '../../rules/domainCardMoves.ts'
import { cardsForChoice, fulfillDomainChoice } from '../../rules/levelCards.ts'
import { CardUsageDialog } from './CardUsageDialog.tsx'
import { REFRESH_LABEL } from '../../rules/effects.ts'
import { activeDomainMechanic, DOMAIN_MECHANIC_INFO, domainMechanicFor } from '../../rules/domainMechanics.ts'
import { pcCommandProblem, pcCommandStamp } from '../../store/pcCommandGuard.ts'
import { dreadTraumaUseProblem } from '../../rules/dreadTrauma.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { DREAD_ADVANCED_CARDS, dreadCardTypeCorrection, type DreadAdvancedMechanic, type DreadSpellMechanic, type DreadStateMechanic } from '../../rules/dreadCatalog.ts'
import { BOOST_MANUAL, domainMasteries, isBoostCard, isMasteryCard, isVitalityCard, MASTERY_MANUAL, VITALITY_RECEIPT } from '../../rules/coreDomainCards.ts'
import { Icon } from '../ui/Icon.tsx'
import { cardTypeLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

const SharedTraumaDialog = lazy(() => import('./SharedTraumaDialog.tsx'))
const DreadChainsDialog = lazy(() => import('./DreadChainsDialog.tsx'))
const DreadAdvancedSpellDialog = lazy(() => import('./DreadAdvancedSpellDialog.tsx').then((m) => ({ default: m.DreadAdvancedSpellDialog })))
const DreadStateDialog = lazy(() => import('./DreadStateDialog.tsx').then((m) => ({ default: m.DreadStateDialog })))
const VitalityDialog = lazy(() => import('./VitalityDialog.tsx').then((m) => ({ default: m.VitalityDialog })))

const USAGE_IT = { session: t('una volta a sessione'), longRest: t('una volta per riposo lungo'), rest: t('una volta per riposo') } as const

export function DomainCardsPanel({ pc }: { pc: PC }) {
  const library = useStore((s) => s.domainCards)
  const party = useStore((s) => s.pcs)
  const { updatePc, actPcCard } = useStore.getState()
  const [adding, setAdding] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [custom, setCustom] = useState(false)
  const [moving, setMoving] = useState<{ cardId: string; free: boolean } | null>(null)
  const [pendingId, setPendingId] = useState('')
  const cls = classInfo(pc.classId)
  const loadout = pc.domainCards.filter((d) => d.inLoadout)
  const vault = pc.domainCards.filter((d) => !d.inLoadout && !d.permanentVault)
  const retired = pc.domainCards.filter((d) => d.permanentVault)
  const capacity = effectiveLoadoutMax(pc)
  const loadoutFull = capacity.max === undefined || loadoutCount(loadout) >= capacity.max

  const setCards = (domainCards: PcDomainCard[]) => updatePc(pc.id, { domainCards })

  function addCard(card: DomainCard) {
    if (pendingId) {
      const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
      const result = fresh ? fulfillDomainChoice(fresh, pendingId, card, () => uid('pcc')) : { problem: t('Personaggio non disponibile.') }
      if (result.problem) void notify(result.problem, { kind: 'warning' })
      else if (result.pc) updatePc(pc.id, result.pc)
      setPendingId('')
      return
    }
    setCards([...pc.domainCards, { id: uid('pcc'), card, inLoadout: loadoutExempt({ card }) || !loadoutFull, exhausted: false, tokens: 0 }])
  }

  function move(cardId: string, retire = false) {
    const error = actPcCard(pc.id, { kind: retire ? 'retire' : 'vault', cardId })
    if (error) void notify(error, { kind: 'warning' })
  }

  const pending = pc.pendingDomainChoices?.find((s) => s.id === pendingId)
  const options = pending ? cardsForChoice(pc, pending, library).map((card) => ({ card, owned: false, takenBy: [] as string[] })) : showAll
    ? library.map((card) => ({ card, owned: pc.domainCards.some((d) => d.card.id === card.id), takenBy: [] as string[] }))
    : availableCards(pc, library, party)

  return (
    <div className="panel stack">
      {capacity.problem && <p role="alert">{capacity.problem}</p>}
      {pc.reanimatedLoadoutMax !== undefined && !capacity.problem && <small className="muted">{t('Dotazione del Rianimato: capacità {max}/5. Ogni mossa dedicata durante un riposo recupera un posto; le carte in riserva conservano i propri usi.', { max: capacity.max })}</small>}
      <div className="row between">
        <h3>{t('Carte dominio')}</h3>
        <span className="row tight">
          <button className="small primary" onClick={() => setAdding(true)}>
            {t('+ Carta')}
          </button>
          <button className="small ghost" onClick={() => setCustom(true)}>
            {t('Personalizzata')}
          </button>
        </span>
      </div>
      <small className="muted">
        {t('Domini: {join}', { join: cls.domains.map(domainLabel).join(' + ') })}
        {pc.multiclassDomain ? t(' + {domainLabel} (multiclasse, fino al liv. {ceil})', { domainLabel: domainLabel(pc.multiclassDomain), ceil: Math.ceil(pc.level / 2) }) : ''}{' '}{t('· carte fino al livello {level}. Scambi gratis all\'inizio di un riposo o salendo di livello; fuori dal riposo il richiamo costa Stress.', { level: pc.level })}
      </small>
      <label className="field" style={{ maxWidth: 260 }}>
        <span>{t('Dominio da multiclasse')}</span>
        <select value={pc.multiclassDomain} onChange={(e) => updatePc(pc.id, { multiclassDomain: e.target.value })}>
          <option value="">{t('— nessuno —')}</option>
          {(pc.multiclass ? multiclassDomains(pc, pc.multiclass.classId) : DOMAINS.filter((d) => !cls.domains.includes(d))).map((d) => (
            <option key={d} value={d}>
              {domainLabel(d)}
            </option>
          ))}
        </select>
      </label>

      {!!pc.pendingDomainChoices?.length && <div className="callout stack tight"><b>{t('Scelte dominio rinviate ({pendingDomainChoicesCount}', { pendingDomainChoicesCount: pc.pendingDomainChoices.length })})</b>{pc.pendingDomainChoices.map((slot, i) => <div className="row between" key={slot.id}><span>{t('Livello {level} · carta ≤ {maxLevel} · scelta {n}', { level: slot.level, maxLevel: slot.maxLevel, n: i + 1 })}</span><button className="small" onClick={() => { setPendingId(slot.id); setAdding(true) }}>{t('Scegli la carta dovuta…')}</button></div>)}</div>}

      <h4>
        {t('Dotazione ({loadoutCount}', { loadoutCount: loadoutCount(loadout) })}/{capacity.max ?? '?'}{loadout.some(loadoutExempt) ? t(' + Famigerato') : ''})
      </h4>
      {loadout.length === 0 && <p className="muted">{t('Nessuna carta attiva.')}</p>}
      {loadout.map((d) => (
        <CardRow key={d.id} d={d}>
          <button className="small ghost" disabled={loadoutExempt(d)} onClick={() => move(d.id)}>
            {t('→ Riserva')}
          </button>
        </CardRow>
      ))}

      <h4>{t('Riserva ({vaultCount}', { vaultCount: vault.length })})</h4>
      {vault.length === 0 && <p className="muted">{t('Nessuna carta in riserva.')}</p>}
      {vault.map((d) => (
        <CardRow key={d.id} d={d}>
          <button className="small" onClick={() => setMoving({ cardId: d.id, free: true })} title={t('Contesto dichiarato dal GM: inizio riposo o salita di livello')}>
            {t('Scambio gratuito…')}
          </button>
          <button className="small fear" onClick={() => setMoving({ cardId: d.id, free: false })} title={t('Fuori dal riposo: scegli contestualmente la carta da scambiare')}>
            {t('Richiama (−{recallCost} Stress)', { recallCost: d.card.recallCost })}
          </button>
          <button className="small ghost" onClick={async () => {
            if (await confirmDialog({ title: t('Ritirare definitivamente {name}?', { name: d.card.name }), message: t('Solo se un privilegio lo richiede. La carta resta registrata, ma non potrai più rimetterla in dotazione né acquisirla di nuovo.'), confirmLabel: t('Ritira definitivamente'), danger: true })) move(d.id, true)
          }}>{t('Ritira definitivamente…')}</button>
          <button className="small ghost" onClick={async () => (await confirmDialog({ title: t('Togliere {name}?', { name: d.card.name }), confirmLabel: t('Togli'), danger: true })) && setCards(pc.domainCards.filter((x) => x.id !== d.id))} aria-label={t('Togli {name}', { name: d.card.name })}>
            <Icon name="close" />
          </button>
        </CardRow>
      ))}

      {!!retired.length && <><h4>{t('Ritirate definitivamente ({retiredCount}', { retiredCount: retired.length })})</h4><small className="muted">{t('Fuori dal gioco, non richiamabili né acquisibili di nuovo. La registrazione viene conservata anche negli export e nelle copie pulite.')}</small>{retired.map((d) => <CardRow d={d} key={d.id}><span className="tag warn">{t('Ritiro permanente')}</span></CardRow>)}</>}
      {moving && <CardMoveDialog pcId={pc.id} cardId={moving.cardId} free={moving.free} onClose={() => setMoving(null)} />}

      {adding && (
        <PickerModal
          title={t('Nuova carta per {name}', { name: pc.name })}
          items={options.map(({ card, owned, takenBy }) => ({
            id: card.id,
            title: card.name,
            subtitle: t('Liv. {level} · {domainLabel} · {cardTypeLabel} · richiamo {recallCost}', { level: card.level, domainLabel: domainLabel(card.domain), cardTypeLabel: cardTypeLabel(card.type), recallCost: card.recallCost }),
            detail: card.text,
            disabled: owned,
            tags: (
              <>
                {owned && <span className="tag ok">{t('già presa')}</span>}
                {takenBy.length > 0 && <span className="tag warn">{t('anche {join}', { join: takenBy.join(', ') })}</span>}
              </>
            ),
          }))}
          empty={
            library.length === 0
              ? t('Nessuna carta nel compendio: importale dal PDF (Compendio → Importa) o crea una carta personalizzata.')
              : t('Nessuna carta disponibile per domini e livello di questo PG.')
          }
          footer={!pending &&
            <label>
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />{' '}{t('Mostra tutti i domini e livelli')}
            </label>
          }
          onPick={(id) => {
            addCard(library.find((c) => c.id === id)!)
            setAdding(false)
          }}
          onClose={() => { setAdding(false); setPendingId('') }}
        />
      )}
      {custom && (
        <CustomCardModal
          defaultDomain={cls.domains[0]}
          onSave={(card) => {
            addCard(card)
            setCustom(false)
          }}
          onClose={() => setCustom(false)}
        />
      )}
    </div>
  )
}

function CardMoveDialog({ pcId, cardId, free, onClose }: { pcId: string; cardId: string; free: boolean; onClose: () => void }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === pcId))
  const [replaceId, setReplaceId] = useState('')
  const [memory, setMemory] = useState(false)
  const [mnemonic, setMnemonic] = useState(false)
  const [context, setContext] = useState<'rest' | 'levelUp' | 'gm'>('rest')
  const [problem, setProblem] = useState('')
  const card = pc?.domainCards.find((d) => d.id === cardId)
  if (!pc || !card) return <Modal title={t('Carta non disponibile')} onClose={onClose}><p>{t('La scheda è cambiata. Chiudi e scegli una carta disponibile.')}</p></Modal>
  const active = pc.domainCards.filter((d) => d.inLoadout && !d.permanentVault && !loadoutExempt(d))
  // Mnemoniche (armatura Hope & Fear): una volta per scena il richiamo non costa Stress
  const mnemonicAvailable = !free && !card.inLoadout && hfArmorUseAvailable(pc, 'mnemonic'), useMnemonic = mnemonic && mnemonicAvailable
  const price = free || useMnemonic ? 0 : recallPrice(card, memory)
  const capacity = effectiveLoadoutMax(pc)
  const full = !loadoutExempt(card) && (capacity.max === undefined || loadoutCount(active) >= capacity.max)
  return <Modal title={`${free ? t('Scambio gratuito') : t('Richiamo')} — ${card.card.name}`} onClose={onClose}>
    {capacity.problem && <p role="alert">{capacity.problem}</p>}
    <p>{free ? t('Il GM conferma il contesto gratuito. Fuori da questi casi usa il richiamo a pagamento.') : t('Costo: {price} Stress. Caselle libere: {n}.', { price, n: pc.stressMax - pc.stressMarked })}{' '}{t('Segnalini, esaurimento ed effetti attivi non vengono azzerati.')}</p>
    {free && <label className="field">{t('Contesto dello scambio gratuito')}<select value={context} onChange={(e) => setContext(e.target.value as typeof context)}><option value="rest">{t('Inizio riposo, prima delle mosse')}</option><option value="levelUp">{t('Salita di livello')}</option><option value="gm">{t('Correzione esplicita GM')}</option></select></label>}
    <label className="field">{t('Carta da mettere in riserva')}<select value={replaceId} onChange={(e) => setReplaceId(e.target.value)}><option value="">{full ? t('Scegli la carta uscente…') : t('Nessuna: c’è spazio in dotazione')}</option>{active.map((d) => <option key={d.id} value={d.id}>{d.card.name}</option>)}</select></label>
    {!free && memoryAvailable(pc) && card.card.recallCost > 0 && !useMnemonic && <label><input type="checkbox" checked={memory} onChange={(e) => setMemory(e.target.checked)} />{t('Memoria Perfetta: −1 Stress al richiamo (una volta per riposo)')}</label>}
    {mnemonicAvailable && <label><input type="checkbox" checked={mnemonic} onChange={(e) => setMnemonic(e.target.checked)} />{t('Mnemoniche: richiamo senza Costo di Richiamo (una volta per scena)')}</label>}
    {problem && <p role="alert">{problem}</p>}
    <div className="row"><button className="primary" disabled={!!capacity.problem || (full && !replaceId) || price > pc.stressMax - pc.stressMarked || !!card.permanentVault} onClick={() => {
      const error = useMnemonic ? runDomainAction((s) => {
        const owner = s.pcs.find((p) => p.id === pc.id)
        if (!owner) return { problem: t('Personaggio non più disponibile.') }
        const used = applyHfArmor(owner, { kind: 'mnemonic', cardId, eventId: `mnemonic:${crypto.randomUUID()}`, confirmed: true })
        if (!used.pc) return { problem: used.problem ?? t('Mnemoniche non disponibile.') }
        const moved = moveDomainCard(used.pc, { kind: 'free', cardId, replaceId: replaceId || undefined, context: 'gm' })
        if (!moved.pc) return { problem: moved.problem ?? t('Richiamo non disponibile.') }
        return { pcs: s.pcs.map((p) => p.id === owner.id ? moved.pc! : p), note: t('{note} {name} richiamata in dotazione.', { note: used.note, name: card.card.name }) }
      }) : useStore.getState().actPcCard(pc.id, free ? { kind: 'free', cardId, replaceId: replaceId || undefined, context } : { kind: 'recall', cardId, replaceId: replaceId || undefined, memory })
      if (error) setProblem(error)
      else onClose()
    }}>{free ? t('Conferma scambio gratuito') : t('Conferma richiamo')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
  </Modal>
}

function CardRow({ d, children }: { d: PcDomainCard; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [traumaOpen, setTraumaOpen] = useState(false)
  const [chainsOpen, setChainsOpen] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [vitalityOpen, setVitalityOpen] = useState(false)
  const pc = useStore((s) => s.pcs.find((p) => p.domainCards.some((x) => x.id === d.id)))
  const inParty = useStore((s) => !!pc && pcsInPlay(s.pcs, s.campaign).some((p) => p.id === pc.id))
  const updatePc = useStore((s) => s.updatePc)
  const usage = cardUsage(d.card.text)
  const binding = d.mechanic ?? domainMechanicFor(d.card), verified = binding ? DOMAIN_MECHANIC_INFO[binding] : undefined
  const correctedType = dreadCardTypeCorrection(d.card)
  const patch = (p: Partial<PcDomainCard>) => pc && updatePc(pc.id, { domainCards: pc.domainCards.map((x) => (x.id === d.id ? { ...x, ...p } : x)) })
  const act = (move: Parameters<ReturnType<typeof useStore.getState>['actPcCard']>[1]) => { if (pc) { const error = useStore.getState().actPcCard(pc.id, move); if (error) void notify(error, { kind: 'warning' }) } }
  return (
    <div className={`card ${d.exhausted ? 'defeated' : ''}`} style={{ padding: '0.45rem 0.7rem' }}>
      <div className="row between">
        <span className="row tight">
          <b>{d.card.name}</b>
          <span className="tag">{domainLabel(d.card.domain)}</span>
          <span className="tag">{t('liv. {level}', { level: d.card.level })}</span>
          <span className="tag">{cardTypeLabel(correctedType ?? d.card.type)}</span>
          {d.usage ? <span className="tag hope">{Math.max(0, d.usage.max - d.usage.used)}/{d.usage.max} · {REFRESH_LABEL[d.usage.refresh]}</span> : usage && <span className="tag hope">{USAGE_IT[usage]}</span>}
        </span>
        <span className="row tight">
          <button className="small ghost" onClick={() => setOpen(!open)}>
            {open ? t('Chiudi') : t('Testo')}
          </button>
          {children}
          {!d.permanentVault && !d.mechanic && <button className="small ghost" onClick={() => setRulesOpen(true)}>{t('Limiti e costi…')}</button>}
        </span>
      </div>
      {open && <p style={{ whiteSpace: 'pre-line', margin: '0.3rem 0' }}>{d.card.text || <i className="muted">{t('Nessun testo.')}</i>}</p>}
      {pc && <CoreCardControls pc={pc} card={d} />}
      {pc && <CoreCardActionPanel pcId={pc.id} cardId={d.id} />}
      {correctedType && <small className="muted">{t('Errata: questa carta è una capacità. Gli automatismi seguono il tipo corretto.')}</small>}
      {pc && !d.permanentVault && isVitalityCard(d.card) && <button className="small" disabled={pc.resources?.some((r) => r.id === VITALITY_RECEIPT)} onClick={() => setVitalityOpen(true)}>{t('Vitalità · scegli due benefici permanenti…')}</button>}
      {pc && isMasteryCard(d.card) && <><small className="muted">{t('Padronanza:')}{' '}{domainMasteries(pc).some((m) => m.name === d.card.name) ? t('bonus fissi attivi nelle statistiche (4 o più carte del dominio in dotazione)') : t('bonus fissi inattivi: servono la carta e almeno 4 carte del dominio in dotazione')}{t('; gli altri benefici si usano con i comandi della carta.')}</small>
        <label><input type="checkbox" checked={!!pc.resources?.some((r) => r.id === `${MASTERY_MANUAL}${d.id}` && r.current > 0)} onChange={(e) => act({ kind: 'masteryManual', cardId: d.id, alreadyIncluded: e.target.checked })} />{t('Bonus della Padronanza già incluso manualmente')}</label></>}
      {pc && isBoostCard(d.card) && <label><input type="checkbox" checked={!!pc.resources?.some((r) => r.id === BOOST_MANUAL && r.current > 0)} onChange={(e) => act({ kind: 'boostManual', cardId: d.id, alreadyIncluded: e.target.checked })} />{t('Bonus di Armatura Rinforzata già incluso manualmente')}</label>}
      {vitalityOpen && pc && <Suspense fallback={<p role="status">{t('Apro Vitalità…')}</p>}><VitalityDialog pcId={pc.id} cardId={d.id} onClose={() => setVitalityOpen(false)} /></Suspense>}
      {!d.permanentVault && verified && <label><input type="checkbox" checked={!!d.mechanic} onChange={async (e) => {
        const enabled = e.target.checked, stamp = pcCommandStamp()
        const yes = await confirmDialog({ title: enabled ? t('Attivare gli automatismi di {name}?', { name: verified.name }) : t('Disattivare gli automatismi della carta?'), message: enabled ? t('{activate} Gli eventuali limiti e costi generici di questa carta vengono sostituiti e il segno «usata» rimosso; segnalini, risorse ed effetti restano intatti. Puoi annullare la modifica con Undo.', { activate: verified.activate }) : t('Il bonus calcolato e il comando dedicato non saranno più attivi. I valori base non cambiano; nessuna risorsa o casella viene ricaricata.'), confirmLabel: enabled ? t('Attiva automatismi') : t('Disattiva automatismi') })
        if (!yes) return
        const changed = pcCommandProblem(stamp)
        if (changed) return void notify(changed, { kind: 'warning' })
        act({ kind: 'mechanic', cardId: d.id, enabled, confirmed: true })
      }} />{t('Automatismi verificati · {name}', { name: verified.name })}</label>}
      {d.mechanic && verified && <small className="muted">{verified.detail}</small>}
      {pc && activeDomainMechanic({ domainCards: [d] }, 'dread-shared-trauma') && <div className="stack tight">
        <button className="small" disabled={!inParty || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || !!dreadTraumaUseProblem(pc)} onClick={() => setTraumaOpen(true)}>{t('Trauma Condiviso · trasferisci PF…')}</button>
        {dreadTraumaUseProblem(pc) && <small>{dreadTraumaUseProblem(pc)}</small>}
      </div>}
      {pc && activeDomainMechanic({ domainCards: [d] }, 'dread-chains') && <button className="small" disabled={!inParty} onClick={() => setChainsOpen(true)}>{t('Catene della Sofferenza…')}</button>}
      {pc && d.mechanic && d.mechanic in DREAD_ADVANCED_CARDS && activeDomainMechanic({ domainCards: [d] }, d.mechanic) && <button className="small" disabled={!inParty} onClick={() => setAdvancedOpen(true)}>{DREAD_ADVANCED_CARDS[d.mechanic as DreadAdvancedMechanic].name}…</button>}
      {d.inLoadout && (
        <div className="row tight">
          {!d.mechanic && (d.usage ? <><button className="small" disabled={d.exhausted} onClick={() => act({ kind: 'use', cardId: d.id })}>{t('Usa {name}', { name: d.card.name })}</button><button className="small ghost" onClick={async () => { if (await confirmDialog({ title: t('Ricarica manuale della carta?'), message: t('Correzione del GM: non cambia la durata degli effetti già applicati.'), confirmLabel: t('Conferma ricarica') })) act({ kind: 'resetUsage', cardId: d.id, confirmed: true }) }}>{t('Ricarica manuale…')}</button></> : <label>
            <input type="checkbox" checked={d.exhausted} onChange={(e) => patch({ exhausted: e.target.checked })} />{' '}{t('usata')}
          </label>)}
          <span className="muted">{t('segnalini')}</span>
          <button className="small ghost" onClick={() => patch({ tokens: Math.max(0, d.tokens - 1) })} aria-label={t('{name}: togli un segnalino', { name: d.card.name })}>
            −
          </button>
          <b>{d.tokens}</b>
          <button className="small ghost" onClick={() => patch({ tokens: d.tokens + 1 })} aria-label={t('{name}: aggiungi un segnalino', { name: d.card.name })}>
            +
          </button>
        </div>
      )}
      {!!pc?.effects?.length && <details><summary>{t('Effetti collegati ({count}', { count: pc.effects.filter((e) => e.cardId === d.id).length })})</summary><small>{t('Spostare o esaurire la carta non interrompe automaticamente questi effetti; ciascuno conserva la sua durata.')}</small>{pc.effects.map((e) => <div className="row between" key={e.id}><span>{e.name}{e.cardId && e.cardId !== d.id ? t(' · già collegato a un’altra carta') : ''}</span><button className="small ghost" onClick={() => act({ kind: 'linkEffect', cardId: d.id, effectId: e.id, unlink: e.cardId === d.id })}>{e.cardId === d.id ? t('Scollega') : t('Collega')}</button></div>)}</details>}
      {rulesOpen && pc && <CardUsageDialog pcId={pc.id} card={d} onClose={() => setRulesOpen(false)} />}
      {traumaOpen && pc && <Suspense fallback={<p role="status">{t('Apro Trauma Condiviso…')}</p>}><SharedTraumaDialog actorId={pc.id} cardId={d.id} onClose={() => setTraumaOpen(false)} /></Suspense>}
      {chainsOpen && pc && <Suspense fallback={<p role="status">{t('Apro Catene della Sofferenza…')}</p>}><DreadChainsDialog actorId={pc.id} cardId={d.id} onClose={() => setChainsOpen(false)} /></Suspense>}
      {advancedOpen && pc && d.mechanic && d.mechanic in DREAD_ADVANCED_CARDS && <Suspense fallback={<p role="status">{t('Apro la carta…')}</p>}>{DREAD_ADVANCED_CARDS[d.mechanic as DreadAdvancedMechanic].group === 'spell' ? <DreadAdvancedSpellDialog pcId={pc.id} mechanic={d.mechanic as DreadSpellMechanic} onClose={() => setAdvancedOpen(false)} /> : <DreadStateDialog pcId={pc.id} mechanic={d.mechanic as DreadStateMechanic} onClose={() => setAdvancedOpen(false)} />}</Suspense>}
    </div>
  )
}

export function CustomCardModal({ defaultDomain, onSave, onClose }: { defaultDomain: string; onSave: (c: DomainCard) => void; onClose: () => void }) {
  const homebrewDomains = useStore((s) => s.homebrew?.domains)
  const [c, setC] = useState<DomainCard>({ id: uid('card'), name: '', domain: defaultDomain, level: 1, type: 'Ability', recallCost: 0, text: '', source: 'custom' })
  const set = (patch: Partial<DomainCard>) => setC({ ...c, ...patch })
  return (
    <Modal title={t('Carta dominio personalizzata')} onClose={onClose}>
      <div className="fields">
        <Field label={t('Nome')}>
          <input autoFocus value={c.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label={t('Dominio')}>
          <input list="domain-list" value={c.domain} onChange={(e) => set({ domain: e.target.value })} />
          <datalist id="domain-list">
            {DOMAINS.map((d) => (
              <option key={d} value={d} label={domainLabel(d)} />
            ))}
            {homebrewDomains?.map((d) => <option key={d.id} value={d.name} />)}
          </datalist>
        </Field>
        <NumberField label={t('Livello')} value={c.level} min={1} max={10} onChange={(n) => set({ level: Math.min(10, Math.max(1, n)) })} />
        <Field label={t('Tipo')}>
          <select value={c.type} onChange={(e) => set({ type: e.target.value as DomainCardType })}>
            {(Object.keys(CARD_TYPE_IT) as DomainCardType[]).map((cardType) => (
              <option key={cardType} value={cardType}>
                {cardTypeLabel(cardType)}
              </option>
            ))}
          </select>
        </Field>
        <NumberField label={t('Costo di richiamo')} value={c.recallCost} min={0} onChange={(n) => set({ recallCost: Math.max(0, n) })} />
      </div>
      <Field label={t('Testo')}>
        <textarea rows={5} value={c.text} onChange={(e) => set({ text: e.target.value })} />
      </Field>
      <div className="row">
        <button className="primary" disabled={!c.name.trim()} onClick={() => onSave(c)}>
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}
