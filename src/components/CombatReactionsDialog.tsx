import { useState } from 'react'
import type { AdversaryInstance, LogEntry, TraitKey } from '../types.ts'
import { Modal } from './common.tsx'
import { TRAITS } from '../rules/constants.ts'
import { hasClass } from '../rules/classAccess.ts'
import { challengeAvailable } from '../rules/classRoll.ts'
import { effectiveDifficulty, hasMark } from '../rules/hopeFear.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { prepareOpportunity, resolveOpportunity, resolveEnemyExperience, rollOpportunityDamage, type OpportunityBenefit, type OpportunityDraft } from '../rules/combatReactions.ts'
import { afterRoll } from '../rules/rollRequest.ts'
import { LOG_LIMIT, uid, useStore } from '../store/useStore.ts'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { t } from '../i18n/i18n.ts'

export function CombatReactionsDialog({ inst, onClose }: { inst: AdversaryInstance; onClose: () => void }) {
  const [stamp] = useState(rollCommandStamp), [poisonDie, setPoisonDie] = useState<number | ''>('')
  const pcs = usePcsInPlay(), warriors = pcs.filter((p) => hasClass(p, 'warrior') && !p.dead && !p.unconscious)
  const combat = useStore((s) => s.combat)
  const [mode, setMode] = useState<'opportunity' | 'difficulty' | 'reaction'>(warriors.length ? 'opportunity' : 'difficulty')
  const [pcId, setPcId] = useState(warriors[0]?.id ?? pcs[0]?.id ?? ''), [trait, setTrait] = useState<TraitKey>('agility')
  const [modifier, setModifier] = useState(0), [advantage, setAdvantage] = useState(0), [disadvantage, setDisadvantage] = useState(0)
  const [confirmed, setConfirmed] = useState(false), [table, setTable] = useState(false)
  const [hopeDie, setHopeDie] = useState<number | ''>(''), [fearDie, setFearDie] = useState<number | ''>(''), [advDie, setAdvDie] = useState<number | ''>('')
  const [challenge, setChallenge] = useState(false), [draft, setDraft] = useState<OpportunityDraft | null>(null)
  const [benefits, setBenefits] = useState<OpportunityBenefit[]>([]), [amount, setAmount] = useState<number | ''>('')
  const [resistance, setResistance] = useState<'none' | 'resistant' | 'immune'>('none'), [followZone, setFollowZone] = useState('')
  const [extraMinions, setExtraMinions] = useState<string[]>([])
  const [experienceIndex, setExperienceIndex] = useState(0), [difficulty, setDifficulty] = useState(15), [publicReason, setPublicReason] = useState('')
  const [problem, setProblem] = useState(''), [done, setDone] = useState(false), [note, setNote] = useState('')
  const currentPc = pcs.find((p) => p.id === pcId)
  const prepare = () => {
    const changed = rollCommandProblem(stamp)
    if (changed) return setProblem(changed)
    const state = useStore.getState()
    if (!state.combat) return setProblem(t('Scontro non più disponibile.'))
    const result = prepareOpportunity(state.pcs, state.combat, { eventId: uid('opportunity'), pcId, enemyId: inst.id, trait, modifier, advantage, disadvantage, confirmed, challenge, ...(table ? { table: { hope: Number(hopeDie), fear: Number(fearDie), advantageDie: Number(advDie) } } : {}) }, undefined, state.campaign)
    setDraft(result.draft ?? null); setProblem(result.problem ?? ''); setBenefits([]); setAmount(''); setExtraMinions([])
  }
  const apply = () => {
    if (!draft || done) return
    const changed = rollCommandProblem(stamp)
    if (changed) return setProblem(changed)
    const state = useStore.getState()
    if (!state.combat) return setProblem(t('Scontro non più disponibile.'))
    const result = resolveOpportunity(state.pcs, state.combat, draft, { benefits, damage: amount === '' ? undefined : amount, resistance, additionalMinions: extraMinions, followZone: followZone || undefined }, state.campaign)
    if (!result.pcs || !result.combat) return setProblem(result.problem ?? t('Reazione non disponibile.'))
    const r = draft.roll, pc = state.pcs.find((p) => p.id === draft.request.pcId)!
    const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'roll', text: result.note!, data: { roll: { pcId: pc.id, who: pc.name, outcome: r.crit ? 'crit' : r.withHope ? 'hope' : 'fear', reaction: true } } }
    useStore.setState({ pcs: result.pcs, combat: result.combat, log: [entry, ...state.log].slice(0, LOG_LIMIT), lastRoll: { who: pc.name, total: r.total, hope: r.hope, fear: r.fear, kind: r.crit ? 'crit' : r.withHope ? 'hope' : 'fear', label: t('Reazione di opportunità'), reaction: true, ts: Date.now() }, playerScreen: { ...state.playerScreen, rollRequest: afterRoll(state.playerScreen.rollRequest, pc.name, pcs.map((p) => p.name)) } })
    setDone(true); setProblem(''); setNote(result.note ?? '')
  }
  const experience = () => {
    if (done) return
    const changed = rollCommandProblem(stamp)
    if (changed) return setProblem(changed)
    const state = useStore.getState()
    if (!state.combat || mode === 'opportunity') return setProblem(t('Contesto non valido.'))
    const result = resolveEnemyExperience(state.pcs, state.combat, state.fear, { eventId: uid('enemy-exp'), enemyId: inst.id, experienceIndex, purpose: mode, confirmed, pcId, trait, publicReason, difficulty, modifier, ...(table ? { tableDie: Number(hopeDie), ...(mode === 'reaction' && hasMark(inst, 'reactionPoison') ? { tableSecondDie: Number(poisonDie) } : {}) } : {}) })
    if (!result.combat || result.fear === undefined) return setProblem(result.problem ?? t('Esperienza non disponibile.'))
    const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'combat', text: result.note!, data: { fear: -1 } }
    useStore.setState({ combat: result.combat, fear: result.fear, log: [entry, ...state.log].slice(0, LOG_LIMIT), ...(result.request ? { playerScreen: { ...state.playerScreen, rollRequest: result.request, blackout: false } } : {}) })
    setDone(true); setProblem(''); setNote(result.note ?? '')
  }
  return <Modal title={t('Reazioni · {label}', { label: inst.label })} onClose={onClose} wide>
    <fieldset disabled={done} className="stack">
      <label>{t('Procedura')}<select value={mode} onChange={(e) => { const next = e.target.value as typeof mode; setMode(next); setPcId(next === 'opportunity' ? warriors[0]?.id ?? '' : pcs[0]?.id ?? ''); setDraft(null); setConfirmed(false); setProblem('') }}><option value="opportunity" disabled={!warriors.length}>{t('Attacco di Opportunità · Guerriero')}</option><option value="difficulty" disabled={!inst.template.experiences.length}>{t('Esperienza sulla Difficoltà di un tiro PG')}</option><option value="reaction" disabled={!inst.template.experiences.length}>{t('Esperienza su reazione dell’avversario')}</option></select></label>
      {mode !== 'reaction' && <div className="row"><label>{t('Personaggio della procedura')}<select value={pcId} onChange={(e) => { setPcId(e.target.value); setDraft(null) }}>{(mode === 'opportunity' ? warriors : pcs).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>{t('Tratto della procedura')}<select value={trait} onChange={(e) => { setTrait(e.target.value as TraitKey); setDraft(null) }}>{TRAITS.map((traitDef) => <option key={traitDef.key} value={traitDef.key}>{traitDef.name}</option>)}</select></label></div>}
      {mode === 'opportunity' ? <>
        <p className="muted">{t('Conferma il tentativo di uscire dalla Mischia. Un successo dà un effetto, un critico due. È una reazione: non assegna risorse ordinarie né conta come un nuovo tiro azione. Il danno dell’arma primaria non diventa automaticamente un danno critico.')}</p>
        <div className="row"><label>{t('Modificatore della reazione')}<input type="number" value={modifier} onChange={(e) => { setModifier(+e.target.value); setDraft(null) }} /></label><label>{t('Vantaggi della reazione')}<input type="number" min={0} value={advantage} onChange={(e) => { setAdvantage(+e.target.value); setDraft(null) }} /></label><label>{t('Svantaggi della reazione')}<input type="number" min={0} value={disadvantage} onChange={(e) => { setDisadvantage(+e.target.value); setDraft(null) }} /></label></div>
        {currentPc && challengeAvailable(currentPc) && <label className="row"><input type="checkbox" checked={challenge} onChange={(e) => { setChallenge(e.target.checked); setDraft(null) }} />{t('Raccogliere la Sfida · Speranza d20')}</label>}
      </> : <>
        <p className="muted">{t('Una Paura per l’Esperienza pertinente, senza un nuovo Riflettori. Sulla Difficoltà si prepara una richiesta per il solo tiro scelto, non si modifica la scheda dell’avversario. Sulla reazione non si somma il suo ATT.')}</p>
        <label>{t('Esperienza pertinente')}<select value={experienceIndex} onChange={(e) => setExperienceIndex(+e.target.value)}>{inst.template.experiences.map((exp, i) => <option key={i} value={i}>{exp.name} +{exp.bonus}</option>)}</select></label>
        {mode === 'difficulty' ? <><p>{t('Difficoltà privata: {effectiveDifficulty}', { effectiveDifficulty: effectiveDifficulty(inst) })} + {inst.template.experiences[experienceIndex]?.bonus ?? 0}</p><label>{t('Motivo pubblico del tiro · facoltativo')}<input value={publicReason} onChange={(e) => setPublicReason(e.target.value)} /></label><small>{t('Nome dell’Esperienza e Difficoltà non vengono proiettati.')}</small></> : <div className="row"><label>{t('Difficoltà della reazione avversaria')}<input type="number" min={1} value={difficulty} onChange={(e) => setDifficulty(+e.target.value)} /></label><label>{t('Modificatore GM della reazione')}<input type="number" value={modifier} onChange={(e) => setModifier(+e.target.value)} /></label></div>}
      </>}
      {mode !== 'difficulty' && <><label className="row"><input type="checkbox" checked={table} onChange={(e) => { setTable(e.target.checked); setDraft(null) }} />{t('Dadi della procedura tirati al tavolo')}</label>{table && <div className="row"><label>{mode === 'reaction' ? t('D20 della reazione') : t('Speranza della reazione')}<input type="number" min={1} max={mode === 'reaction' || challenge ? 20 : 12} value={hopeDie} onChange={(e) => { setHopeDie(e.target.value ? +e.target.value : ''); setDraft(null) }} /></label>{mode === 'opportunity' && <><label>{t('Paura della reazione')}<input type="number" min={1} max={12} value={fearDie} onChange={(e) => { setFearDie(e.target.value ? +e.target.value : ''); setDraft(null) }} /></label><label>{t('D6 vantaggio o svantaggio')}<input type="number" min={1} max={6} value={advDie} onChange={(e) => { setAdvDie(e.target.value ? +e.target.value : ''); setDraft(null) }} /></label></>}</div>}</>}
      {mode === 'reaction' && hasMark(inst, 'reactionPoison') && <div className="stack"><small>{t('Spina Cadaverica: due d20, si tiene il minore. Non aggiungere di nuovo questo svantaggio.')}</small>{table && <label>{t('Secondo d20 · Spina Cadaverica')}<input aria-label={t('Secondo d20 · Spina Cadaverica')} type="number" min={1} max={20} value={poisonDie} onChange={(e) => setPoisonDie(e.target.value ? +e.target.value : '')} /></label>}</div>}
      <label className="row"><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setDraft(null) }} />{mode === 'opportunity' ? t('Confermo il tentativo di uscire dalla Mischia') : t('Confermo pertinenza dell’Esperienza e momento del tiro')}</label>
      <button onClick={mode === 'opportunity' ? prepare : experience} disabled={!confirmed || (mode !== 'opportunity' && !inst.template.experiences.length)}>{mode === 'opportunity' ? t('Tira la reazione di opportunità') : mode === 'difficulty' ? t('Spendi 1 Paura e prepara il tiro PG') : t('Spendi 1 Paura e tira la reazione')}</button>
    </fieldset>
    {draft && <section className="panel stack"><h3>{t('Reazione: {total}', { total: draft.roll.total })} · {draft.roll.crit ? t('Critico: due effetti') : draft.roll.success ? t('Successo: un effetto') : t('Fallimento')}</h3><small>{t('Speranza {hope} · Paura {fear} · Difficoltà {difficulty}', { hope: draft.roll.hope, fear: draft.roll.fear, difficulty: draft.roll.difficulty })}</small>
      <fieldset disabled={done} className="stack tight">
      {draft.roll.success && (['stop', 'damage', 'follow'] as const).map((benefit) => <label className="row" key={benefit}><input type="checkbox" disabled={benefit === 'damage' && !draft.damage} checked={benefits.includes(benefit)} onChange={(e) => setBenefits(e.target.checked ? [...benefits, benefit] : benefits.filter((b) => b !== benefit))} />{benefit === 'stop' ? t('Impedisci lo spostamento · conferma narrativa GM') : benefit === 'follow' ? t('Segui il movimento') : t('Danno della tua arma primaria')}</label>)}
      {benefits.includes('follow') && combat?.stage && <label>{t('Destinazione del movimento seguito')}<select value={followZone || combat.stage.where[inst.id]} onChange={(e) => setFollowZone(e.target.value)}>{combat.stage.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}
      {benefits.includes('damage') && <><div className="row"><label>{draft.umbraScars ? t('Danno di opportunità prima delle Cicatrici') : t('Danno di opportunità')}<input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value ? +e.target.value : '')} /></label><button onClick={() => { const changed = rollCommandProblem(stamp); if (changed) return setProblem(changed); setAmount(rollOpportunityDamage(draft)?.total ?? '') }}>{t('Tira danno {damage}', { damage: draft.damage })}</button><label>{t('Resistenza al danno')}<select value={resistance} onChange={(e) => setResistance(e.target.value as typeof resistance)}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistenza')}</option><option value="immune">{t('Immunità')}</option></select></label></div>
      {!!draft.umbraScars && <small>{t('La Forza dell’Odio: +{umbraScars} dalle Cicatrici, aggiunto una sola volta alla conferma, prima delle resistenze. Inserisci o tira la base senza questo bonus.', { umbraScars: draft.umbraScars })}{amount !== '' && t(' Totale prima delle resistenze: {n}.', { n: amount + draft.umbraScars })}</small>}
      {inst.template.type === 'Minion' && <details><summary>{t('Altri gregari confermati entro portata')}</summary>{combat?.adversaries.filter((a) => a.id !== inst.id && !a.defeated && a.template.id === inst.template.id).map((a) => <label key={a.id} className="row"><input type="checkbox" checked={extraMinions.includes(a.id)} onChange={(e) => setExtraMinions(e.target.checked ? [...extraMinions, a.id] : extraMinions.filter((id) => id !== a.id))} />{a.label}</label>)}</details>}</>}
      <button className="primary" onClick={apply}>{t('Conferma opportunità una sola volta')}</button></fieldset>
    </section>}
    {problem && <p role="alert">{problem}</p>}{done && <p role="status">{note}</p>}
  </Modal>
}
