import { useState } from 'react'
import { frozen, thawFrozen } from '../../rules/terranamancer.ts'
import type { Condition, EffectModifiers, PC, PcEffect, PcResource } from '../../types.ts'
import { CONDITIONS, TRAITS } from '../../rules/constants.ts'
import { conditionSources, effectsOf, EXPIRY_LABEL, REFRESH_LABEL, resourcesOf } from '../../rules/effects.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { signed } from '../../utils.ts'
import { Modal } from '../common.tsx'
import { isUnstoppable } from '../../rules/classState.ts'
import { t } from '../../i18n/i18n.ts'
import { traitLabel } from '../../i18n/labels.ts'

const MODIFIERS = [
  ['proficiency', t('Competenza')],
  ['evasion', t('Evasione')], ['armorScore', t('Punteggio Armatura')], ['major', t('Soglia Maggiore')],
  ['severe', t('Soglia Grave')], ['attack', t('Tiri attacco')], ['damage', t('Danni')],
] as const

/** Solo GM: nessuna fonte o descrizione viene proiettata sullo schermo giocatori. */
export function EffectsPanel({ pc, compact = false }: { pc: PC; compact?: boolean }) {
  const [editor, setEditor] = useState<'effect' | 'resource' | null>(null)
  const [problem, setProblem] = useState('')
  const effects = effectsOf(pc)
  const resources = resourcesOf(pc)
  const sources = conditionSources(pc)
  const fresh = () => useStore.getState().pcs.find((p) => p.id === pc.id)
  const content = (
    <div className="stack tight">
      <small className="muted">{t('Fonte e durata indipendenti. Le vecchie condizioni restano annotazioni manuali: l’app non ne inventa l’origine.')}</small>
      {sources.map((s, i) => <small key={`${s.condition}-${i}`}>{CONDITIONS.find((c) => c.key === s.condition)?.name}: {s.source}</small>)}
      {isUnstoppable(pc) && <small>{t('Inarrestabile: Trattenuto e Vulnerabile sospesi per immunità; le cause restano registrate.')}</small>}
      {effects.map((e) => (
        <div className="callout stack tight" key={e.id}>
          <div className="row between"><b>{e.name}</b><button className="small ghost" aria-label={t('Termina {name}', { name: e.name })} onClick={() => {
            const p = fresh()
            if (p) useStore.getState().updatePc(p.id, { effects: effectsOf(p).filter((x) => x.id !== e.id) })
          }}>{t('Termina')}</button></div>
          <small>{e.source} · {EXPIRY_LABEL[e.expires]}</small>
          {!!e.restMoves && <small>+{t('{restMoves} mosse di interludio', { restMoves: e.restMoves })}</small>}
          {e.modifiers && <small>{[...MODIFIERS.map(([key, label]) => e.modifiers?.[key] ? `${label} ${signed(e.modifiers[key]!)}` : ''), ...TRAITS.map((traitDef) => e.modifiers?.traits?.[traitDef.key] ? `${traitLabel(traitDef.key)} ${signed(e.modifiers.traits[traitDef.key]!)}` : '')].filter(Boolean).join(' · ')}</small>}
        </div>
      ))}
      {resources.map((r) => (
        <div className="callout stack tight" key={r.id}>
          <div className="row between">
            <b>{r.name}: {r.current}/{r.max}</b>
            <div className="row tight">
              <button className="small" disabled={r.current < 1} aria-label={t('Spendi {name}', { name: r.name })} onClick={() => setProblem(useStore.getState().usePcAbility(pc.id, { name: t('spende {name}', { name: r.name }), costs: { resources: { [r.id]: 1 } } }) ?? '')}>{t('Spendi 1')}</button>
              <button className="small ghost" disabled={r.current >= r.max} aria-label={t('Recupera {name}', { name: r.name })} onClick={() => {
                const p = fresh()
                if (p) useStore.getState().updatePc(p.id, { resources: resourcesOf(p).map((x) => x.id === r.id ? { ...x, current: Math.min(x.max, x.current + 1) } : x) })
              }}>+1</button>
              <button className="small ghost" aria-label={t('Rimuovi risorsa {name}', { name: r.name })} onClick={() => {
                const p = fresh()
                if (p) useStore.getState().updatePc(p.id, { resources: resourcesOf(p).filter((x) => x.id !== r.id) })
              }}>{t('Rimuovi')}</button>
            </div>
          </div>
          <small>{t('{source} · Ricarica: {REFRESH_LABEL}', { source: r.source, REFRESH_LABEL: REFRESH_LABEL[r.refresh] })}</small>
        </div>
      ))}
      {!effects.length && !resources.length && <small className="muted">{t('Nessun effetto o contatore aggiuntivo.')}</small>}
      {frozen(pc) && <button className="small" disabled={pc.hope < 1} onClick={() => {
        const p = fresh(), thawed = p && thawFrozen(p)
        if (!thawed?.pc) return setProblem(thawed?.problem ?? t('Scheda non disponibile.'))
        useStore.getState().updatePc(thawed.pc.id, thawed.pc); useStore.getState().addLog('hope', t('{name} spende 1 Speranza ed elimina Congelato', { name: thawed.pc.name })); setProblem('')
      }}>{t('Congelato · spendi 1 Speranza per liberarti')}</button>}
      {problem && <p role="alert">{problem}</p>}
      <div className="row tight">
        <button className="small" onClick={() => setEditor('effect')}>{t('Aggiungi effetto')}</button>
        <button className="small" onClick={() => setEditor('resource')}>{t('Aggiungi risorsa')}</button>
      </div>
      {editor === 'effect' && <EffectEditor pcId={pc.id} onClose={() => setEditor(null)} />}
      {editor === 'resource' && <ResourceEditor pcId={pc.id} onClose={() => setEditor(null)} />}
    </div>
  )
  return compact ? <details className="effects-panel"><summary>{t('Effetti e risorse ({n}', { n: effects.length + resources.length })})</summary>{content}</details> : <section className="panel stack effects-panel" aria-label={t('Effetti e risorse di {name}', { name: pc.name })}><h3>{t('Effetti e risorse')}</h3>{content}</section>
}

function EffectEditor({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const [name, setName] = useState('')
  const [source, setSource] = useState(t('Manuale GM'))
  const [expires, setExpires] = useState<PcEffect['expires']>('scene')
  const [conditions, setConditions] = useState<Condition[]>([])
  const [modifiers, setModifiers] = useState<Partial<EffectModifiers>>({})
  const [hope, setHope] = useState(0)
  const [stress, setStress] = useState(0)
  const [armor, setArmor] = useState(0)
  const [resourceId, setResourceId] = useState('')
  const [resourceCost, setResourceCost] = useState(1)
  const [problem, setProblem] = useState('')
  const pc = useStore((s) => s.pcs.find((p) => p.id === pcId))
  const number = (raw: string) => Math.max(-20, Math.min(20, Math.trunc(Number(raw) || 0)))
  const save = () => {
    if (!name.trim()) return
    const effect: PcEffect = { id: uid('effect'), name: name.trim(), source: source.trim() || 'Manuale GM', expires, conditions, modifiers }
    const error = useStore.getState().usePcAbility(pcId, { name: t('attiva {name}', { name: effect.name }), costs: { hope, stress, armor, ...(resourceId ? { resources: { [resourceId]: resourceCost } } : {}) }, effects: [effect] })
    if (error) setProblem(error)
    else onClose()
  }
  return (
    <Modal title={t('Nuovo effetto')} onClose={onClose}>
      <div className="fields">
        <label className="field">{t('Nome effetto')}<input autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">{t('Fonte effetto')}<input maxLength={120} value={source} onChange={(e) => setSource(e.target.value)} /></label>
        <label className="field">{t('Termine effetto')}<select value={expires} onChange={(e) => setExpires(e.target.value as PcEffect['expires'])}>{Object.entries(EXPIRY_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      </div>
      <div className="row">{CONDITIONS.map((c) => <label key={c.key}><input type="checkbox" checked={conditions.includes(c.key)} onChange={(e) => setConditions(e.target.checked ? [...conditions, c.key] : conditions.filter((x) => x !== c.key))} /> {c.name}</label>)}</div>
      <details><summary>{t('Modificatori numerici')}</summary><div className="fields">
        {MODIFIERS.map(([key, label]) => <label className="field" key={key}>{label}<input type="number" min={-20} max={20} value={modifiers[key] ?? 0} onChange={(e) => setModifiers({ ...modifiers, [key]: number(e.target.value) })} /></label>)}
        {TRAITS.map((traitDef) => <label className="field" key={traitDef.key}>{traitLabel(traitDef.key)}<input type="number" min={-20} max={20} value={modifiers.traits?.[traitDef.key] ?? 0} onChange={(e) => setModifiers({ ...modifiers, traits: { ...modifiers.traits, [traitDef.key]: number(e.target.value) } })} /></label>)}
      </div></details>
      <details><summary>{t('Costo di attivazione (una sola volta)')}</summary><div className="fields">
        <label className="field">{t('Speranza da spendere')}<input type="number" min={0} max={100} value={hope} onChange={(e) => setHope(Number(e.target.value))} /></label>
        <label className="field">{t('Stress da segnare')}<input type="number" min={0} max={12} value={stress} onChange={(e) => setStress(Number(e.target.value))} /></label>
        <label className="field">{t('Armatura da segnare')}<input type="number" min={0} max={12} value={armor} onChange={(e) => setArmor(Number(e.target.value))} /></label>
        <label className="field">{t('Risorsa da spendere')}<select value={resourceId} onChange={(e) => setResourceId(e.target.value)}><option value="">{t('Nessuna')}</option>{pc && resourcesOf(pc).map((r) => <option key={r.id} value={r.id}>{r.name} ({r.current}/{r.max})</option>)}</select></label>
        {resourceId && <label className="field">{t('Quantità risorsa')}<input type="number" min={1} max={100} value={resourceCost} onChange={(e) => setResourceCost(Number(e.target.value))} /></label>}
      </div><small>{t('Nessun costo parziale: l’effetto si applica solo se tutte le risorse bastano.')}</small></details>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!name.trim()} onClick={save}>{t('Attiva effetto')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </Modal>
  )
}

function ResourceEditor({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const [name, setName] = useState('')
  const [source, setSource] = useState(t('Manuale GM'))
  const [max, setMax] = useState(1)
  const [refresh, setRefresh] = useState<PcResource['refresh']>('session')
  return (
    <Modal title={t('Nuova risorsa')} onClose={onClose}>
      <div className="fields">
        <label className="field">{t('Nome risorsa')}<input autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">{t('Fonte risorsa')}<input maxLength={120} value={source} onChange={(e) => setSource(e.target.value)} /></label>
        <label className="field">{t('Quantità massima')}<input type="number" min={1} max={100} value={max} onChange={(e) => setMax(Math.max(1, Math.min(100, Math.trunc(Number(e.target.value) || 1))))} /></label>
        <label className="field">{t('Ricarica risorsa')}<select value={refresh} onChange={(e) => setRefresh(e.target.value as PcResource['refresh'])}>{Object.entries(REFRESH_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      </div>
      <div className="row"><button className="primary" disabled={!name.trim()} onClick={() => {
        const p = useStore.getState().pcs.find((pc) => pc.id === pcId)
        if (!p) return
        useStore.getState().updatePc(p.id, { resources: [...resourcesOf(p), { id: uid('resource'), name: name.trim(), source: source.trim() || 'Manuale GM', current: max, max, refresh }] })
        onClose()
      }}>{t('Crea risorsa')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </Modal>
  )
}
