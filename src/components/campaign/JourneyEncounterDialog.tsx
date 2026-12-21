import { useState } from 'react'
import type { JourneyEncounterDraft } from '../../rules/journeyEncounters.ts'
import type { JourneyWaterMode } from '../../rules/journeyWater.ts'
import { applyJourneyEncounter, prepareJourneyEncounterCommand } from '../../store/journeyEncounterActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { Modal } from '../common.tsx'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'

export default function JourneyEncounterDialog({ onClose }: { onClose: () => void }) {
  const [stamp] = useState(rollCommandStamp)
  const calendar = useStore((s) => s.campaign.calendar)
  const [recordTime, setRecordTime] = useState(() => !!calendar)
  const [timeDays, setTimeDays] = useState('')
  const [timeEventId] = useState(() => `journey-time:${crypto.randomUUID()}`)
  const [terrain, setTerrain] = useState(1), [sides, setSides] = useState<4 | 6 | 8>(6)
  const [path, setPath] = useState<'land' | JourneyWaterMode>('land')
  const [boat, setBoat] = useState(false), [navigable, setNavigable] = useState(false), [ship, setShip] = useState(false)
  const [physicalWeather, setPhysicalWeather] = useState(false), [weather, setWeather] = useState('')
  const encounterTerrain = terrain - Number(path === 'river-downstream')
  const [physical, setPhysical] = useState(false), [values, setValues] = useState<string[]>([''])
  const [confirmed, setConfirmed] = useState(false), [draft, setDraft] = useState<JourneyEncounterDraft | null>(null)
  const [force, setForce] = useState(false), [forceConfirmed, setForceConfirmed] = useState(false)
  const [problem, setProblem] = useState(''), [report, setReport] = useState('')
  return <Modal title={t('Incontro · nuovo esagono')} onClose={onClose} wide>
    {report ? <div className="stack"><p role="status">{report}</p><p className="muted">{t('Scegli l’incontro dalla preparazione o adattalo al tavolo. Nessuno scontro viene avviato automaticamente.')}</p><button onClick={onClose}>{t('Chiudi')}</button></div> : <div className="stack">
      {!draft ? <>
        <p>{t('Il valore del terreno indica quanti dadi tirare. Almeno un 1 fa scattare un solo incontro. Senza 1 puoi scegliere di spendere 1 Paura dopo il controllo.')}</p>
        <div className="grid cols-2">
          <label className="field">{t('Valore del terreno')}<select value={terrain} onChange={(e) => { const next = Number(e.target.value); setTerrain(next); setValues(Array(next - Number(path === 'river-downstream')).fill('')); setConfirmed(false); setProblem('') }}><option value={1}>{t('1 · Ottimale')}</option><option value={2}>{t('2 · Praticabile')}</option><option value={3}>{t('3 · Accidentato')}</option><option value={4}>{t('4 · Estremo')}</option></select></label>
          <label className="field">{t('Dado incontro')}<select value={sides} onChange={(e) => { setSides(Number(e.target.value) as 4 | 6 | 8); setValues(Array(encounterTerrain).fill('')); setConfirmed(false); setProblem('') }}><option value={6}>{t('d6 · ordinario')}</option><option value={4}>{t('d4 · area più pericolosa')}</option><option value={8}>{t('d8 · area più sicura')}</option></select></label>
        </div>
        <label className="field">{t('Percorso nell’esagono')}<select value={path} onChange={(e) => { const next = e.target.value as typeof path; setPath(next); setValues(Array(terrain - Number(next === 'river-downstream')).fill('')); setBoat(false); setNavigable(false); setShip(false); setConfirmed(false); setProblem('') }}><option value="land">{t('Terraferma')}</option><option value="river-downstream">{t('Fiume · seguendo la corrente')}</option><option value="river-upstream">{t('Fiume · risalendo la corrente')}</option><option value="ocean">{t('Oceano')}</option></select></label>
        <small>{t('Terreno effettivo per gli incontri: {encounterTerrain}. Durata:', { encounterTerrain })}{' '}{path === 'ocean' ? t('1–4 giorni, secondo il d4 meteorologico') : t('{path} giorni', { path: path === 'river-upstream' ? terrain + 1 : encounterTerrain })}{t('. La Resistenza si risolve separatamente, una volta per esagono.')}</small>
        {path.startsWith('river-') && <><label><input type="checkbox" checked={boat} onChange={(e) => { setBoat(e.target.checked); setConfirmed(false) }} />{t('Confermo un passaggio in barca.')}</label><label><input type="checkbox" checked={navigable} onChange={(e) => { setNavigable(e.target.checked); setConfirmed(false) }} />{t('Il GM conferma che questo corso d’acqua sia navigabile.')}</label></>}
        {path === 'ocean' && <><label><input type="checkbox" checked={ship} onChange={(e) => { setShip(e.target.checked); setConfirmed(false) }} />{t('Confermo un passaggio su una nave.')}</label><label><input type="checkbox" checked={physicalWeather} onChange={(e) => { setPhysicalWeather(e.target.checked); setConfirmed(false) }} />{t('Inserisci il d4 meteorologico del tavolo')}</label>{physicalWeather && <label>{t('Dado meteorologico')}<input aria-label={t('Dado meteorologico')} type="number" min={1} max={4} value={weather} onChange={(e) => { setWeather(e.target.value); setConfirmed(false) }} /></label>}</>}
        <label><input type="checkbox" checked={physical} onChange={(e) => { setPhysical(e.target.checked); setConfirmed(false); setProblem('') }} />{t('Usa risultati fisici per il controllo')}</label>
        {physical && <div className="grid cols-2">{values.map((value, i) => <label className="field" key={i}>{t('Risultato incontro {n}', { n: i + 1 })}<input type="number" min={1} max={sides} value={value} onChange={(e) => { setValues(values.map((old, n) => n === i ? e.target.value : old)); setProblem('') }} /></label>)}</div>}
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo l’ingresso in un nuovo esagono, non ancora risolto')}</label>
        <button className="primary" disabled={!confirmed} onClick={() => { const result = prepareJourneyEncounterCommand(stamp, { terrain: encounterTerrain, sides, confirmed, values: physical ? values.map(Number) : undefined, ...(path === 'land' ? {} : { water: { mode: path, terrain, confirmed, boatConfirmed: boat, navigableConfirmed: navigable, shipConfirmed: ship, weatherValue: path === 'ocean' && physicalWeather ? Number(weather) : undefined } }) }); if (result.problem) setProblem(result.problem); else { setDraft(result.draft!); setProblem('') } }}>{t('Tira il controllo incontro')}</button>
      </> : <>
        <p role="status">{draft.terrain}d{draft.sides}: {draft.dice.join(', ')}. {draft.dice.includes(1) ? t('Scatta un incontro.') : t('Nessun 1: nessun incontro dal tiro.')}</p>
        <p>{draft.water?.note ?? t('Durata dell’esagono: {terrain} giorni.', { terrain: draft.terrain })}</p>
        {calendar && <><label><input type="checkbox" checked={recordTime} onChange={(e) => setRecordTime(e.target.checked)} />{t('Aggiorna calendario e attività dei PG')}</label>{recordTime && <label>{t('Giorni confermati dal GM')}<input type="number" min={0} step={1} aria-label={t('Giorni di viaggio')} value={timeDays || (draft.water?.days ?? draft.terrain)} onChange={(e) => setTimeDays(e.target.value)} /></label>}</>}
        {!draft.dice.includes(1) && <>
          <label><input type="checkbox" checked={force} onChange={(e) => { setForce(e.target.checked); setForceConfirmed(false); setProblem('') }} />{t('Avvia comunque un incontro pagando 1 Paura')}</label>
          {force && <label><input type="checkbox" checked={forceConfirmed} onChange={(e) => setForceConfirmed(e.target.checked)} />{t('Confermo la spesa di 1 Paura per questo esagono')}</label>}
        </>}
        <small className="muted">{t('Registrazione e costo vengono applicati insieme. Nessun premio di Dualità o consumo di Resistenza. Annullare non modifica il tavolo.')}</small>
        <button className="primary" disabled={force && !forceConfirmed} onClick={() => { const result = applyJourneyEncounter(stamp, draft, { confirmed: true, force, forceConfirmed, ...(recordTime && calendar ? { calendar: { eventId: timeEventId, days: timeDays === '' ? draft.water?.days ?? draft.terrain : Number(timeDays) } } : {}) }); if (result.problem) setProblem(result.problem); else setReport(result.note!) }}>{t('Registra esito una volta')}</button>
      </>}
      {problem && <p role="alert">{problem}</p>}
      <button onClick={onClose}>{t('Annulla')}</button>
    </div>}
  </Modal>
}
