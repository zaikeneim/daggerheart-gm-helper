import { useState } from 'react'
import { unlimitedColossusTags } from '../rules/cooperation.ts'
import { dreadMasteryAvailable, dreadStateActive } from '../rules/dreadStates.ts'
import { addDamageBonus } from '../rules/beastform.ts'
import type { LogEntry, PC } from '../types.ts'
import { cooperationBurdenIds, cooperativeAttackers, cooperativeDamageForTarget, cooperationSignature, prepareCooperation, settleCooperation, combinedDamage, tagCost, canEnchantHelp, swapCooperativeDice, ENCHANTED_HELP, type CooperationDraft, type CooperationMode, type CooperativeActor, type CooperativeEuphoria } from '../rules/cooperation.ts'
import { classUses } from '../rules/classActions.ts'
import { outcomeOf, type DamageRoll, type DualityResult } from '../rules/dice.ts'
import { dynamicTicks, tickCountdown } from '../rules/countdown.ts'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { LOG_LIMIT, uid, useStore } from '../store/useStore.ts'
import { pcsInPlay } from '../rules/party.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { FearConversionOptions } from './pc/FearConversionOptions.tsx'
import type { CooperationConversion } from '../rules/cooperationConversion.ts'
import { canTrueStrike, trueStrikeSpent } from '../rules/trueStrike.ts'
import { COOPERATIVE_MOMENTS, cooperativeAttackMoments, cooperativeMomentContext, resolveCooperativeAttackMoment } from '../rules/cooperativeAssassin.ts'
import type { AttackMomentContext, AttackMomentRequest } from '../rules/attackMoments.ts'
import { AttackMomentDialog } from './AttackMomentDialog.tsx'
import { CooperativeActorFields } from './pc/CooperativeActorFields.tsx'
import { CooperativeAfterRollOptions } from './pc/CooperativeAfterRollOptions.tsx'
import type { CooperativeAdjustments } from '../rules/cooperativeResources.ts'
import { outcomeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'
import { ResolutionSurface } from '../features/table/components/ResolutionSurface.tsx'

const actor = (id: string): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, tactician: false })
export function CooperationDialog({ onClose, inline = false }: { onClose: () => void; inline?: boolean }) {
  const pcs = usePcsInPlay()
  const [mode, setMode] = useState<CooperationMode>('help')
  const [actors, setActors] = useState<CooperativeActor[]>(pcs.slice(0, 2).map((p) => actor(p.id)))
  const [difficulty, setDifficulty] = useState(15), [confirmed, setConfirmed] = useState(false)
  const [table, setTable] = useState(false), [draft, setDraft] = useState<CooperationDraft | null>(null)
  const [chosen, setChosen] = useState(0), [problem, setProblem] = useState(''), [done, setDone] = useState(false)
  const [burdens, setBurdens] = useState<Record<string, 'stress' | 'fear'>>({})
  // Assassino: Colpo Preciso sull'esito tenuto, contributi di danno per autore e capacità già risolte
  const [trueStrike, setTrueStrike] = useState(false), [finalRoll, setFinalRoll] = useState<DualityResult | null>(null)
  const [contributions, setContributions] = useState<DamageRoll[]>([]), [moments, setMoments] = useState<Record<string, AttackMomentContext>>({}), [momentFor, setMomentFor] = useState('')
  const [clockIds, setClockIds] = useState<string[]>([])
  const clocks = useStore((s) => s.countdowns)
  const campaign = useStore((s) => s.campaign)
  const combat = useStore((s) => s.combat)
  const [expressions, setExpressions] = useState<[string, string]>(['', '']), [damageType, setDamageType] = useState<'phy' | 'mag'>('phy')
  const [damage, setDamage] = useState<number | null>(null)
  const [damageTargetId, setDamageTargetId] = useState(''), [avatarDamageDice, setAvatarDamageDice] = useState<number[]>([])
  const [suppressFearIds, setSuppressFearIds] = useState<string[]>([])
  const [damageBonuses, setDamageBonuses] = useState<number[]>([])
  const [euphoria, setEuphoria] = useState<CooperativeEuphoria[]>([])
  const [keyDamage, setKeyDamage] = useState<CooperativeEuphoria[]>([])
  const [pairedDamage, setPairedDamage] = useState<CooperativeEuphoria[]>([])
  // Ebrezza e Chiave includono già il bonus Accoppiato: il danno solo Accoppiato vale quando mancano gli altri.
  const generatedDamage = [...euphoria, ...keyDamage, ...pairedDamage]
  const [extraDamage, setExtraDamage] = useState<[string, string]>(['', ''])
  const [swapHelperId, setSwapHelperId] = useState('')
  const [commandStamp, setCommandStamp] = useState<string | null>(null)
  const [conversions, setConversions] = useState<CooperationConversion[]>([])
  const [appliedRolls, setAppliedRolls] = useState<DualityResult[] | null>(null)
  const [adjustments, setAdjustments] = useState<CooperativeAdjustments>({})
  const damageOwners = draft?.request.actors.slice(0, mode === 'tag' ? 2 : 1).map((a) => draft.pcs.find((p) => p.id === a.id)!) ?? []
  const damageTarget = combat?.adversaries.find((a) => a.id === damageTargetId)
  const targetDamage = contributions.length ? cooperativeDamageForTarget(contributions, damageOwners, damageTarget) : null
  const displayDamage = damage === null ? null : targetDamage?.total ?? damage
  const enchanters = actors.slice(1).map((a) => pcs.find((p) => p.id === a.id)).filter((p) => p && canEnchantHelp(p))
  const edit = (i: number, patch: Partial<CooperativeActor>) => { setActors(actors.map((a, n) => n === i ? { ...a, ...patch } : a)); setDraft(null); setProblem('') }
  const reset = () => { setDraft(null); setDone(false); setDamage(null); setProblem(''); setConversions([]); setAppliedRolls(null); setEuphoria([]); setKeyDamage([]); setPairedDamage([]); setExtraDamage(['', '']) }
  const prepare = () => {
    setAdjustments({})
    const state = useStore.getState(), stamp = rollCommandStamp(), changed = rollCommandProblem(stamp), party = pcsInPlay(state.pcs, state.campaign)
    if (changed || actors.some((a) => !party.some((p) => p.id === a.id))) { setDraft(null); return setProblem(changed ?? t('Un partecipante non è più nel gruppo in gioco.')) }
    const result = prepareCooperation(state.pcs, { mode, actors: actors.map((a) => ({ ...a, table: table ? a.table ?? { hope: 0, fear: 0 } : undefined })), difficulty, confirmed, id: `coop-${crypto.randomUUID()}` }, undefined, state.campaign, state.combat, state.fear)
    setCommandStamp(result.draft ? stamp : null)
    setProblem(result.problem ?? ''); setDraft(result.draft ?? null); setChosen(0); setSwapHelperId(''); setConversions([]); setAppliedRolls(null); setBurdens({}); setTrueStrike(false); setFinalRoll(null); setContributions([]); setMoments({}); setSuppressFearIds([]); setAvatarDamageDice([])
  }
  const apply = () => {
    if (!draft || done) return
    const changed = commandStamp ? rollCommandProblem(commandStamp) : t('Prepara nuovamente il tiro.')
    if (changed) return setProblem(changed)
    const state = useStore.getState(), result = settleCooperation(draft, state.pcs, chosen, Math.random, { ...adjustments, swapHelperId: swapHelperId || undefined, conversions, eligibleIds: pcsInPlay(state.pcs, state.campaign).map((p) => p.id), burdens, suppressFearIds, ...(trueStrike ? { trueStrikeId: draft.request.actors[mode === 'tag' ? chosen : 0].id } : {}) }, state.campaign, state.combat, state.fear)
    if (!result.pcs || !result.roll) return setProblem(result.problem ?? t('Tiro non disponibile.'))
    const r = result.roll, lead = pcs.find((p) => p.id === actors[0].id)!, outcome = outcomeOf(!!r.success, r.withHope, r.crit)
    const who = mode === 'tag' ? actors.map((a) => pcs.find((p) => p.id === a.id)?.name).join(' + ') : lead.name
    const text = `${mode === 'help' ? t('Aiuto') : mode === 'group' ? t('Tiro di Gruppo') : t('Tiro Combinato')}: ${who}, ${r.total} vs ${difficulty}, ${outcomeLabel(outcome)}${result.notes?.length ? ` · ${result.notes.join('; ')}` : ''}`
    const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'roll', text, data: { roll: { pcId: lead.id, who, outcome: r.crit ? 'crit' : r.withHope ? 'hope' : 'fear', reaction: false }, fear: result.fear } }
    useStore.setState({ pcs: result.pcs, fear: Math.min(12, state.fear + (result.fear ?? 0)),
      countdowns: state.countdowns.map((c) => clockIds.includes(c.id) ? tickCountdown(c, dynamicTicks(c, outcome)).countdown : c),
      lastRoll: { who, total: r.total, hope: r.hope, fear: r.fear, kind: r.crit ? 'crit' : r.withHope ? 'hope' : 'fear', label: t('Tiro cooperativo'), reaction: false, ts: Date.now() },
      log: [entry, ...state.log].slice(0, LOG_LIMIT),
    })
    const boosted = result.euphoria ?? []
    setEuphoria(boosted)
    setKeyDamage(result.keyDamage ?? [])
    setPairedDamage(result.pairedDamage ?? [])
    const generated = [...boosted, ...result.keyDamage ?? [], ...result.pairedDamage ?? []]
    setExpressions((previous) => previous.map((expression, i) => generated.find((attack) => attack.pcId === actors[i]?.id)?.damage ?? expression) as [string, string])
    if (mode !== 'tag' && generated.length) setDamageType(generated[0].type === 'mag' ? 'mag' : 'phy')
    setAppliedRolls(result.rolls ?? null); setFinalRoll(result.roll); setDone(true); setCommandStamp(rollCommandStamp())
  }
  /** Contributo dell'autore: Combinato, il suo dado; Aiuto e Gruppo, il solo attacco del leader */
  const contributionIndex = (id: string) => mode === 'tag' ? actors.findIndex((a) => a.id === id) : 0
  const momentContext = (id: string): AttackMomentContext | undefined => {
    const owner = pcs.find((p) => p.id === id), contribution = contributions[contributionIndex(id)]
    if (!draft || !finalRoll || !owner || !contribution) return undefined
    return moments[id] ?? cooperativeMomentContext(draft, owner, finalRoll, contribution, damageType, combat?.id)
  }
  const applyMoment = (id: string, request: AttackMomentRequest): string | null => {
    const changed = commandStamp ? rollCommandProblem(commandStamp) : t('Prepara nuovamente il tiro.')
    if (changed) return changed
    const context = momentContext(id)
    if (!context) return t('Contributo di danno non più disponibile.')
    const state = useStore.getState()
    const result = resolveCooperativeAttackMoment(state.pcs, state.combat, context, request, Math.random, pcsInPlay(state.pcs, state.campaign), state.campaign)
    if (!result.context || !result.pcs) return result.problem ?? t('Capacità non disponibile.')
    useStore.setState({ pcs: result.pcs, ...(result.combat ? { combat: result.combat } : {}) })
    if (result.note) state.addLog('note', result.note)
    const next = contributions.map((c, n) => n === contributionIndex(id) ? result.context!.damage : c)
    setMoments({ ...moments, [id]: result.context }); setContributions(next); setDamage(next.reduce((sum, c) => sum + c.total, 0)); setCommandStamp(rollCommandStamp())
    return null
  }
  return <ResolutionSurface inline={inline} title={t('Cooperazione al tavolo')} onClose={onClose} wide>
    <p className="muted">{t('Aiuto: paga chi aiuta, si tiene il dado di vantaggio più alto. Gruppo: reazioni degli alleati, poi tiro del leader. Combinato: scegliete un solo esito completo per entrambi.')}</p>
    <fieldset disabled={done} className="stack">
      <label>{t('Modalità')}<select aria-label={t('Modalità')} value={mode} onChange={(e) => { setMode(e.target.value as CooperationMode); setActors(actors.map((a) => ({ ...a, tactician: false, useMasteryBonus: false, victoryKey: undefined, euphoriaWeapon: undefined, quickFire: undefined, colossusTargetId: undefined, sixShotsWeaponId: undefined, lineOfSightWeaponId: undefined, pairedWeaponId: undefined }))); reset() }}><option value="help">{t('Aiutare un alleato')}</option><option value="group">{t('Tiro di Gruppo')}</option><option value="tag">{t('Tiro Combinato')}</option></select></label>
      <div className="row"><label>{t('Difficoltà del tiro')}<input type="number" min={1} value={difficulty} onChange={(e) => { setDifficulty(+e.target.value); setDraft(null) }} /></label><label className="row"><input type="checkbox" checked={table} onChange={(e) => { setTable(e.target.checked); setDraft(null) }} />{t('Dadi della Dualità al tavolo')}</label></div>
      {actors.some((a, i) => (i === 0 || mode === 'tag') && pcs.some((p) => p.id === a.id && dreadStateActive(p, 'dread-dread-avatar'))) && <small>{t('Avatar: 1 Speranza prima dell’azione e delle Esperienze di ogni possessore coinvolto; senza riserva la forma termina. I d6 entrano nel danno del solo possessore; Tormento richiede il bersaglio dei danni.')}</small>}
      {actors.map((a, i) => <CooperativeActorFields key={i} actor={a} index={i} mode={mode} leadSpell={!!actors[0].spell} table={table} onChange={(patch) => edit(i, patch)} onParticipant={(id) => edit(i, actor(id))} onRemove={i > 1 ? () => { setActors(actors.filter((_, n) => n !== i)); setDraft(null) } : undefined} />)}
      {mode !== 'tag' && actors.length < pcs.length && <button onClick={() => { setActors([...actors, actor(pcs.find((p) => !actors.some((a) => a.id === p.id))!.id)]); setDraft(null) }}>{t('+ Partecipante')}</button>}
      {mode === 'tag' && actors.length === 2 && <small>{t('Iniziatore: {tagCost} Speranze.', { tagCost: tagCost(pcs.find((p) => p.id === actors[0].id)!, pcs.find((p) => p.id === actors[1].id)!) })}{' '}{unlimitedColossusTags(combat) ? t('Colosso in combattimento: Tiri Combinati senza limite per sessione; il costo in Speranza resta.') : t('Uso per sessione dell’iniziatore, non del partner.')}</small>}
      <details><summary>{t('Conti da avanzare una sola volta')}</summary>{clocks.map((c) => <label className="row" key={c.id}><input type="checkbox" checked={clockIds.includes(c.id)} onChange={(e) => setClockIds(e.target.checked ? [...clockIds, c.id] : clockIds.filter((id) => id !== c.id))} />{c.name}</label>)}</details>
      <label className="row"><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setDraft(null) }} />{t('Confermo collaborazione, portata e presupposti narrativi')}</label>
      <button onClick={prepare} disabled={!confirmed || pcs.length < 2}>{t('Prepara e tira · nessuna risorsa ancora consumata')}</button>
    </fieldset>
    {draft && <section className="panel stack"><h3>{t('Esito da confermare')}</h3>{draft.costs.map((s) => <small key={s}>{s}</small>)}
      {!done && <CooperativeAfterRollOptions pcs={pcs} actors={draft.request.actors} mode={mode} value={adjustments} onChange={(value) => { setAdjustments(value); setProblem('') }} />}
      {mode === 'help' && actors[0].spell && enchanters.length > 0 && <label>{t('Aiuto Incantato · scambia i risultati dopo il tiro')}<select value={swapHelperId} disabled={done} onChange={(e) => { setSwapHelperId(e.target.value); setConversions([]); setProblem('') }}><option value="">{t('Non scambiare')}</option>{enchanters.map((p) => p && <option key={p.id} value={p.id} disabled={classUses(p, ENCHANTED_HELP) < 1}>{p.name} · {classUses(p, ENCHANTED_HELP) > 0 ? t('1 uso per riposo lungo') : 'esaurito'}</option>)}</select></label>}
      {mode === 'tag' && <small>{t('La conversione appartiene al PG che ha effettuato il risultato scelto; cambiare risultato azzera la scelta condizionale, senza consumarla.')}</small>}
      {draft.rolls.map((original, i) => {
        const base = i === 0 && swapHelperId ? swapCooperativeDice(original) : original, id = actors[i].id
        const selection = conversions.find((c) => c.actorId === id)
        const r = done ? appliedRolls?.[i] ?? base : selection?.confirmed && !base.withHope && !base.crit ? { ...base, withHope: true } : base
        const showConversion = !done && !base.withHope && !base.crit && (mode !== 'tag' || chosen === i)
        return <div className="stack tight" key={id}>
          <label className="row">{mode === 'tag' && <input type="radio" name="cooperative-outcome" checked={chosen === i} disabled={done} onChange={() => { setChosen(i); setConversions([]); setTrueStrike(false); setProblem('') }} />}<b>{i === 0 ? t('Leader') : pcs.find((p) => p.id === id)?.name}: {r.total}</b>{' '}{t('· Speranza {hope}, Paura {fear}', { hope: r.hope, fear: r.fear })} · {r.crit ? t('Critico') : r.success ? t('Riuscito') : t('Fallito')}{!r.crit && (r.withHope ? t(' con Speranza') : t(' con Paura'))}</label>
          {showConversion && <div role="group" aria-label={t('Conversione per {name}', { name: pcs.find((p) => p.id === id)?.name })}><FearConversionOptions party={pcs} actorId={id} choice={selection?.choice ?? null} confirmed={selection?.confirmed ?? false} disabled={done}
            onChange={(choice) => { setConversions((previous) => [...previous.filter((c) => c.actorId !== id), ...(choice ? [{ actorId: id, choice, confirmed: false }] : [])]); setProblem('') }}
            onConfirm={(confirmed) => { setConversions((previous) => previous.map((c) => c.actorId === id ? { ...c, confirmed } : c)); setProblem('') }} /></div>}
        </div>
      })}{draft.notes.map((s) => <small key={s}>{s}</small>)}
      {(() => {
        const index = mode === 'tag' ? chosen : 0, owner = pcs.find((p) => p.id === draft.request.actors[index].id), r = draft.rolls[index]
        return owner && !r.crit && r.success === false && cooperativeAttackers(draft).some((x) => x.id === owner.id) && canTrueStrike(owner) && !trueStrikeSpent(owner) && <label className="row"><input type="checkbox" checked={trueStrike} disabled={done} onChange={(e) => { setTrueStrike(e.target.checked); setProblem('') }} />{t('Colpo Preciso · {name}: 1 Speranza, l’attacco fallito diventa un successo · una volta per riposo lungo', { name: owner.name })}</label>
      })()}
      {cooperationBurdenIds(draft, chosen).map((id) => <fieldset key={id} disabled={done}><legend>{t('Fardello della Divinità · {name}', { name: pcs.find((p) => p.id === id)?.name })}</legend><label><input type="radio" name={`burden-${id}`} checked={burdens[id] === 'stress'} onChange={() => setBurdens({ ...burdens, [id]: 'stress' })} />{t('Marca 1 Stress')}</label><label><input type="radio" name={`burden-${id}`} checked={burdens[id] === 'fear'} onChange={() => setBurdens({ ...burdens, [id]: 'fear' })} />{t('Il GM ottiene 1 Paura')}</label></fieldset>)}
      {!done && draft.request.actors.filter((_, i) => i === 0 || mode === 'tag').filter((a) => dreadMasteryAvailable(draft.pcs.find((p) => p.id === a.id)!)).map((a) => <label key={a.id}><input type="checkbox" checked={suppressFearIds.includes(a.id)} onChange={(e) => { setSuppressFearIds(e.target.checked ? [...suppressFearIds, a.id] : suppressFearIds.filter((id) => id !== a.id)); setProblem('') }} />{t('Padronanza · {name}: 2 Stress per impedire la propria Paura, solo sul successo con Paura', { name: pcs.find((p) => p.id === a.id)?.name })}</label>)}
      <button className="primary" disabled={done} onClick={apply}>{done ? t('Esito applicato una sola volta') : t('Conferma esito e paga i costi')}</button>
      {!done && cooperationSignature(useStore.getState().pcs, campaign, combat) !== draft.signature && <small className="warn">{t('Schede, campagna o scontro cambiati: prepara di nuovo.')}</small>}
    </section>}
    {done && draft && (finalRoll ?? draft.rolls[chosen]).success && (mode === 'tag' || generatedDamage.length > 0 || cooperativeAttackers(draft).length > 0) && <section className="panel stack"><h3>{mode === 'tag' ? t('Danno combinato') : t('Danno dell’attacco')}</h3><p className="muted">{mode === 'tag' ? t('Un danno per partecipante, sommati. ') : ''}{t('Inserite le basi senza Cicatrici: in Umbra il bonus di ciascun PG viene aggiunto una sola volta, prima delle resistenze e senza aumentare il massimo critico. Se i tipi differiscono, concordate un tipo unico. Applicate poi il totale ai bersagli realmente colpiti.')}</p>
      {pairedDamage.filter((attack) => !keyDamage.some((k) => k.pcId === attack.pcId) && !euphoria.some((k) => k.pcId === attack.pcId)).map((attack) => <small key={attack.pcId}>{t('Accoppiato · {name}: bonus della secondaria già incluso una volta nella base {damage}', { name: pcs.find((p) => p.id === attack.pcId)?.name, damage: attack.damage })}.</small>)}
      {keyDamage.map((attack) => <small key={attack.pcId}>{t('Chiave della vittoria · {name}: +1 Competenza già incluso contro Forlorne; base conservata prima delle scadenze.', { name: pcs.find((p) => p.id === attack.pcId)?.name })}</small>)}
      {euphoria.map((attack) => <small key={attack.pcId}>{t('Ebrezza della Lotta · {name}: premi applicati una volta; +1 Competenza già inclusa nella base {damage}. Aggiungi separatamente gli altri dadi e bonus senza moltiplicarli per la Competenza.', { name: pcs.find((p) => p.id === attack.pcId)?.name, damage: attack.damage })}</small>)}
      <div className="row">{expressions.slice(0, mode === 'tag' ? 2 : 1).map((expr, i) => {
        const boosted = generatedDamage.some((attack) => attack.pcId === actors[i].id)
        return <div className="stack tight" key={i}><label>{t('Danni partecipante {n}', { n: i + 1 })}<input value={expr} readOnly={boosted} onChange={(e) => { setExpressions(expressions.map((s, n) => n === i ? e.target.value : s) as [string, string]); setDamage(null) }} /></label>
          {boosted && <label>{t('Dadi e bonus extra partecipante {n}', { n: i + 1 })}<input value={extraDamage[i]} placeholder={t('es. d6+2')} onChange={(e) => { setExtraDamage(extraDamage.map((s, n) => n === i ? e.target.value : s) as [string, string]); setDamage(null) }} /></label>}
        </div>
      })}<label>{t('Tipo finale')}<select value={damageType} onChange={(e) => setDamageType(e.target.value as 'phy' | 'mag')}><option value="phy">{t('Fisico')}</option><option value="mag">{t('Magico')}</option></select></label></div><button onClick={() => {
      const changed = commandStamp ? rollCommandProblem(commandStamp) : t('Prepara nuovamente il tiro.')
      if (changed) { setDamage(null); return setProblem(changed) }
      const owners = draft.request.actors.slice(0, mode === 'tag' ? 2 : 1).map((a) => draft.pcs.find((p) => p.id === a.id)!) as [PC, PC] | [PC]
      const bases = expressions.slice(0, owners.length).map((expression, i) => {
        const boosted = generatedDamage.find((attack) => attack.pcId === owners[i].id)
        return [addDamageBonus(boosted?.damage ?? expression, draft.request.actors[i].quickFire ? 4 : 0), boosted ? extraDamage[i].trim() : ''].filter(Boolean).join('+')
      }) as [string, string] | [string]
      const result = combinedDamage(bases, !!finalRoll?.crit, damageType, undefined, owners, useStore.getState().campaign, { fear: useStore.getState().fear, target: damageTarget })
      setProblem(result ? '' : t('Espressione di danno o Cicatrici non valide.')); setDamage(result?.total ?? null); setDamageBonuses(result?.scarBonuses ?? [])
      setContributions(result ? result.rolls as DamageRoll[] : []); setMoments({}); setAvatarDamageDice(result?.avatarDice ?? [])
    }}>{mode === 'tag' ? t('Tira i danni combinati') : t('Tira i danni dell’attacco')}</button>
      <label>{t('Bersaglio dei danni · Tormento')}<select value={damageTargetId} onChange={(e) => setDamageTargetId(e.target.value)}><option value="">{t('Non confermato · nessun raddoppio')}</option>{combat?.adversaries.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
      {displayDamage !== null && <><strong>{t('{displayDamage} danni', { displayDamage })}{' '}{damageType === 'phy' ? 'fisici' : 'magici'}</strong>{contributions.map((r, i) => <small key={i}>{damageOwners[i]?.name}: {t('{total} danni', { total: r.total })}{avatarDamageDice[i] ? t(', inclusi {avatarDamageDice}d6 di Avatar', { avatarDamageDice: avatarDamageDice[i] }) : ''}{targetDamage?.multipliers[i] === 2 ? t(' ×2 per Tormento contro questo bersaglio') : ''}.</small>)}<small>{t('Il totale include Tormento per ciascun autore. Applica resistenze e soglie del bersaglio dopo la somma; non raddoppiare nuovamente.')}</small>{damageBonuses.some(Boolean) && <small>{t('La Forza dell’Odio: Cicatrici già incluse, {join}. Non aggiungerle nuovamente ai bersagli.', { join: damageBonuses.map((bonus, i) => `${pcs.find((p) => p.id === actors[i].id)?.name}: +${bonus}`).join('; ') })}</small>}</>}
      {damage !== null && finalRoll && cooperativeAttackers(draft).map(({ id }) => {
        const owner = pcs.find((p) => p.id === id), context = momentContext(id)
        return owner && context && cooperativeAttackMoments(owner, context, pcs).length > 0 && <button key={id} className="small" onClick={() => setMomentFor(id)}>{t('Capacità sul contributo di {name}', { name: owner.name })}…</button>
      })}
      {Object.values(moments).flatMap((m) => m.notes ?? []).map((note) => <small key={note}>{note}</small>)}
      {momentFor && (() => { const owner = pcs.find((p) => p.id === momentFor), context = momentContext(momentFor); return owner && context && <AttackMomentDialog pc={owner} combat={combat} context={context} allowed={COOPERATIVE_MOMENTS} onUse={(request) => applyMoment(momentFor, request)} onClose={() => setMomentFor('')} /> })()}
    </section>}
    {problem && <p role="alert">{problem}</p>}
  </ResolutionSurface>
}
