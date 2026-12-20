import { useState } from 'react'
import { useStore, uid } from '../../store/useStore.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { applyWeredragonCurse } from '../../store/weredragonCurseActions.ts'
import type { WeredragonCurseRequest } from '../../rules/weredragonCurses.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function WeredragonCurseDialog({ onClose, initialPcId, initialKind = 'petrify' }: { onClose: () => void; initialPcId?: string; initialKind?: WeredragonCurseRequest['kind'] }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), templates = useStore((s) => s.adversaries), combat = useStore((s) => s.combat)
  const party = pcsInPlay(pcs, campaign), [stamp] = useState(rollCommandStamp)
  const [kind, setKind] = useState<WeredragonCurseRequest['kind']>(initialKind), [pcId, setPcId] = useState(initialPcId ?? party[0]?.id ?? '')
  const [avoid, setAvoid] = useState(false), [failed, setFailed] = useState(false), [location, setLocation] = useState('')
  const [templateId, setTemplateId] = useState(''), [selected, setSelected] = useState<string[]>(initialPcId && party.some((p) => p.id === initialPcId && p.hf?.curse) ? [initialPcId] : [])
  const [method, setMethod] = useState<'sword' | 'zoetrope' | 'magic'>('sword'), [source, setSource] = useState(false), [range, setRange] = useState(false)
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const pc = party.find((p) => p.id === pcId)
  const apply = () => {
    let request: WeredragonCurseRequest
    if (kind === 'cure') request = { kind, pcIds: selected, method, sourceConfirmed: source, rangeConfirmed: range, confirmed }
    else if (kind === 'recover') {
      if (!range) return setProblem(t('Conferma la presenza nel luogo e il recupero effettivo degli oggetti.'))
      request = { kind, pcId, confirmed, atLocation: true }
    }
    else {
      if (!failed) return setProblem(t('Conferma il fallimento della reazione prima di applicare la conseguenza.'))
      request = kind === 'petrify' ? { kind, pcId, choice: avoid ? 'hope' : 'curse', reactionFailed: true, confirmed, location }
        : { kind, pcId, choice: avoid ? 'stress' : 'curse', reactionFailed: true, confirmed, location, template: templates.find((tpl) => tpl.id === templateId), adversaryId: uid('cursed-drake') }
    }
    const issue = applyWeredragonCurse(stamp, request)
    if (issue) setProblem(issue); else onClose()
  }
  return <Modal title={t('Maledizioni del Regno')} onClose={onClose} wide><div className="stack">
    <p>{t('Risolvi la reazione con il GM, poi applica una sola conseguenza. Questa procedura non paga i costi di Forlorne: se necessari, registrali dalla sua caratteristica.')}</p>
    <label>{t('Procedura della maledizione')}<select aria-label={t('Procedura della maledizione')} value={kind} onChange={(e) => { setKind(e.target.value as WeredragonCurseRequest['kind']); setConfirmed(false); setProblem(''); setRange(false); setSource(false) }}><option value="petrify">{t('Pietrificazione')}</option><option value="weredrake">{t('Maledizione del Dracoide')}</option><option value="cure">{t('Cura magica')}</option><option value="recover">{t('Recupera equipaggiamento lasciato')}</option></select></label>
    {kind !== 'cure' && <label>{t('PG interessato')}<select aria-label={t('PG della maledizione')} value={pcId} onChange={(e) => { setPcId(e.target.value); setConfirmed(false) }}>{party.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    {(kind === 'petrify' || kind === 'weredrake') && <>
      <label><input type="checkbox" checked={failed} onChange={(e) => { setFailed(e.target.checked); setConfirmed(false) }} />{t('Confermo la reazione fallita richiesta dalla caratteristica')}</label>
      <label><input type="checkbox" checked={avoid} onChange={(e) => { setAvoid(e.target.checked); setConfirmed(false) }} />{kind === 'petrify' ? t('Evita la maledizione pagando 3 Speranze') : t('Evita la maledizione segnando 3 Stress')}</label>
      <label>{t('Luogo della conseguenza')}<input aria-label={t('Luogo della conseguenza')} maxLength={240} value={location} onChange={(e) => { setLocation(e.target.value); setConfirmed(false) }} /></label>
      {kind === 'weredrake' && !avoid && <><p>{t('Serve uno scontro e una scheda Dracoide scelta e adattata dal GM al rango. Il PG lascia equipaggiamento e bottino a terra; la cura restituisce il controllo, senza recuperare gli oggetti o i ricordi.')}</p><label>{t('Scheda del Dracoide')}<select aria-label={t('Scheda del Dracoide')} value={templateId} onChange={(e) => { setTemplateId(e.target.value); setConfirmed(false) }}><option value="">{t('Scegli la scheda verificata dal GM')}</option>{templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{t('{name} · rango {tier}', { name: tpl.name, tier: tpl.tier })}</option>)}</select></label>{!combat && <p role="alert">{t('Avvia uno scontro prima di creare il Dracoide sotto il controllo del GM.')}</p>}</>}
      {kind === 'petrify' && !avoid && <p>{t('PG Trattenuto e Vulnerabile, soglie +10, impossibilitato ad agire. Equipaggiamento pietrificato insieme al PG. Il riposo non rimuove la maledizione.')}</p>}
    </>}
    {kind === 'cure' && <>
      <label>{t('Fonte della cura')}<select aria-label={t('Fonte della cura')} value={method} onChange={(e) => { setMethod(e.target.value as typeof method); setConfirmed(false); setSource(false); setRange(false) }}><option value="sword">{t('Spada bastarda di lavanda')}</option><option value="zoetrope">{t('Zootropio')}</option><option value="magic">{t('Altra magia pertinente confermata dal GM')}</option></select></label>
      {party.filter((p) => p.hf?.curse).map((p) => <label key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={(e) => { setSelected(e.target.checked ? [...selected, p.id] : selected.filter((id) => id !== p.id)); setConfirmed(false) }} />{t('Cura {name}', { name: p.name })}</label>)}
      <label><input type="checkbox" checked={source} onChange={(e) => { setSource(e.target.checked); setConfirmed(false) }} />{method === 'zoetrope' ? t('Zootropio acceso e in rotazione') : method === 'sword' ? t('Oggetto magico corretto, identificato dal GM') : t('Magia capace di rimuovere questa maledizione')}</label>
      <label><input type="checkbox" checked={range} onChange={(e) => { setRange(e.target.checked); setConfirmed(false) }} />{method === 'sword' ? t('Tutti i destinatari toccati dalla spada') : method === 'zoetrope' ? t('Tutti i destinatari entro Ravvicinata dallo Zootropio') : t('Portata e presupposti della magia rispettati')}</label>
    </>}
    {kind === 'recover' && <><p>{pc?.curseEquipment ? t('Equipaggiamento lasciato: {location}.', { location: pc.curseEquipment.location }) : t('Nessun equipaggiamento lasciato registrato per questo PG.')}{' '}{t('Il recupero richiede cura già avvenuta e carico attuale vuoto, per evitare duplicazioni. Le armature già custodite altrove restano separate.')}</p><label><input type="checkbox" checked={range} onChange={(e) => { setRange(e.target.checked); setConfirmed(false) }} />{t('Confermo presenza nel luogo e oggetti effettivamente recuperabili')}</label></>}
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo presupposti e conseguenza non ancora applicata')}</label>
    {problem && <p role="alert">{problem}</p>}
    <button className="primary" disabled={!confirmed} onClick={apply}>{t('Applica la conseguenza una volta')}</button>
  </div></Modal>
}
