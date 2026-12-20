import { useState } from 'react'
import { hasBeastFeature, resolveBeastformFeature, type BeastFeature } from '../../rules/beastformFeatures.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

const actions: [BeastFeature, string, string][] = [
  ['move', t('Agilità / Fuga'), t('1 Speranza: movimento fino a Lontana senza tiro.')],
  ['shell', t('Ritrarsi nel Guscio'), t('1 Casella Armatura: riduzione fisica dopo resistenza. Altre azioni richiedono di abbandonare la forma.')],
  ['rampage', t('Furia Belluina · prepara attacco'), t('1 Stress: +1 Competenza al prossimo attacco della forma.')],
  ['bird', t('Vista a Volo d’Uccello'), t('In volo, una volta per riposo: domanda al GM. Il primo tiro pertinente del destinatario riceve vantaggio.')],
  ['hiss', t('Sibilo Minaccioso'), t('1 Stress: bersagli in Mischia arretrano a Prossima; conferma le posizioni con il GM.')],
  ['web', t('Ragnatele'), t('Tiro Astuzia contro un bersaglio Ravvicinato: Trattenuto temporaneo.')],
  ['cannon', t('Palla di Cannone'), t('1 Stress del Druido; l’alleato usa Agilità o Forza e la propria Competenza. 1 Speranza del Druido per il secondo bersaglio Prossimo al primo, metà danno.')],
  ['trample', t('Travolgere'), t('1 Stress: linea fino a Ravvicinata, attacco ai bersagli in Mischia dalla linea; d8+1 e Vulnerabile.')],
  ['venom', t('Colpo Velenoso'), t('Attacco ai bersagli Prossimi: danno della forma e Avvelenato temporaneo.')],
  ['takedown', t('Bloccare la Fuga'), t('1 Stress: movimento in Mischia e attacco; sul successo +2 Competenza e 1 Stress al bersaglio.')],
  ['demolish', t('Demolire'), t('1 Speranza: linea fino a Lontana; d8+10 ai bersagli in Mischia dalla linea e Vulnerabile.')],
]
export function BeastformFeatureDialog({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat)
  const pc = pcs.find((p) => p.id === pcId), available = actions.filter(([key]) => pc && hasBeastFeature(pc, key))
  const [key, setKey] = useState<BeastFeature>(available[0]?.[0] ?? 'move'), [stamp] = useState(rollCommandStamp), [id] = useState(() => uid('beast'))
  const [targets, setTargets] = useState<string[]>([]), [allyId, setAllyId] = useState(pcId), [trait, setTrait] = useState<'agility' | 'strength'>('agility')
  const [table, setTable] = useState(false), [hope, setHope] = useState(''), [fear, setFear] = useState(''), [advantageDie, setAdvantageDie] = useState(''), [dice, setDice] = useState('')
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [done, setDone] = useState(false)
  const attack = ['cannon', 'trample', 'venom', 'takedown', 'demolish', 'web'].includes(key)
  const choice = available.find(([k]) => k === key)
  return <Modal title={t('Privilegi della Forma Bestiale')} onClose={onClose} wide><div className="stack">
    <p>{t('Preda Sfuggente si usa nelle reazioni all’attacco. Colpo Azzoppante, Mazzata Feroce, veleni e gli altri benefici del colpo si scelgono dopo il tiro danni dal pannello dadi.')}</p>
    <fieldset disabled={done} className="stack"><label>{t('Privilegio della forma')}<select aria-label={t('Privilegio della forma')} value={key} onChange={(e) => { setKey(e.target.value as BeastFeature); setConfirmed(false); setTargets([]); setProblem('') }}>{available.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label>
      <p>{choice?.[2] ?? t('Nessun comando per questa forma.')}</p>
      {(key === 'cannon' || key === 'bird') && <label>{key === 'cannon' ? t('Alleato lanciatore') : t('Destinatario dell’informazione')}<select aria-label={t('Alleato del privilegio')} value={allyId} onChange={(e) => setAllyId(e.target.value)}>{pcs.filter((p) => !p.dead && !p.unconscious && (key !== 'cannon' || p.id !== pcId)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {key === 'cannon' && <label>{t('Tratto del lanciatore')}<select value={trait} onChange={(e) => setTrait(e.target.value as typeof trait)}><option value="agility">{t('Agilità')}</option><option value="strength">{t('Forza')}</option></select></label>}
      {(attack || key === 'hiss') && <fieldset><legend>{t('Bersagli entro la portata confermata')}</legend>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <label key={a.id}><input type="checkbox" checked={targets.includes(a.id)} onChange={(e) => setTargets(e.target.checked ? [...targets, a.id] : targets.filter((id) => id !== a.id))} />{a.label}</label>)}{key === 'cannon' && <small>{t('Il primo selezionato è il bersaglio primario; il secondo riceve metà danno.')}</small>}</fieldset>}
      {attack && <><label><input type="checkbox" checked={table} onChange={(e) => setTable(e.target.checked)} />{t('Dualità della forma tirati al tavolo')}</label>{table && <div className="row"><label>{t('Speranza della forma')}<input type="number" min={1} max={12} value={hope} onChange={(e) => setHope(e.target.value)} /></label><label>{t('Paura della forma')}<input type="number" min={1} max={12} value={fear} onChange={(e) => setFear(e.target.value)} /></label><label>{t('D6 svantaggio della forma')}<input type="number" min={1} max={6} value={advantageDie} onChange={(e) => setAdvantageDie(e.target.value)} /></label></div>}<label>{t('Dadi danno della forma al tavolo · vuoto per l’app')}<input value={dice} onChange={(e) => setDice(e.target.value)} placeholder={t('Solo i dadi, senza modificatori o massimo critico')} /></label></>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo momento, portata, volo o traiettoria, consenso e conseguenze non ancora applicate')}</label>
      <button disabled={!confirmed || !choice} onClick={() => {
        const changed = rollCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const error = runDomainAction((s) => resolveBeastformFeature(s.pcs, s.combat, s.fear, { id, pcId, key, confirmed, targetIds: targets, allyId, trait, ...(table ? { table: { hope: Number(hope), fear: Number(fear), advantageDie: advantageDie ? Number(advantageDie) : undefined } } : {}), ...(dice.trim() ? { damageDice: dice.trim().split(/[\s,;]+/).map(Number) } : {}) }))
        setProblem(error ?? t('Privilegio risolto e salvato.')); setDone(!error)
      }}>{t('Paga e risolvi il privilegio della forma')}</button>
    </fieldset>{problem && <p role={done ? 'status' : 'alert'}>{problem}</p>}<button onClick={onClose}>{t('Chiudi')}</button>
  </div></Modal>
}
