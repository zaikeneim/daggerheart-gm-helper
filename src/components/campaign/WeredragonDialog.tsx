import { useState } from 'react'
import { emptyWeredragon, weredragonProblem, weredragonSceneProblem, type WeredragonRequest } from '../../rules/weredragon.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { applyWeredragon } from '../../store/weredragonActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

type Mode = 'scene' | 'weapons' | 'pay' | 'reward' | 'ally' | 'appearance' | 'finale'
export default function WeredragonDialog({ onClose }: { onClose: () => void }) {
  const campaign = useStore((s) => s.campaign), pcs = useStore((s) => s.pcs), combat = useStore((s) => s.combat)
  const current = campaign.weredragon === undefined ? emptyWeredragon() : campaign.weredragon
  const invalid = weredragonProblem(current), scene = invalid ? null : current.scene, party = pcsInPlay(pcs, campaign)
  const [stamp, setStamp] = useState(rollCommandStamp), [mode, setMode] = useState<Mode>(scene ? 'pay' : 'scene')
  const [bossIds, setBossIds] = useState<string[]>(scene?.bossIds ?? []), [ready, setReady] = useState(scene?.allyReady ?? true)
  const [weapons, setWeapons] = useState(() => !invalid ? current.weapons : [])
  const [pcId, setPcId] = useState(party[0]?.id ?? ''), [cost, setCost] = useState(1), [ally, setAlly] = useState(1), [withinFar, setWithinFar] = useState(false), [purpose, setPurpose] = useState('')
  const [selected, setSelected] = useState<string[]>([]), [table, setTable] = useState<Record<string, string>>({}), [owns, setOwns] = useState(false)
  const [reason, setReason] = useState(''), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const [finalActive, setFinalActive] = useState(true), [finalKeys, setFinalKeys] = useState<string[]>([])
  const execute = () => {
    let request: WeredragonRequest
    if (mode === 'scene') request = { kind: mode, confirmed, id: uid('forlorne-scene'), bossIds, allyReady: ready, reason }
    else if (mode === 'weapons') request = { kind: mode, confirmed, weapons }
    else if (mode === 'pay') request = { kind: mode, confirmed, pcId, cost, ally, withinFar, purpose }
    else if (mode === 'reward') request = { kind: mode, confirmed, pcIds: selected, ownsKeys: owns, table: selected.some((id) => !!table[id]?.trim()) ? selected.map((id) => Number(table[id])) : undefined }
    else if (mode === 'ally') request = { kind: mode, confirmed, ready }
    else if (mode === 'finale') request = { kind: mode, confirmed, active: finalActive, secret: finalKeys.includes('secret'), ally: finalKeys.includes('ally'), defensive: finalKeys.includes('defensive'), offensive: finalKeys.includes('offensive'), reason }
    else request = { kind: mode, confirmed, reason }
    const issue = applyWeredragon(stamp, request)
    if (issue) return setProblem(issue)
    setStamp(rollCommandStamp()); setConfirmed(false); setProblem(''); setReport(t('Conferma applicata una volta. Risorse e stato conservati.')); setReason(''); setPurpose(''); setSelected([]); setTable({}); setOwns(false)
    setReady(useStore.getState().campaign.weredragon?.scene?.allyReady ?? true)
  }
  const sceneIssue = !invalid && scene ? weredragonSceneProblem(current, combat) : null
  return <Modal title={t('Alleato potente e Chiavi della Vittoria')} onClose={onClose} wide><div className="stack">
    <p>{t('Il Regno del Drago Mannaro · riserva condivisa dell’alleato e benefici delle Chiavi. Il GM conferma identità, possesso e portate; i nomi degli oggetti non attivano regole da soli.')}</p>
    {scene && <p><b>{t('Alleato: {allyHope}/3 Speranze ·', { allyHope: scene.allyHope })}{' '}{scene.allyReady ? t('cosciente e vivo') : t('riserva non utilizzabile')}{' '}{t('· apparizione {appearance}', { appearance: scene.appearance })}</b></p>}
    {invalid ? <p role="alert">{invalid}</p> : <>
      <label>{t('Procedura del Regno')}<select aria-label={t('Procedura del Regno')} value={mode} onChange={(e) => { setMode(e.target.value as Mode); setConfirmed(false); setProblem(''); setReport(''); setReason('') }}>
        <option value="scene">{t('Nuova scena con Forlorne')}</option><option value="weapons">{t('Collega le armi Chiave')}</option><option value="pay">{t('Paga un costo con l’alleato')}</option><option value="reward">{t('Premio delle Chiavi difensive')}</option><option value="ally">{t('Disponibilità dell’alleato')}</option><option value="appearance">{t('Nuova apparizione nella stessa scena')}</option>
        <option value="finale">{t('Luogo dello scontro finale')}</option>
      </select></label>
      {mode === 'scene' && <fieldset className="stack"><legend>{t('Nuova scena e prima apparizione')}</legend>
        <p>{t('La riserva parte da 3 soltanto all’inizio di una scena che include Forlorne come avversaria. Questa conferma registra anche la prima apparizione. Chiudere o riaprire il dialogo non ricarica nulla; Fine scena termina la disponibilità.')}</p>
        {combat ? combat.adversaries.filter((a) => !a.defeated).map((a) => <label key={a.id}><input type="checkbox" checked={bossIds.includes(a.id)} onChange={(e) => { setBossIds(e.target.checked ? [...bossIds, a.id] : bossIds.filter((id) => id !== a.id)); setConfirmed(false) }} />{t('Collega Forlorne: {label}', { label: a.label })}</label>) : <small>{t('Fuori dallo scontro strutturato, conferma al tavolo che Forlorne sia presente come avversaria. Il bonus dell’arma richiede un bersaglio collegato nello Scontro.')}</small>}
        <label><input type="checkbox" checked={ready} onChange={(e) => { setReady(e.target.checked); setConfirmed(false) }} />{t('Alleato cosciente e vivo')}</label>
        {scene && <label>{t('Motivazione della nuova scena')}<textarea aria-label={t('Motivazione della nuova scena')} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false) }} /></label>}
      </fieldset>}
      {mode === 'weapons' && <fieldset className="stack"><legend>{t('Armi della quarta rivelazione')}</legend><p>{t('Conferma l’arma ottenuta per ciascun PG. Il pannello dadi applica +1 Competenza soltanto contro la Forlorne collegata alla scena; anche nei tiri cooperativi dichiarati. Gli altri bersagli mantengono la base ordinaria.')}</p>
        {party.map((pc) => <label key={pc.id}>{t('Arma Chiave di {name}', { name: pc.name })}<select aria-label={t('Arma Chiave di {name}', { name: pc.name })} value={weapons.find((w) => w.pcId === pc.id)?.weaponId ?? ''} onChange={(e) => { setWeapons([...weapons.filter((w) => w.pcId !== pc.id), ...(e.target.value ? [{ pcId: pc.id, weaponId: e.target.value }] : [])]); setConfirmed(false) }}><option value="">{t('Nessuna')}</option>{[pc.primaryWeapon, pc.secondaryWeapon].filter((w) => !!w).map((w) => <option key={w!.id} value={w!.id}>{w!.name}</option>)}</select></label>)}
      </fieldset>}
      {mode === 'pay' && <fieldset className="stack"><legend>{t('Costo concordato, non ancora pagato')}</legend>
        <p>{t('Questo comando paga il costo completo in Speranza usando le due riserve, senza aumentare la Speranza del PG. Risolvi l’effetto al tavolo e registra il tiro ordinario separatamente; non selezionare di nuovo lo stesso costo automatico nell’app. Conferma prima eventuali altre risorse richieste.')}</p>
        <label>{t('PG che paga')}<select aria-label={t('PG che paga')} value={pcId} onChange={(e) => { setPcId(e.target.value); setConfirmed(false) }}>{party.map((p) => <option key={p.id} value={p.id}>{p.name} · {t('{hope} Speranze', { hope: p.hope })}</option>)}</select></label>
        <div className="row"><label>{t('Costo totale in Speranza')}<input type="number" min={1} value={cost} onChange={(e) => { setCost(Number(e.target.value)); setConfirmed(false) }} /></label><label>{t('Speranze dell’alleato da spendere')}<input type="number" min={1} max={3} value={ally} onChange={(e) => { setAlly(Number(e.target.value)); setConfirmed(false) }} /></label><small>{t('Quota del PG: {n}', { n: cost - ally })}.</small></div>
        <label>{t('Causale del costo')}<textarea aria-label={t('Causale del costo')} maxLength={200} value={purpose} onChange={(e) => { setPurpose(e.target.value); setConfirmed(false) }} /></label>
        <label><input type="checkbox" checked={withinFar} onChange={(e) => { setWithinFar(e.target.checked); setConfirmed(false) }} />{t('PG entro Lontana dall’alleato')}</label>
      </fieldset>}
      {mode === 'reward' && <fieldset className="stack"><legend>{t('Un d4 Speranze per portatore, per apparizione')}</legend><p>{t('Ogni PG presente che possiede almeno una Chiave difensiva riceve un d4, anche possedendone più di una. Un premio già registrato non può essere ripetuto nella stessa apparizione, neppure se il massimo di Speranza ha limitato il recupero.')}</p>
        {party.map((pc) => <div className="row" key={pc.id}><label><input type="checkbox" checked={selected.includes(pc.id)} disabled={scene?.rewarded.includes(pc.id)} onChange={(e) => { setSelected(e.target.checked ? [...selected, pc.id] : selected.filter((id) => id !== pc.id)); setConfirmed(false) }} />{t('Portatore: {name}', { name: pc.name })}{scene?.rewarded.includes(pc.id) ? t(' · già premiato') : ''}</label>{selected.includes(pc.id) && <label>{t('D4 al tavolo di {name}', { name: pc.name })}<input type="number" min={1} max={4} value={table[pc.id] ?? ''} onChange={(e) => { setTable({ ...table, [pc.id]: e.target.value }); setConfirmed(false) }} /></label>}</div>)}
        <small>{t('Lascia tutti i d4 vuoti per tirarli nell’app, oppure inseriscili tutti.')}</small>
        <label><input type="checkbox" checked={owns} onChange={(e) => { setOwns(e.target.checked); setConfirmed(false) }} />{t('Confermo presenza dei portatori e possesso delle Chiavi difensive quando Forlorne appare')}</label>
      </fieldset>}
      {mode === 'ally' && <label><input type="checkbox" checked={ready} onChange={(e) => { setReady(e.target.checked); setConfirmed(false) }} />{t('Alleato cosciente e vivo · cambiare questa scelta non ricarica la riserva')}</label>}
      {mode === 'finale' && <fieldset className="stack"><legend>{t('Forlorne nel luogo rivelato')}</legend>
        <p>{t('Collega una sola istanza di Forlorne, senza altri avversari presenti. Le due caratteristiche restano bloccate anche cambiando la scheda della forma. Il GM conferma il luogo e le rivelazioni.')}</p>
        <label><input type="checkbox" checked={finalActive} onChange={(e) => { setFinalActive(e.target.checked); setConfirmed(false) }} />{t('Forlorne si trova nel luogo finale')}</label>
        {finalActive ? [['secret', t('Segreto di Forlorne svelato')], ['ally', t('Alleato potente ottenuto')], ['defensive', t('Chiave difensiva ottenuta')], ['offensive', t('Arma Chiave offensiva ottenuta')]].map(([key, label]) => <label key={key}><input type="checkbox" checked={finalKeys.includes(key)} onChange={(e) => { setFinalKeys(e.target.checked ? [...finalKeys, key] : finalKeys.filter((k) => k !== key)); setConfirmed(false) }} />{label}</label>) : <label>{t('Motivo dell’uscita dal luogo finale')}<textarea aria-label={t('Motivo dell’uscita dal luogo finale')} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false) }} /></label>}
      </fieldset>}
      {mode === 'appearance' && <><p>{t('Conferma una nuova apparizione effettiva nella stessa scena, successiva a quella già registrata. Si riabilita soltanto il premio delle Chiavi; la riserva dell’alleato resta quella corrente.')}</p><label>{t('Motivo della nuova apparizione')}<textarea aria-label={t('Motivo della nuova apparizione')} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false) }} /></label></>}
      {sceneIssue && mode !== 'scene' && mode !== 'weapons' && <p role="alert">{sceneIssue}</p>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo presupposti, momento e risoluzione non ancora applicata')}</label>
      <button className="primary" disabled={!confirmed} onClick={execute}>{t('Conferma procedura del Regno')}</button>
    </>}
    {problem && <p role="alert">{problem}</p>}{report && <p role="status">{report}</p>}
    <button onClick={onClose}>{t('Chiudi · conserva soltanto le conferme applicate')}</button>
  </div></Modal>
}
