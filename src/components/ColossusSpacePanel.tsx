import { useState } from 'react'
import type { Combat } from '../types.ts'
import type { ColossusCombat } from '../rules/colossusCombat.ts'
import { colossusWholeDifficulty, resolveColossusMove } from '../rules/colossusSpace.ts'
import { effectiveDifficulty } from '../rules/hopeFear.ts'
import { pcsInPlay } from '../rules/party.ts'
import { useStore } from '../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { notifyUndoable } from './ui/undoActions.ts'
import { collapseReady, FURY, resolveColossusFury, resolveShrugOff, segmentClimbBonus, SHRUG_OFF } from '../rules/colossusFeatures.ts'
import { runDomainAction } from '../store/domainActions.ts'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { t } from '../i18n/i18n.ts'

export function ColossusSpacePanel({ combat, group, patch }: { combat: Combat; group: ColossusCombat; patch: (update: Partial<ColossusCombat>) => void }) {
  const pcs = usePcsInPlay()
  const [pcId, setPcId] = useState(pcs[0]?.id ?? ''), [targetId, setTargetId] = useState('')
  const [confirmed, setConfirmed] = useState(false), [reason, setReason] = useState(''), [problem, setProblem] = useState('')
  // azioni del colosso: chi fallisce il Tiro Reazione e conferma del GM
  const [failed, setFailed] = useState<string[]>([]), [actionConfirmed, setActionConfirmed] = useState(false), [actionMessage, setActionMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const shrugSegment = combat.adversaries.find((a) => group.segmentIds.includes(a.id) && !a.defeated && !group.brokenIds.includes(a.id) && a.template.features.some((f) => SHRUG_OFF.test(f.name.trim())))
  const furySegment = combat.adversaries.find((a) => group.segmentIds.includes(a.id) && !a.defeated && a.template.features.some((f) => FURY.test(f.name.trim())))
  const occupants = pcs.filter((p) => Object.hasOwn(group.positions ?? {}, p.id))
  function colossusAction(kind: 'shrug' | 'fury') {
    let note = ''
    const error = runDomainAction((s) => {
      const r = kind === 'shrug' ? resolveShrugOff(s.pcs, s.combat!, s.fear, { groupId: group.id, segmentId: shrugSegment!.id, failedIds: failed, confirmed: actionConfirmed, eventId: crypto.randomUUID() }) : resolveColossusFury(s.pcs, s.combat!, s.fear, { segmentId: furySegment!.id, failedIds: failed, confirmed: actionConfirmed, eventId: crypto.randomUUID() })
      note = r.note ?? ''; return r
    })
    setActionMessage(error ? { text: error, ok: false } : { text: note, ok: true })
    if (!error) { setFailed([]); setActionConfirmed(false) }
  }
  const label = (id: string) => combat.adversaries.find((a) => a.id === id)?.label ?? id
  function move() {
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return setProblem(changed)
    const s = useStore.getState()
    if (!s.combat || s.combat.id !== combat.id) return setProblem(t('Scontro cambiato: riapri le posizioni.'))
    const result = resolveColossusMove(s.combat, pcsInPlay(s.pcs, s.campaign), { groupId: group.id, pcId, targetId, confirmed, overrideReason: reason })
    if (!result.combat) return setProblem(result.problem ?? t('Movimento non disponibile.'))
    useStore.setState({ combat: result.combat }); s.addLog('combat', result.note!)
    setConfirmed(false); setReason(''); setProblem(''); notifyUndoable(t('Posizione del PG aggiornata.'))
  }
  return <details className="stack tight"><summary>{t('Posizioni e adiacenze di {name}', { name: group.name })}</summary><div className="stack">
    <p>{t('Contro il segmento occupato, gli attacchi del PG hanno un vantaggio aggiuntivo. L’attacco base di quel segmento non può sceglierlo come bersaglio; una caratteristica può farlo solo se il testo lo permette espressamente.')}</p>
    <p>{t('Difficoltà per effetti sull’intero colosso:')}{' '}<b>{colossusWholeDifficulty(combat, group.id, effectiveDifficulty)}</b>{t(', la maggiore fra tutti i segmenti. Le singole azioni usano la Difficoltà del proprio bersaglio.')}</p>
    <details><summary>{t('Configura adiacenze e segmenti non scalabili')}</summary><div className="stack tight">
      {group.segmentIds.flatMap((id, i) => group.segmentIds.slice(i + 1).map((other) => <label key={`${id}:${other}`}><input type="checkbox" checked={Array.isArray(group.adjacency?.[id]) && group.adjacency![id].includes(other)} onChange={(e) => {
        const adjacency: Record<string, string[]> = Object.assign(Object.create(null), group.adjacency)
        for (const [a, b] of [[id, other], [other, id]]) adjacency[a] = e.target.checked ? [...(adjacency[a] ?? []), b] : (adjacency[a] ?? []).filter((x) => x !== b)
        patch({ adjacency })
      }} />{t('Adiacenti: {label}', { label: label(id) })} e {label(other)}</label>))}
      {group.segmentIds.map((id) => <label key={id}><input type="checkbox" checked={group.unclimbableIds?.includes(id) ?? false} onChange={(e) => patch({ unclimbableIds: e.target.checked ? [...(group.unclimbableIds ?? []), id] : (group.unclimbableIds ?? []).filter((x) => x !== id) })} />{t('Non scalabile prima del crollo: {label}', { label: label(id) })}</label>)}
      {group.segmentIds.map((id) => <label key={`leg-${id}`}><input type="checkbox" checked={group.legIds?.includes(id) ?? false} onChange={(e) => patch({ legIds: e.target.checked ? [...(group.legIds ?? []), id] : (group.legIds ?? []).filter((x) => x !== id) })} />{t('Gamba o zampa per il Collasso: {label}', { label: label(id) })}</label>)}
      {collapseReady(combat, group) && !group.collapsed && <p className="callout" role="status">{t('Collasso innescato: ogni gamba o zampa indicata ha al massimo 1 PF residuo. Conferma il crollo se il colosso ha questa reazione.')}</p>}
      <label><input type="checkbox" checked={group.collapsed ?? false} onChange={(e) => patch({ collapsed: e.target.checked })} />{t('Il GM conferma che il colosso è crollato')}</label>
      <small>{t('Il crollo rende scalabili questi segmenti; non infligge danni né applica altre conseguenze. Un segmento Distrutto rimane fisicamente presente.')}</small>
    </div></details>
    {pcs.map((p) => <small key={p.id}>{p.name}: {Object.hasOwn(group.positions ?? {}, p.id) ? label(group.positions![p.id]) : t('fuori da questo colosso')}</small>)}
    {combat.adversaries.filter((a) => group.segmentIds.includes(a.id) && segmentClimbBonus(a) !== 0).map((a) => <small key={`climb-${a.id}`}>{t('Arrampicata su {label}: Difficoltà {n} per scalarlo (', { label: a.label, n: effectiveDifficulty(a) + segmentClimbBonus(a) })}{segmentClimbBonus(a) > 0 ? '+' : ''}{segmentClimbBonus(a)})</small>)}
    {(shrugSegment || furySegment) && <fieldset className="stack tight"><legend>{t('Azioni del colosso')}</legend>
      <small>{t('Spunta chi fallisce il Tiro Reazione: Forza per Scrollarsi di Dosso (creature sul colosso), Presenza per la Furia (PG entro Remota).')}</small>
      {(shrugSegment ? occupants : pcs).map((p) => <label key={`fail-${p.id}`}><input type="checkbox" checked={failed.includes(p.id)} onChange={(e) => setFailed(e.target.checked ? [...failed, p.id] : failed.filter((x) => x !== p.id))} />{t('Fallisce la reazione: {name}', { name: p.name })}</label>)}
      <label><input type="checkbox" checked={actionConfirmed} onChange={(e) => setActionConfirmed(e.target.checked)} />{t('Confermo creature coinvolte e Tiri Reazione risolti al tavolo')}</label>
      <div className="row tight">{shrugSegment && <button className="small" disabled={!actionConfirmed} onClick={() => colossusAction('shrug')}>{t('Scrollarsi di Dosso · 1 Paura')}</button>}{furySegment && <button className="small" disabled={!actionConfirmed} onClick={() => colossusAction('fury')}>{t('Furia · 2 Paure')}</button>}</div>
      {actionMessage && <p role={actionMessage.ok ? 'status' : 'alert'}>{actionMessage.text}</p>}
    </fieldset>}
    <div className="fields"><label className="field">{t('PG da spostare')}<select value={pcId} onChange={(e) => { setPcId(e.target.value); setConfirmed(false) }}>{pcs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="field">{t('Destinazione sul colosso')}<select value={targetId} onChange={(e) => { setTargetId(e.target.value); setConfirmed(false) }}><option value="">{t('Terreno · scendi dal colosso')}</option>{group.segmentIds.map((id) => <option key={id} value={id}>{label(id)}</option>)}</select></label>
    </div>
    <small>{t('Salire e saltare richiede il tiro appropriato concordato con il GM; passare fra segmenti richiede adiacenza. Muoversi entro lo stesso segmento normalmente non richiede altri tiri. Registra qui il risultato già risolto: nessun tiro o costo viene ripetuto.')}</small>
    <small>{t('Se un effetto sposterebbe il colosso, si sposta invece il PG: concorda la destinazione e registrala come movimento speciale. Aggiorna separatamente le altre distanze nel Teatro della mente secondo la scena.')}</small>
    <label className="field">{t('Motivo del movimento speciale o della correzione GM')}<input value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false) }} placeholder={t('Solo per volo, teletrasporto, movimento forzato o correzione')} /></label>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo movimento e relativo tiro già risolti con il GM')}</label>
    <button disabled={!confirmed || !pcId} onClick={move}>{t('Registra la posizione')}</button>
    {problem && <p role="alert">{problem}</p>}
  </div></details>
}
