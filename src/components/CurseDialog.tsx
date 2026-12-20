import { useState } from 'react'
import type { AdversaryInstance } from '../types.ts'
import { curseDie, curseKinds, resolveCurse, type CurseKind } from '../rules/andaluriaCurses.ts'
import { pcsInPlay } from '../rules/party.ts'
import { runDomainAction } from '../store/domainActions.ts'
import { uid, useStore } from '../store/useStore.ts'
import { Modal } from './common.tsx'
import { t } from '../i18n/i18n.ts'

/** Maledizioni di Andaluria: esito dell'attacco, Paura, danno, trasformazione o conto in un'unica conferma. */
export function CurseDialog({ inst, onClose }: { inst: AdversaryInstance; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), party = pcsInPlay(pcs, campaign).filter((p) => !p.dead)
  const kinds = curseKinds(inst)
  const [kind, setKind] = useState<CurseKind>(kinds[0] ?? 'vampire'), [pcId, setPcId] = useState(party[0]?.id ?? '')
  const [consent, setConsent] = useState(false), [hit, setHit] = useState(false), [useArmor, setUseArmor] = useState(false)
  const [values, setValues] = useState(''), [d6, setD6] = useState(''), [confirmed, setConfirmed] = useState(false), [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const [id] = useState(() => uid('curse')), tier = Math.min(4, Math.max(1, inst.template.tier || 1))
  function apply() {
    let note = ''
    const error = runDomainAction((s) => { const r = resolveCurse(s.pcs, s.combat, s.countdowns, s.fear, { id, enemyId: inst.id, pcId, kind, confirmed, consent, hit, useArmor, ...(values.trim() ? { values: values.trim().split(/[\s,;]+/).map(Number) } : {}), ...(d6 ? { d6: Number(d6) } : {}) }); note = r.note ?? ''; return r })
    setMessage(error ? { text: error, ok: false } : { text: note, ok: true })
  }
  return <Modal title={t('Maledizione · {label}', { label: inst.label })} onClose={onClose} wide><div className="stack">
    {kinds.length > 1 && <label>{t('Maledizione')}<select aria-label={t('Maledizione')} value={kind} onChange={(e) => setKind(e.target.value as CurseKind)}>{kinds.map((k) => <option key={k} value={k}>{k === 'vampire' ? t('del Vampiro') : t('del Lupo')}</option>)}</select></label>}
    <small className="muted">{t('Attacco contro un bersaglio in Mischia; sul successo 1 Paura e {tier}d{curseDie} danni fisici.', { tier, curseDie: curseDie(kind) })}{' '}{kind === 'vampire' ? t('Poi un d6: se coincide con un dado del danno, il PG segna tutto lo Stress e diventa Vampiro.') : t('Con un danno Maggiore o superiore parte il conto della licantropia (6).')}{' '}{t('Il consenso del giocatore rende automatici successo e conseguenza.')}</small>
    <label>{t('Bersaglio')}<select aria-label={t('Bersaglio della maledizione')} value={pcId} onChange={(e) => setPcId(e.target.value)}>{party.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t('Il giocatore desidera la trasformazione: attacco riuscito automaticamente')}</label>
    {!consent && <label><input type="checkbox" checked={hit} onChange={(e) => setHit(e.target.checked)} />{t('L’attacco colpisce, dopo reazioni e difese')}</label>}
    <label><input type="checkbox" checked={useArmor} onChange={(e) => setUseArmor(e.target.checked)} />{t('Il PG segna una Casella Armatura contro questo danno')}</label>
    <div className="row"><label>{t('Dadi del danno al tavolo ({tier}d{curseDie}, vuoto: app)', { tier, curseDie: curseDie(kind) })}<input aria-label={t('Dadi della maledizione al tavolo')} value={values} onChange={(e) => setValues(e.target.value)} /></label>
      {kind === 'vampire' && !consent && <label>{t('D6 del Vampiro (vuoto: app)')}<input aria-label={t('D6 del Vampiro')} type="number" min={1} max={6} value={d6} onChange={(e) => setD6(e.target.value)} /></label>}</div>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo bersaglio in Mischia, esito e consenso discussi al tavolo')}</label>
    <button className="primary" disabled={!confirmed || !pcId || !!message?.ok} onClick={apply}>{t('Spendi 1 Paura e risolvi la maledizione')}</button>
    {message && <p role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
  </div></Modal>
}
