import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { pcCommandProblem, pcCommandStamp } from '../../store/pcCommandGuard.ts'
import { createOrAssignTalisman, type TalismanRequest } from '../../rules/hopeFearTalisman.ts'
import { hfPoolValue } from '../../rules/hopeFearPools.ts'
import { hfUseAvailable } from '../../rules/hopeFearCosts.ts'
import { Field, Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

/** Creazione normale distinta dalla registrazione GM di un oggetto già esistente. */
export function TalismanDialog({ ownerId, onClose }: { ownerId: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), owner = pcs.find((p) => p.id === ownerId)
  const [stamp] = useState(pcCommandStamp)
  const [mode, setMode] = useState<TalismanRequest['mode']>(owner && hfPoolValue(owner, 'talisman') > 0 ? 'assign' : 'create')
  const [bearerId, setBearerId] = useState(owner?.hf?.talismanBearerId ?? ownerId), [hope, setHope] = useState(1)
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  if (!owner) return <Modal title={t('Talismano non disponibile')} onClose={onClose}><p>{t('Il proprietario non è più fra i PG.')}</p></Modal>
  const tokens = hfPoolValue(owner, 'talisman'), canCreate = hfUseAvailable(owner, 'talisman') && tokens === 0
  function apply() {
    const s = useStore.getState()
    const changed = pcCommandProblem(stamp)
    if (changed) return setProblem(changed)
    const result = createOrAssignTalisman(s.pcs, ownerId, { mode, bearerId, hope, confirmed })
    if (!result.pcs) { setProblem(result.problem!); return }
    useStore.setState({ pcs: result.pcs }); s.addLog('note', t('Il GM aggiorna una protezione temporanea.')); onClose()
  }
  return <Modal title={t('Talismano Incantato · {name}', { name: owner.name })} onClose={onClose}>
    <p className="muted">{t('Gettoni e ricarica appartengono a {name}, non al portatore. Finiscono quando il proprietario riposa. La consegna non crea gettoni e non ricarica la capacità.', { name: owner.name })}</p>
    <Field label={t('Operazione')}><select value={mode} onChange={(e) => { setMode(e.target.value as TalismanRequest['mode']); setConfirmed(false); setProblem('') }}>
      <option value="create">{t('Crea · paga Speranza · 1/riposo')}</option>
      <option value="assign">{t('Registra consegna GM di un talismano esistente')}</option>
    </select></Field>
    <Field label={t('Portatore del talismano')}><select value={bearerId} onChange={(e) => setBearerId(e.target.value)}>
      {pcs.map((p) => <option key={p.id} value={p.id} disabled={p.dead}>{p.name}{p.id === ownerId ? t(' · sé stesso') : ''}</option>)}
    </select></Field>
    {mode === 'create' ? <>
      <Field label={t('Speranze da spendere')}><input type="number" min={1} max={owner.hope} value={hope} onChange={(e) => setHope(Number(e.target.value))} /></Field>
      <p>{t('Costo: {hope} Speranze → {hope2} gettoni. Disponibili: {hope3} Speranze.', { hope, hope2: hope, hope3: owner.hope })}</p>
      {!canCreate && <p role="status">{t('Creazione già usata o talismano ancora presente: attendi il riposo del proprietario.')}</p>}
    </> : <p>{t('Gettoni già registrati: {tokens}. Nessun nuovo costo di Speranza. Confermando registri anche la creazione già avvenuta, senza concedere un secondo utilizzo prima del riposo.', { tokens })}</p>}
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo l’oggetto e la sua consegna al portatore')}</label>
    {problem && <p role="alert">{problem}</p>}
    <div className="row tight">
      <button className="primary" disabled={!confirmed || !bearerId || (mode === 'create' ? !canCreate || !Number.isSafeInteger(hope) || hope < 1 || hope > owner.hope : tokens < 1)} onClick={apply}>{mode === 'create' ? t('Crea e paga') : t('Registra consegna GM')}</button>
      <button onClick={onClose}>{t('Annulla')}</button>
    </div>
  </Modal>
}
