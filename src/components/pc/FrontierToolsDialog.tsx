import { useState } from 'react'
import type { TraitKey } from '../../types.ts'
import { TRAITS } from '../../rules/constants.ts'
import { type Resistance } from '../../rules/damage.ts'
import { pcStats } from '../../rules/equipment.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { planIncomingDamage, type IncomingDamageRequest } from '../../rules/incomingDamage.ts'
import { applyLasso, frontierOf, frontierStateProblem, maintainLasso, payAndRollDynamite, registerDynamite, releaseLasso, resolveDynamiteTarget, type DynamitePending, type DynamiteTargetInput, type DynamiteTargetResult, type FrontierReaction } from '../../rules/frontierTools.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { DamageProtectionControls } from '../DamageProtectionControls.tsx'
import { PrayerPicker } from './CoreClassQuick.tsx'
import { t } from '../../i18n/i18n.ts'

const defaultReaction = (trait: TraitKey = 'agility'): FrontierReaction => ({ trait, modifier: 0, advantage: 0, disadvantage: 0 })
function ReactionFields({ value, onChange, strength = false }: { value: FrontierReaction; onChange: (value: FrontierReaction) => void; strength?: boolean }) {
  return <div className="stack tight">
    {!strength && <label className="field">{t('Tratto della reazione')}<select value={value.trait} onChange={(e) => onChange({ ...value, trait: e.target.value as TraitKey })}>{TRAITS.map((entry) => <option key={entry.key} value={entry.key}>{entry.name}</option>)}</select></label>}
    <div className="row">
      <label>{t('Modificatore aggiuntivo')}<input type="number" value={value.modifier} onChange={(e) => onChange({ ...value, modifier: Number(e.target.value) })} /></label>
      <label>{t('Vantaggi')}<input type="number" min={0} max={10} value={value.advantage} onChange={(e) => onChange({ ...value, advantage: Number(e.target.value) })} /></label>
      <label>{t('Svantaggi')}<input type="number" min={0} max={10} value={value.disadvantage} onChange={(e) => onChange({ ...value, disadvantage: Number(e.target.value) })} /></label>
    </div>
    <label><input type="checkbox" checked={!!value.table} onChange={(e) => onChange({ ...value, table: e.target.checked ? { hope: 0, fear: 0 } : undefined })} />{t('Dadi della reazione tirati al tavolo')}</label>
    {value.table && <div className="row">{(['hope', 'fear', 'advantageDie'] as const).map((key) => <label key={key}>{key === 'hope' ? t('D12 Speranza') : key === 'fear' ? t('D12 Paura') : t('D6 vantaggio/svantaggio')}<input aria-label={key === 'hope' ? t('D12 Speranza reazione') : key === 'fear' ? t('D12 Paura reazione') : t('D6 reazione')} type="number" min={1} max={key === 'advantageDie' ? 6 : 12} value={value.table![key] || ''} onChange={(e) => onChange({ ...value, table: { ...value.table!, [key]: e.target.value === '' ? key === 'advantageDie' ? undefined : 0 : Number(e.target.value) } })} /></label>)}</div>}
    <small>{t('Nessun premio di Speranza o Paura. I vantaggi automatici applicabili al Tratto si contano una sola volta. Eventuali Esperienze già pagate vanno incluse nel modificatore.')}</small>
  </div>
}

function DynamiteResolution({ ownerId, pending, target, onProblem }: { ownerId: string; pending: DynamitePending; target: DynamiteTargetResult; onProblem: (text: string) => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), combat = useStore((s) => s.combat), settings = useStore((s) => s.settings)
  const pc = pcs.find((p) => p.id === target.id)
  const [confirmed, setConfirmed] = useState(false), [manual, setManual] = useState(false), [resistance, setResistance] = useState<Resistance>('none')
  const [request, setRequest] = useState<IncomingDamageRequest>(() => ({ id: `${pending.id}:${target.key}`, pcId: target.id, amount: target.amount, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, massiveRule: settings.massiveDamage, attackHit: false }))
  const preview = pc && target.kind === 'pc' && !target.success && !manual ? planIncomingDamage(pcs, combat, request) : undefined
  const recipient = pcs.find((p) => p.id === request.protection?.redirectId) ?? pc
  return <fieldset className="stack"><legend>{target.label}</legend>
    <p>{target.roll && <>{t('Reazione {hope}/{fear}, totale {total}', { hope: target.roll.hope, fear: target.roll.fear, total: target.roll.total })}: </>}{target.success ? t('successo, marca 1 Stress forzato (può traboccare in un PF)') : t('{amount} danni fisici{part}', { amount: target.amount, part: target.kind === 'object' || target.kind === 'structure' ? t(', raddoppio già incluso') : '' })}{t('. Nessun nuovo tiro di danno.')}</p>
    {target.kind === 'pc' && !target.success && pc && !manual && <>
      <label><input type="checkbox" checked={request.useArmor} disabled={!request.protection?.hfArmor && !!recipient && recipient.armorMarked >= pcStats(recipient).armorScore} onChange={(e) => setRequest({ ...request, useArmor: e.target.checked })} />{t('Segna una Casella Armatura')}</label>
      <label className="field">{t('Resistenza fisica')}<select value={request.resistance} onChange={(e) => setRequest({ ...request, resistance: e.target.value as Resistance })}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label>
      <PrayerPicker selection={request.prayer ?? null} onChange={(prayer) => setRequest({ ...request, prayer })} />
      {pc.hf?.transformation === 'werewolf' && !pc.hf.wolfForm && <label><input type="checkbox" checked={!!request.wolf} onChange={(e) => setRequest({ ...request, wolf: e.target.checked })} />{t('Entra in Forma di Lupo (1 Stress)')}</label>}
      <DamageProtectionControls pcs={pcs} combat={combat} campaign={campaign} request={request} preview={preview?.plan} onChange={(next) => setRequest({ ...next, enemyId: undefined, attackHit: false, melee: false })} />
      {preview?.problem ? <p role="alert">{preview.problem}</p> : <p>{t('Anteprima: {n} PF dopo soglie, resistenza, armatura e protezioni.', { n: preview?.plan?.hp ?? 0 })}</p>}
      <small>{t('La Dinamite è una scorta: questo danno non dichiara un attacco riuscito né un avversario attaccante.')}</small>
    </>}
    {target.kind === 'enemy' && !target.success && !manual && <label className="field">{t('Resistenza fisica')}<select value={resistance} onChange={(e) => setResistance(e.target.value as Resistance)}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label>}
    {(target.kind === 'pc' || target.kind === 'enemy') && <label><input type="checkbox" checked={manual} onChange={(e) => { setManual(e.target.checked); setConfirmed(false) }} />{t('Risoluzione manuale esplicita al tavolo, senza modificare altre risorse automaticamente')}</label>}
    {(target.kind === 'object' || target.kind === 'structure') && <p>{t('Applica al tavolo questo danno alla struttura o all’oggetto. Non vengono inventati PF o soglie.')}</p>}
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo questo bersaglio, resistenze e protezioni; conseguenza non ancora applicata')}</label>
    <button className="primary" disabled={!confirmed || !!preview?.problem && !manual} onClick={() => {
      const problem = runDomainAction((s) => resolveDynamiteTarget(s.pcs, s.campaign, s.combat, ownerId, target.key, { confirmed, manual, resistance, incoming: target.kind === 'pc' && !target.success ? request : undefined }))
      onProblem(problem ?? '')
    }}>{t('Risolvi {label}', { label: target.label })}</button>
  </fieldset>
}

export default function FrontierToolsDialog({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), combat = useStore((s) => s.combat), lastRoll = useStore((s) => s.lastRoll)
  const pc = pcs.find((p) => p.id === pcId), party = pcsInPlay(pcs, campaign)
  const [tab, setTab] = useState<'lasso' | 'dynamite'>('lasso'), [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const [lassoTarget, setLassoTarget] = useState(''), [hit, setHit] = useState(false), [near, setNear] = useState(false), [noDamage, setNoDamage] = useState(false), [lassoConfirmed, setLassoConfirmed] = useState(false), [rollTs, setRollTs] = useState(lastRoll?.ts)
  const [escapeConfirmed, setEscapeConfirmed] = useState(false), [difficulty, setDifficulty] = useState<number | ''>(''), [maintainReaction, setMaintainReaction] = useState(defaultReaction('strength')), [escapeId, setEscapeId] = useState(() => uid('lasso-escape'))
  const [quantity, setQuantity] = useState(1), [resourceId, setResourceId] = useState(''), [throwConfirmed, setThrowConfirmed] = useState(false), [explosionId, setExplosionId] = useState(() => uid('dynamite'))
  const [selected, setSelected] = useState<string[]>([]), [reactions, setReactions] = useState<Record<string, FrontierReaction>>({}), [enemyTotals, setEnemyTotals] = useState<Record<string, number | ''>>({})
  const [objectName, setObjectName] = useState(''), [isStructure, setIsStructure] = useState(false), [objects, setObjects] = useState<Extract<DynamiteTargetInput, { kind: 'object' | 'structure' }>[]>([])
  const [physicalDamage, setPhysicalDamage] = useState(false), [damageDie, setDamageDie] = useState<number | ''>('')
  if (!pc) return <Modal title={t('Ferri del Mestiere')} onClose={onClose}><p role="alert">{t('PG non disponibile.')}</p></Modal>
  const frontier = frontierOf(pc), issue = frontierStateProblem(frontier)
  if (issue) return <Modal title={t('Ferri del Mestiere')} onClose={onClose}><p role="alert">{issue}</p></Modal>
  const pending = frontier.pendingDynamite, target = pending?.targets.find((entry) => !entry.resolved), enemies = combat?.adversaries.filter((a) => !a.defeated) ?? []
  const stock = pc.resources?.filter((r) => r.id.startsWith('drylands:dynamite:') && r.source === 'Dinamite · Ferri del Mestiere') ?? []
  const doAction = (action: Parameters<typeof runDomainAction>[0]) => { let note = ''; const result = runDomainAction((s) => { const out = action(s); note = out.note ?? ''; return out }); setProblem(result ?? ''); if (!result) setReport(note); return !result }
  const toggle = (key: string) => { setSelected((old) => old.includes(key) ? old.filter((id) => id !== key) : [...old, key]); setThrowConfirmed(false) }
  const requested: DynamiteTargetInput[] = [...selected.map((key): DynamiteTargetInput => key.startsWith('pc:') ? { kind: 'pc', id: key.slice(3), reaction: reactions[key.slice(3)] ?? defaultReaction() } : { kind: 'enemy', id: key.slice(6), reactionTotal: enemyTotals[key.slice(6)] === '' || enemyTotals[key.slice(6)] === undefined ? NaN : Number(enemyTotals[key.slice(6)]) }), ...objects]
  return <Modal title={t('Ferri del Mestiere · Lazo e Dinamite')} onClose={onClose}>
    <div className="stack">
      <p>{t('Adesione esplicita alle caratteristiche del modello Il Colosso delle Terre Aride. Il GM conferma identità dell’equipaggiamento, distanze e creature coinvolte; nessuna deduzione da nomi o testo.')}</p>
      {problem && <p role="alert">{problem}</p>}{report && <p role="status">{report}</p>}
      {pending ? <>
        <h3>{t('Dinamite già consumata · risultati conservati')}</h3><p>{t('Chiudere o ricaricare conserva tutti i risultati. Resta da risolvere {count} bersagli. Danno comune: {damage} fisico.', { count: pending.targets.filter((entry) => !entry.resolved).length, damage: pending.damage })}</p>
        <ul>{pending.targets.map((entry) => <li key={entry.key}>{entry.label}: {entry.resolved ? t('risolto') : entry.success ? t('1 Stress') : t('{amount} danni fisici', { amount: entry.amount })}</li>)}</ul>
        {target && <DynamiteResolution key={`${pending.id}:${target.key}`} ownerId={pcId} pending={pending} target={target} onProblem={setProblem} />}
      </> : <>
        <div className="row"><button onClick={() => setTab('lasso')}>{t('Lazo')}</button><button onClick={() => { setTab('dynamite'); setExplosionId(uid('dynamite')) }}>{t('Dinamite')}</button></div>
        {tab === 'lasso' ? <>
          <p>{t('Secondaria corrente:')}{' '}<b>{pc.secondaryWeapon?.name ?? t('nessuna')}</b>{t('. Legato sostituisce il danno dell’attacco riuscito; dura solo finché il PG resta entro Prossima. Una corda lega un bersaglio alla volta.')}</p>
          <p>{t('Ultimo tiro:')}{' '}{lastRoll ? `${lastRoll.who}, ${lastRoll.total}, ${lastRoll.label}${lastRoll.reaction ? t(' (reazione: non utilizzabile)') : ''}` : t('nessuno')}.</p>
          <label className="field">{t('Bersaglio dell’attacco del Lazo')}<select value={lassoTarget} onChange={(e) => { setLassoTarget(e.target.value); setLassoConfirmed(false) }}><option value="">{t('Scegli avversario')}</option>{enemies.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
          <label><input type="checkbox" checked={hit} onChange={(e) => setHit(e.target.checked)} />{t('L’ultimo tiro azione è l’attacco riuscito con questo Lazo contro il bersaglio scelto')}</label>
          <label><input type="checkbox" checked={near} onChange={(e) => setNear(e.target.checked)} />{t('Il PG è entro distanza Prossima dal bersaglio')}</label>
          <label><input type="checkbox" checked={noDamage} onChange={(e) => setNoDamage(e.target.checked)} />{t('Rinuncio al danno: non è già stato applicato')}</label>
          <label><input type="checkbox" checked={lassoConfirmed && rollTs === lastRoll?.ts} onChange={(e) => { setLassoConfirmed(e.target.checked); setRollTs(lastRoll?.ts) }} />{t('Confermo identità del Lazo e tutti i presupposti')}</label>
          <button className="primary" disabled={!lassoTarget || !hit || !near || !noDamage || !lassoConfirmed || rollTs !== lastRoll?.ts} onClick={() => doAction((s) => s.lastRoll?.ts !== rollTs ? { problem: t('Ultimo tiro cambiato: conferma nuovamente il Lazo.') } : applyLasso(s.pcs, s.campaign, s.combat, pcId, { weaponId: pc.secondaryWeapon?.id ?? '', targetId: lassoTarget, lastRoll: s.lastRoll, hitConfirmed: hit, near, noDamage, confirmed: lassoConfirmed }))}>{t('Applica Legato al posto del danno')}</button>
          {frontier.lassos.length > 0 && <>
            <h3>{t('Legami attivi')}</h3><p>{t('Quando il bersaglio tenta di rimuovere la condizione, puoi effettuare una reazione di Forza: con successo resta Legato. La Difficoltà viene dichiarata dal GM.')}</p>
            <label className="field">{t('Difficoltà della reazione di Forza')}<input type="number" min={1} value={difficulty} onChange={(e) => setDifficulty(e.target.value === '' ? '' : Number(e.target.value))} /></label>
            <ReactionFields value={maintainReaction} onChange={setMaintainReaction} strength />
            <label><input type="checkbox" checked={escapeConfirmed} onChange={(e) => setEscapeConfirmed(e.target.checked)} />{t('Il bersaglio sta tentando ora di liberarsi e il PG è ancora entro Prossima')}</label>
            {frontier.lassos.map((bond) => <div className="stack" key={bond.weaponId}><p>{combat?.adversaries.find((a) => a.id === bond.targetId)?.label ?? bond.targetId} · {bond.weaponId}</p><div className="row"><button disabled={!escapeConfirmed || difficulty === ''} onClick={() => { if (doAction((s) => maintainLasso(s.pcs, s.campaign, s.combat, pcId, bond.weaponId, { ...maintainReaction, escapeId, difficulty: Number(difficulty), near: true, escapeConfirmed }))) { setEscapeConfirmed(false); setEscapeId(uid('lasso-escape')) } }}>{t('Reazione di Forza per mantenere Legato')}</button><button onClick={() => doAction((s) => releaseLasso(s.pcs, s.campaign, s.combat, pcId, bond.weaponId, true))}>{t('PG oltre Prossima o lascia la corda · termina legame')}</button></div></div>)}
          </>}
        </> : <>
          <p>{t('Accendi e lancia entro Ravvicinata; includi tutte le creature entro Prossima dal punto d’impatto, alleati e lanciatore se presenti. Reazioni14: fallimento 1d20+5 fisico, successo1 Stress. Oggetti e strutture subiscono danno doppio.')}</p>
          <div className="row"><label>{t('Quantità ottenuta')}<input type="number" min={1} max={100} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></label><button onClick={() => doAction((s) => registerDynamite(s.pcs, s.campaign, pcId, quantity, uid('stock')))}>{t('Registra scorta di Dinamite ottenuta')}</button></div>
          <label className="field">{t('Scorta da consumare')}<select value={resourceId} onChange={(e) => { setResourceId(e.target.value); setThrowConfirmed(false) }}><option value="">{t('Scegli scorta')}</option>{stock.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.current}/{r.max}</option>)}</select></label>
          <fieldset className="stack"><legend>{t('Creature nell’area')}</legend>{party.map((p) => <div key={p.id} className="stack tight"><label><input type="checkbox" checked={selected.includes(`pc:${p.id}`)} onChange={() => toggle(`pc:${p.id}`)} />{t('{name} (PG)', { name: p.name })}</label>{selected.includes(`pc:${p.id}`) && <ReactionFields value={reactions[p.id] ?? defaultReaction()} onChange={(value) => { setReactions({ ...reactions, [p.id]: value }); setThrowConfirmed(false) }} />}</div>)}{enemies.map((a) => <div key={a.id}><label><input type="checkbox" checked={selected.includes(`enemy:${a.id}`)} onChange={() => toggle(`enemy:${a.id}`)} />{a.label}</label>{selected.includes(`enemy:${a.id}`) && <label className="field">{t('Totale reazione di {label} dichiarato dal GM', { label: a.label })}<input type="number" value={enemyTotals[a.id] ?? ''} onChange={(e) => { setEnemyTotals({ ...enemyTotals, [a.id]: e.target.value === '' ? '' : Number(e.target.value) }); setThrowConfirmed(false) }} /></label>}</div>)}</fieldset>
          <fieldset className="stack"><legend>{t('Oggetti e strutture inanimati · danno doppio')}</legend><label className="field">{t('Nome dell’oggetto o struttura')}<input value={objectName} onChange={(e) => setObjectName(e.target.value)} /></label><label><input type="checkbox" checked={isStructure} onChange={(e) => setIsStructure(e.target.checked)} />{t('È una struttura')}</label><button disabled={!objectName.trim()} onClick={() => { setObjects([...objects, { kind: isStructure ? 'structure' : 'object', id: uid('object'), label: objectName.trim() }]); setObjectName(''); setThrowConfirmed(false) }}>{t('Aggiungi al danno inanimato')}</button>{objects.map((o) => <div className="row" key={o.id}><span>{o.label} ({o.kind === 'structure' ? t('struttura') : t('oggetto')})</span><button onClick={() => { setObjects(objects.filter((item) => item.id !== o.id)); setThrowConfirmed(false) }}>{t('Rimuovi')}</button></div>)}</fieldset>
          <label><input type="checkbox" checked={physicalDamage} onChange={(e) => { setPhysicalDamage(e.target.checked); setDamageDie(''); setThrowConfirmed(false) }} />{t('D20 di danno tirato al tavolo')}</label>{physicalDamage && <label className="field">{t('D20 di danno della Dinamite (senza +5)')}<input type="number" min={1} max={20} value={damageDie} onChange={(e) => { setDamageDie(e.target.value === '' ? '' : Number(e.target.value)); setThrowConfirmed(false) }} /></label>}
          <label><input type="checkbox" checked={throwConfirmed} onChange={(e) => setThrowConfirmed(e.target.checked)} />{t('Confermo lancio entro Ravvicinata, tutte le creature entro Prossima, consenso dei giocatori ed esiti GM dei nemici')}</label>
          <button className="primary" disabled={!combat || !resourceId || !requested.length || !throwConfirmed || physicalDamage && damageDie === ''} onClick={() => { if (doAction((s) => payAndRollDynamite(s.pcs, s.campaign, s.combat, pcId, { id: explosionId, resourceId, confirmed: throwConfirmed, targets: requested, ...(physicalDamage ? { damageDie: Number(damageDie) } : {}) }))) { setExplosionId(uid('dynamite')); setThrowConfirmed(false) } }}>{t('Consuma 1 Dinamite e conserva i risultati')}</button>
        </>}
      </>}
      <button onClick={onClose}>{t('Chiudi · conserva eventuali risultati già pagati')}</button>
    </div>
  </Modal>
}
