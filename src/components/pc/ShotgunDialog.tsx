import { useState } from 'react'
import type { Resistance } from '../../rules/damage.ts'
import { planIncomingDamage, type IncomingDamageRequest } from '../../rules/incomingDamage.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { payAndRollShotgun, planShotgunAction, resolveShotgunTarget, shotgunStateOf, shotgunStateProblem, type ShotgunActionRequest, type ShotgunPending } from '../../rules/shotgunAction.ts'
import type { ShotgunTargetInput } from '../../rules/shotgun.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { DamageProtectionControls } from '../DamageProtectionControls.tsx'
import { PrayerPicker } from './CoreClassQuick.tsx'
import { t } from '../../i18n/i18n.ts'

function ShotgunResolution({ ownerId, pending, index, onProblem }: { ownerId: string; pending: ShotgunPending; index: number; onProblem: (text: string) => void }) {
  const pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat), campaign = useStore((s) => s.campaign), settings = useStore((s) => s.settings)
  const target = pending.targets[index], key = `${target.kind}:${target.id}`, pc = target.kind === 'pc' ? pcs.find((p) => p.id === target.id) : undefined
  const [confirmed, setConfirmed] = useState(false), [manual, setManual] = useState(false), [resistance, setResistance] = useState<Resistance>('none')
  const [incoming, setIncoming] = useState<IncomingDamageRequest>(() => ({ id: `${pending.id}:${key}`, pcId: target.id, amount: target.amount, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, attackHit: true, massiveRule: settings.massiveDamage }))
  const preview = pc && !manual ? planIncomingDamage(pcs, combat, incoming) : undefined
  return <fieldset className="stack"><legend>{target.label} · {t('{amount} danni fisici', { amount: target.amount })}</legend>
    {pc && !manual && <>
      <label><input type="checkbox" checked={incoming.useArmor} onChange={(e) => setIncoming({ ...incoming, useArmor: e.target.checked })} />{t('Segna una Casella Armatura')}</label>
      <label className="field">{t('Resistenza fisica')}<select value={incoming.resistance} onChange={(e) => setIncoming({ ...incoming, resistance: e.target.value as Resistance })}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label>
      <PrayerPicker selection={incoming.prayer ?? null} onChange={(prayer) => setIncoming({ ...incoming, prayer })} />
      {pc.hf?.transformation === 'werewolf' && !pc.hf.wolfForm && <label><input type="checkbox" checked={!!incoming.wolf} onChange={(e) => setIncoming({ ...incoming, wolf: e.target.checked })} />{t('Entra in Forma di Lupo (1 Stress)')}</label>}
      <DamageProtectionControls pcs={pcs} combat={combat} campaign={campaign} request={incoming} preview={preview?.plan} onChange={(next) => setIncoming({ ...next, enemyId: undefined, attackHit: true })} />
      {preview?.problem ? <p role="alert">{preview.problem}</p> : <p>{t('Anteprima: {n} PF dopo soglie e protezioni.', { n: preview?.plan?.hp ?? 0 })}</p>}
    </>}
    {target.kind === 'enemy' && !manual && <label className="field">{t('Resistenza fisica')}<select value={resistance} onChange={(e) => setResistance(e.target.value as Resistance)}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label>}
    <label><input type="checkbox" checked={manual} onChange={(e) => { setManual(e.target.checked); setConfirmed(false) }} />{t('Gestione manuale esplicita del danno e delle protezioni, senza altre risorse automatiche')}</label>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo resistenze, armatura e protezioni del bersaglio; danno non ancora applicato')}</label>
    <button className="primary" disabled={!confirmed || !manual && !!preview?.problem} onClick={() => onProblem(runDomainAction((s) => resolveShotgunTarget(s.pcs, s.campaign, s.combat, ownerId, key, { confirmed, manual, resistance, incoming: pc ? incoming : undefined })) ?? '')}>{t('Applica il danno conservato a {label}', { label: target.label })}</button>
  </fieldset>
}

export default function ShotgunDialog({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat), campaign = useStore((s) => s.campaign), fearPool = useStore((s) => s.fear)
  const pc = pcs.find((p) => p.id === pcId), party = pcsInPlay(pcs, campaign)
  const [eventId, setEventId] = useState(() => uid('cartucce')), [eventTs] = useState(Date.now), [selected, setSelected] = useState<ShotgunTargetInput[]>([]), [geometry, setGeometry] = useState(false)
  const [modifier, setModifier] = useState(0), [advantage, setAdvantage] = useState(0), [disadvantage, setDisadvantage] = useState(0), [experiences, setExperiences] = useState<number[]>([])
  const [lineOfSight, setLineOfSight] = useState(false), [mastery, setMastery] = useState(false), [armyCount, setArmyCount] = useState(0), [armyConfirmed, setArmyConfirmed] = useState(false)
  const [physical, setPhysical] = useState(false), [hope, setHope] = useState<number | ''>(''), [fear, setFear] = useState<number | ''>(''), [d6, setD6] = useState<number | ''>(''), [wolfDie, setWolfDie] = useState<number | ''>('')
  const [physicalDamage, setPhysicalDamage] = useState(false), [damageDice, setDamageDice] = useState(''), [problem, setProblem] = useState(''), [report, setReport] = useState('')
  if (!pc) return <Modal title={t('Cartucce')} onClose={onClose}><p role="alert">{t('PG non disponibile.')}</p></Modal>
  const state = shotgunStateOf(pc), issue = shotgunStateProblem(state)
  if (issue) return <Modal title={t('Cartucce')} onClose={onClose}><p role="alert">{issue}</p></Modal>
  const pending = state.pending, nextIndex = pending?.targets.findIndex((entry) => !entry.resolved) ?? -1
  const request: ShotgunActionRequest = { id: eventId, ts: eventTs, weaponId: pc.primaryWeapon?.id ?? '', targets: selected, geometryConfirmed: geometry, modifier, advantage, disadvantage, experiences, lineOfSight, masteryBonus: mastery, ...(armyCount > 0 ? { army: { count: armyCount, confirmed: armyConfirmed } } : {}), ...(physical ? { table: { hope: Number(hope), fear: Number(fear), ...(d6 !== '' ? { advantageDie: d6 } : {}), ...(wolfDie !== '' ? { extra: wolfDie } : {}) } } : {}), ...(physicalDamage ? { damageDice: damageDice.trim() ? damageDice.trim().split(/[\s,;]+/).map(Number) : [] } : {}) }
  const preview = !pending ? planShotgunAction(pcs, campaign, combat, pcId, request, fearPool) : undefined
  const toggle = (target: ShotgunTargetInput) => { setSelected((old) => old.some((entry) => entry.kind === target.kind && entry.id === target.id) ? old.filter((entry) => entry.kind !== target.kind || entry.id !== target.id) : [...old, target]); setGeometry(false) }
  return <Modal title={t('Cartucce · tutte le creature nell’area')} onClose={onClose}><div className="stack">
    {problem && <p role="alert">{problem}</p>}{report && <p role="status">{report}</p>}
    {pending ? <>
      <p>{t('Tiro e costi già risolti una volta: {hope}/{fear}, totale {total}; danno comune {n}. Chiudere o ricaricare conserva questi risultati.', { hope: pending.roll.hope, fear: pending.roll.fear, total: pending.roll.total, n: pending.damage?.total ?? 0 })}</p>
      <ul>{pending.targets.map((entry) => <li key={`${entry.kind}:${entry.id}`}>{entry.label}: {entry.hit ? t('{amount} danni{resolved}', { amount: entry.amount, resolved: entry.resolved ? t(' · risolto') : t(' · da risolvere') }) : t('mancato')}</li>)}</ul>
      {nextIndex >= 0 && <ShotgunResolution key={`${pending.id}:${nextIndex}`} ownerId={pcId} pending={pending} index={nextIndex} onProblem={setProblem} />}
    </> : <>
      <p>{t('Primaria a due mani:')}{' '}<b>{pc.primaryWeapon?.name ?? t('nessuna')}</b>{t('. Conferma che possieda Cartucce. Un solo tiro azione e un solo danno comune, confrontati con ogni Difficoltà o Elusione; critico e premi ordinari una sola volta.')}</p>
      <p>{t('Includi tutte le creature davanti al tiratore entro Prossima, compresi gli alleati. Le posizioni sono concordate con il GM. Se i bersagli hanno fonti di vantaggio differenti, il motore blocca prima dei dadi.')}</p>
      <fieldset className="stack"><legend>{t('Tutte le creature nell’area')}</legend>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <label key={`enemy:${a.id}`}><input type="checkbox" checked={selected.some((entry) => entry.kind === 'enemy' && entry.id === a.id)} onChange={() => toggle({ kind: 'enemy', id: a.id })} />{a.label}</label>)}{party.filter((p) => p.id !== pcId && !p.dead).map((p) => <label key={`pc:${p.id}`}><input type="checkbox" checked={selected.some((entry) => entry.kind === 'pc' && entry.id === p.id)} onChange={() => toggle({ kind: 'pc', id: p.id })} />{t('{name} · alleato coinvolto', { name: p.name })}</label>)}</fieldset>
      <div className="row"><label>{t('Modificatore aggiuntivo')}<input type="number" value={modifier} onChange={(e) => setModifier(Number(e.target.value))} /></label><label>{t('Vantaggi manuali')}<input type="number" min={0} max={10} value={advantage} onChange={(e) => setAdvantage(Number(e.target.value))} /></label><label>{t('Svantaggi manuali')}<input type="number" min={0} max={10} value={disadvantage} onChange={(e) => setDisadvantage(Number(e.target.value))} /></label></div>
      <fieldset className="stack"><legend>{t('Esperienze · una Speranza ciascuna')}</legend>{pc.experiences.map((experience, i) => experience.name && <label key={i}><input type="checkbox" checked={experiences.includes(i)} onChange={(e) => setExperiences(e.target.checked ? [...experiences, i] : experiences.filter((n) => n !== i))} />{experience.name} +{experience.bonus}</label>)}</fieldset>
      <label><input type="checkbox" checked={lineOfSight} onChange={(e) => setLineOfSight(e.target.checked)} />{t('Confermo anche Linea di Tiro dell’arma · 2 Speranze per una fonte di vantaggio')}</label>
      <label><input type="checkbox" checked={mastery} onChange={(e) => setMastery(e.target.checked)} />{t('Padronanza del Terrore · usa il bonus pari alla Paura del GM per questo tiro')}</label>
      <label className="field">{t('Gettoni Armata Oscura per aggiungere d8 al danno comune')}<input type="number" min={0} max={8} value={armyCount} onChange={(e) => { setArmyCount(Number(e.target.value)); setArmyConfirmed(false) }} /></label>{armyCount > 0 && <label><input type="checkbox" checked={armyConfirmed} onChange={(e) => setArmyConfirmed(e.target.checked)} />{t('Confermo Armata attiva e tutti i bersagli entro Prossima')}</label>}
      <label><input type="checkbox" checked={physical} onChange={(e) => setPhysical(e.target.checked)} />{t('Dualità tirati al tavolo')}</label>{physical && <div className="row">{([[t('Speranza'), hope, setHope, 12], [t('Paura'), fear, setFear, 12], [t('D6 vantaggio/svantaggio'), d6, setD6, 6], [t('D10 azione Forma di Lupo'), wolfDie, setWolfDie, 10]] as const).map(([label, value, set, max]) => <label key={label}>{label}<input type="number" min={1} max={max} value={value} onChange={(e) => set(e.target.value === '' ? '' : Number(e.target.value))} /></label>)}</div>}
      <label><input type="checkbox" checked={physicalDamage} onChange={(e) => setPhysicalDamage(e.target.checked)} />{t('Dadi di danno tirati al tavolo')}</label>{physicalDamage && <label className="field">{t('Dadi di danno in ordine, separati da spazi (senza bonus fissi o massimo critico)')}<input value={damageDice} onChange={(e) => setDamageDice(e.target.value)} /></label>}
      <label><input type="checkbox" checked={geometry} onChange={(e) => setGeometry(e.target.checked)} />{t('Confermo identità di Cartucce, fronte, distanza Prossima, tutte le creature nell’area e consenso dei giocatori coinvolti')}</label>
      {preview?.plan && <p>{t('Modificatore {modifier}; vantaggi {advantage}, svantaggi {disadvantage}; costo {hopeCost} Speranze. Danno: {damageExpr}', { modifier: preview.plan.modifier, advantage: preview.plan.advantage, disadvantage: preview.plan.disadvantage, hopeCost: preview.plan.hopeCost, damageExpr: preview.plan.damageExpr })}. {physicalDamage && t('Facce in ordine: {join}.', { join: preview.plan.damageSides.map((n) => `d${n}`).join(', ') })}</p>}
      {geometry && preview?.problem && <p role="alert">{preview.problem}</p>}
      <button className="primary" disabled={!preview?.plan} onClick={() => {
        let note = ''; const problem = runDomainAction((s) => { const out = payAndRollShotgun(s.pcs, s.campaign, s.combat, pcId, { ...request, ts: Date.now() }, s.fear); note = out.note ?? ''; return out })
        setProblem(problem ?? ''); if (!problem) { setReport(note); setEventId(uid('cartucce')); setGeometry(false) }
      }}>{t('Paga e tira Cartucce · conserva tutti gli esiti')}</button>
    </>}
    <button onClick={onClose}>{t('Chiudi · conserva i risultati già pagati')}</button>
  </div></Modal>
}
