import { useState } from 'react'
import { resolvePoolMove, type PoolMove } from '../rules/adversaryPools.ts'
import { uid, useStore } from '../store/useStore.ts'
import { confirmDialog, notify } from './ui/dialogStore.ts'
import { t } from '../i18n/i18n.ts'

/** Non usa i gettoni personali dei nemici e non proietta dati sul secondo schermo. */
export function AdversaryPoolsPanel() {
  const combat = useStore((s) => s.combat)
  const [name, setName] = useState(''), [members, setMembers] = useState<string[]>([])
  if (!combat) return null
  function act(move: PoolMove) {
    const s = useStore.getState()
    if (!s.combat) return false
    const result = resolvePoolMove(s.combat, move)
    if (!result.combat) { notify(result.problem!, { kind: 'warning' }); return false }
    useStore.setState({ combat: result.combat })
    s.addLog('combat', result.note!)
    return true
  }
  return <details className="panel"><summary>{t('Accumuli condivisi · {n}', { n: combat.pools?.length ?? 0 })}</summary><div className="stack">
    <p className="muted">{t('Risorse comuni degli avversari, vuote all’inizio e alla fine della scena. Assegna i partecipanti; per pagare gettoni insieme a Paura e Stress usa la caratteristica del nemico. I segnalini personali restano separati.')}</p>
    {combat.pools?.map((p) => <section className="panel stack tight" key={p.id} aria-label={t('Accumulo {name}', { name: p.name })}>
      <div className="row between"><h3>{p.name}: {t('{value} gettoni', { value: p.value })}</h3><div className="row tight"><button className="small" aria-label={t('Togli un gettone da {name}', { name: p.name })} disabled={p.value < 1} onClick={() => act({ kind: 'adjust', id: p.id, delta: -1 })}>−</button><button className="small" aria-label={t('Aggiungi un gettone a {name}', { name: p.name })} onClick={() => act({ kind: 'adjust', id: p.id, delta: 1 })}>+</button><button className="small ghost" onClick={async () => { if (await confirmDialog({ title: t('Rimuovere {name}?', { name: p.name }), message: t('Verranno rimossi accumulo e gettoni condivisi, non gli avversari.') })) act({ kind: 'remove', id: p.id, confirmed: true }) }}>{t('Rimuovi')}</button></div></div>
      <fieldset className="row"><legend>{t('Avversari che condividono {name}', { name: p.name })}</legend>{combat.adversaries.map((a) => <label key={a.id}><input type="checkbox" checked={p.memberIds.includes(a.id)} onChange={(e) => act({ kind: 'members', id: p.id, memberIds: e.target.checked ? [...p.memberIds, a.id] : p.memberIds.filter((id) => id !== a.id) })} />{a.label}</label>)}</fieldset>
    </section>)}
    <details><summary>{t('Nuovo accumulo')}</summary><div className="stack tight"><label className="field">{t('Nome univoco dell’accumulo')}<input aria-label={t('Nome del nuovo accumulo')} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></label><fieldset className="row"><legend>{t('Partecipanti al nuovo accumulo')}</legend>{combat.adversaries.map((a) => <label key={a.id}><input type="checkbox" checked={members.includes(a.id)} onChange={(e) => setMembers(e.target.checked ? [...members, a.id] : members.filter((id) => id !== a.id))} />{a.label}</label>)}</fieldset><button className="small" disabled={!name.trim() || !members.length} onClick={() => { if (act({ kind: 'create', id: uid('pool'), name, memberIds: members })) { setName(''); setMembers([]) } }}>{t('Crea accumulo vuoto')}</button></div></details>
    <small className="muted">{t('Solo GM. I pulsanti +/− registrano guadagni o correzioni confermati al tavolo, non eseguono il testo delle caratteristiche.')}</small>
  </div></details>
}
