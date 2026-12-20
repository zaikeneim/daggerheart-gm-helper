import { useState } from 'react'
import type { AdversaryInstance } from '../types.ts'
import { resolveTerranamancy, TERRA_SPELLS, type TerraSpell } from '../rules/terranamancer.ts'
import { pcsInPlay } from '../rules/party.ts'
import { runDomainAction } from '../store/domainActions.ts'
import { uid, useStore } from '../store/useStore.ts'
import { Modal } from './common.tsx'
import { t } from '../i18n/i18n.ts'

/** Terranamante: 1 Stress dell'avversario, effetto dell'habitat confermato, reazioni o colpi decisi al tavolo. */
export function TerranamancerDialog({ inst, onClose }: { inst: AdversaryInstance; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), party = pcsInPlay(pcs, campaign)
  const [spell, setSpell] = useState<TerraSpell>('heat'), [targets, setTargets] = useState<string[]>([]), [affected, setAffected] = useState<string[]>([])
  const [values, setValues] = useState(''), [confirmed, setConfirmed] = useState(false), [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const [id, setId] = useState(() => uid('terra'))
  const info = TERRA_SPELLS[spell], tier = Math.min(4, Math.max(1, inst.template.tier || 1))
  const outcome = info.roll === 'attack' ? t('colpito') : t('fallisce la reazione')
  function apply() {
    let note = ''
    const error = runDomainAction((s) => { const r = resolveTerranamancy(s.pcs, s.combat, { id, enemyId: inst.id, spell, confirmed, targetIds: targets, affectedIds: affected, ...(values.trim() ? { values: values.trim().split(/[\s,;]+/).map(Number) } : {}) }); note = r.note ?? ''; return r })
    setMessage(error ? { text: error, ok: false } : { text: note, ok: true })
    if (!error) { setId(uid('terra')); setConfirmed(false); setTargets([]); setAffected([]); setValues('') }
  }
  return <Modal title={t('Terranamante · {label}', { label: inst.label })} onClose={onClose} wide><div className="stack">
    <label>{t('Effetto dell’habitat')}<select aria-label={t('Effetto dell’habitat')} value={spell} onChange={(e) => { setSpell(e.target.value as TerraSpell); setAffected([]); setValues(''); setMessage(null) }}>{(Object.keys(TERRA_SPELLS) as TerraSpell[]).map((k) => <option key={k} value={k}>{TERRA_SPELLS[k].name} · {TERRA_SPELLS[k].habitats}</option>)}</select></label>
    <small className="muted">{t('Costo: 1 Stress dell’avversario. Portata: {range}', { range: info.range })}.{info.reaction ? t(' Reazione di {reaction} contro la Difficoltà dell’avversario.', { reaction: info.reaction }) : info.roll === 'attack' ? t(' Attacco dell’avversario contro l’Evasione di ciascun PG.') : ''}{info.die ? t(' Danno: {tier}d{die} {type}{direct}.', { tier, die: info.die, type: info.type === 'mag' ? 'magici' : 'fisici', direct: info.direct ? ' diretti' : '' }) : ''}</small>
    {info.roll !== 'none' && <fieldset className="stack tight"><legend>{t('PG nella portata · chi {outcome}', { outcome })}</legend>{party.filter((p) => !p.dead).map((p) => <div className="row tight" key={p.id}>
      <label><input type="checkbox" checked={targets.includes(p.id)} onChange={(e) => { setTargets(e.target.checked ? [...targets, p.id] : targets.filter((picked) => picked !== p.id)); if (!e.target.checked) setAffected(affected.filter((picked) => picked !== p.id)) }} />{p.name}</label>
      {targets.includes(p.id) && <label><input type="checkbox" checked={affected.includes(p.id)} onChange={(e) => setAffected(e.target.checked ? [...affected, p.id] : affected.filter((picked) => picked !== p.id))} />{outcome} · {p.name}</label>}
    </div>)}</fieldset>}
    {info.die && <label>{t('Dadi del danno al tavolo ({tier}d{die}, vuoto: app)', { tier, die: info.die })}<input aria-label={t('Dadi del Terranamante al tavolo')} value={values} onChange={(e) => setValues(e.target.value)} /></label>}
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo habitat della posizione attuale, portata e risultati delle reazioni o degli attacchi')}</label>
    <button className="primary" disabled={!confirmed} onClick={apply}>{t('Segna 1 Stress e risolvi l’effetto')}</button>
    {message && <p role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
  </div></Modal>
}
