import { useState } from 'react'
import { uid, useStore } from '../../store/useStore.ts'
import { runRitualAction } from '../../store/ritualActions.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { tierOfLevel } from '../../rules/constants.ts'
import { budgetRitual, celebrantProblem, CHANNEL_LIMITS, createRitual, emptyRituals, MAX_CHORUS, RITUAL_AREAS, RITUAL_POWERS, RITUAL_TRADITIONS, ritualDomainLabel, type RitualArea, type RitualDefinition, type RitualRecord } from '../../rules/rituals.ts'
import { Modal } from '../common.tsx'

const narrativeFields = [
  ['intent', 'Intento', 'Deve restare dentro quello del rituale conosciuto.', true],
  ['targets', 'Bersagli', 'Chi o che cosa viene toccato, e come lo si raggiunge.', true],
  ['duration', 'Durata', 'Si stabilisce prima del tiro.', true],
  ['preparations', 'Preparativi, formule e luogo', 'Facoltativo fuori dal conflitto: basta descriverli.', false],
  ['fearComplication', 'Complicazione con Paura (facoltativa)', 'Separata dall’effetto riuscito; vuota la decide il GM.', false],
  ['failureA', 'Catastrofe A', 'Catastrofica ma proporzionata alla Potenza, annunciata prima.', true],
  ['failureB', 'Catastrofe B', 'Con il fallimento con Speranza il giocatore sceglie fra A e B.', true],
] as const

function initialDraft(prior?: RitualRecord): RitualDefinition {
  return {
    knownId: prior?.knownId ?? '', leadId: prior?.leadId ?? '', area: prior?.area ?? 'individual',
    intent: prior?.intent ?? '', targets: prior?.targets ?? '', duration: prior?.duration ?? '', preparations: prior?.preparations ?? '',
    fearComplication: prior?.fearComplication ?? '', failureA: prior?.failureA ?? '', failureB: prior?.failureB ?? '',
    inConflict: prior?.inConflict ?? false, threat: prior?.threat ?? '', preparationDC: prior?.preparationDC ?? 13,
    confirmed: false, ...(prior ? { retryOf: prior.id, newApproach: '' } : {}),
  }
}

export function RitualEditor({ onClose, retryOf }: { onClose: () => void; retryOf?: string }) {
  const campaign = useStore((s) => s.campaign)
  const allPcs = useStore((s) => s.pcs)
  const state = campaign.domainRituals ?? emptyRituals()
  const prior = retryOf ? state.rites.find((rite) => rite.id === retryOf) : undefined
  const [draft, setDraft] = useState<RitualDefinition>(() => initialDraft(prior))
  const [problem, setProblem] = useState('')
  const pcs = pcsInPlay(allPcs, campaign)
  const celebrable = (pcId: string) => { const pc = pcs.find((p) => p.id === pcId); return pc ? state.known.filter((k) => k.pcId === pc.id && !celebrantProblem(pc, k)) : [] }
  const eligible = pcs.filter((pc) => !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax && celebrable(pc.id).length > 0)
  const lead = eligible.find((pc) => pc.id === draft.leadId)
  const options = lead ? celebrable(lead.id) : []
  const known = options.find((k) => k.id === draft.knownId)
  const patch = <K extends keyof RitualDefinition>(key: K, value: RitualDefinition[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const power = known ? RITUAL_POWERS[known.power] : undefined
  const weight = power ? power.weight * RITUAL_AREAS[draft.area].multiplier : 0
  const tier = lead ? tierOfLevel(lead.level) : 1, tierLimit = CHANNEL_LIMITS[tier - 1]
  const solo = lead && known ? budgetRitual(lead, { power: known.power, area: draft.area }, false) : undefined
  return <Modal title={retryOf ? 'Nuovo tentativo del rito' : 'Nuovo rito'} onClose={onClose} wide>
    <form className="stack" onSubmit={(e) => {
      e.preventDefault()
      if (retryOf && !prior) return setProblem('Il rito fallito di partenza non è più disponibile.')
      const issue = runRitualAction((s) => {
        const result = createRitual(s.campaign.domainRituals ?? emptyRituals(), pcsInPlay(s.pcs, s.campaign), draft, uid('ritual'), Date.now())
        const name = s.campaign.domainRituals?.known.find((k) => k.id === draft.knownId)?.name ?? 'Rito'
        return { ...result, note: result.state ? `${name}: rito dichiarato, ${draft.inConflict ? 'iniziano i preparativi' : 'pronto per l’azione di attivazione'}. Nessuno Stress ancora pagato.` : undefined }
      })
      if (issue) setProblem(issue)
      else onClose()
    }}>
      <p className="muted">Il rito realizza l’intento del rituale conosciuto; area, bersagli e dettagli si scelgono adesso. Le capacità ufficiali specifiche hanno la precedenza.</p>
      {retryOf && <div className="callout"><b>Ripartire da {prior?.name ?? 'un rito fallito'}</b><p>Dopo un fallimento non si ripete lo stesso rito identico: serve un cambiamento concreto nella finzione.</p><label className="field">Che cosa è cambiato (bersaglio, preparazione, catalizzatore, luogo, alleati, minaccia)?<textarea rows={3} required value={draft.newApproach ?? ''} onChange={(e) => patch('newApproach', e.target.value)} /></label></div>}
      <div className="grid cols-2">
        <label className="field"><span>Celebrante</span><select value={draft.leadId} required onChange={(e) => setDraft((current) => ({ ...current, leadId: e.target.value, knownId: '' }))}><option value="">Scegli un celebrante…</option>{eligible.map((pc) => <option key={pc.id} value={pc.id}>{pc.name} · livello {pc.level}</option>)}</select></label>
        <label className="field"><span>Rituale conosciuto</span><select value={draft.knownId} required disabled={!lead} onChange={(e) => {
          const next = options.find((k) => k.id === e.target.value)
          setDraft((current) => ({ ...current, knownId: e.target.value, intent: current.intent || next?.intent || '' }))
        }}><option value="">Scegli un rituale…</option>{options.map((k) => <option key={k.id} value={k.id}>{k.name} · {ritualDomainLabel(k.domain)} · {RITUAL_POWERS[k.power].name}</option>)}</select></label>
        <label className="field"><span>Area</span><select value={draft.area} onChange={(e) => patch('area', e.target.value as RitualArea)}>{(Object.keys(RITUAL_AREAS) as RitualArea[]).map((key) => <option key={key} value={key}>{RITUAL_AREAS[key].name} · ×{RITUAL_AREAS[key].multiplier}</option>)}</select></label>
      </div>
      {eligible.length === 0 && <p role="status" className="callout">Manca un celebrante disponibile nel gruppo dell’avventura con un rituale dei propri Domini.</p>}
      {known && power && <div className="callout stack tight">
        <b>Peso {weight} · Difficoltà {power.difficulty} · {Math.max(1, Math.ceil(weight / 4))} Stress</b>
        <small>{RITUAL_TRADITIONS[known.domain].name}: {RITUAL_TRADITIONS[known.domain].scope}. Confine: {RITUAL_TRADITIONS[known.domain].boundary}.</small>
        <small>Limite di {lead!.name}: {tierLimit} (Rango {tier}); ogni co-celebrante con il Dominio aggiunge 1, fino a +{MAX_CHORUS}. Un catalizzatore porta il Peso a {Math.ceil(weight / 2)}.</small>
        {solo?.problem && <small>Da solo e senza catalizzatore il rito non può cominciare: {weight > tierLimit + MAX_CHORUS && Math.ceil(weight / 2) > tierLimit + MAX_CHORUS ? 'neanche con Coro e catalizzatore, serve un Ancoraggio.' : 'servono co-celebranti o un catalizzatore.'}</small>}
        {known.catalyst && <small>Catalizzatore noto: {known.catalyst}.</small>}
      </div>}
      <div className="grid cols-2">{narrativeFields.map(([key, label, placeholder, required]) => <label className="field" key={key}>{label}<textarea rows={3} value={draft[key]} placeholder={placeholder} onChange={(e) => patch(key, e.target.value)} required={required} /></label>)}</div>
      <fieldset className="stack"><legend>Scena e preparazione</legend>
        <label><input type="checkbox" checked={draft.inConflict} onChange={(e) => setDraft((current) => ({ ...current, inConflict: e.target.checked, threat: e.target.checked ? current.threat : '' }))} />Il rito si prepara durante un conflitto</label>
        {draft.inConflict ? <><p>Conto di progresso da {power?.steps ?? '4/6/6/8'}: ogni partecipante propone un’azione sensata e diversa. A preparazione finita serve una nuova azione del celebrante per il Tiro Rituale.</p><label className="field">Difficoltà di riferimento dei preparativi<input type="number" min={1} step={1} required value={draft.preparationDC} onChange={(e) => patch('preparationDC', Number(e.target.value))} /></label><label className="field">Minaccia concreta (facoltativa)<textarea rows={2} value={draft.threat} onChange={(e) => patch('threat', e.target.value)} placeholder="Che cosa accade quando il Conto di conseguenze arriva a 0?" /><small>Solo una minaccia viva o un limite di tempo apre anche il Conto di conseguenze, della stessa misura.</small></label></> : <p>Fuori dal conflitto si descrivono i preparativi, si paga lo Stress e si fa un solo Tiro Rituale.</p>}
      </fieldset>
      <label className="callout"><input type="checkbox" checked={draft.confirmed} required onChange={(e) => patch('confirmed', e.target.checked)} />Confermo con il gruppo che l’intento resta in quello del rituale conosciuto e che il rito non infligge danni diretti, non applica né toglie condizioni, non cambia PF, Stress, Speranza, Paura o Armatura, non riproduce carte o privilegi, non crea equipaggiamento o creature e non vincola la volontà di nessuno. Le catastrofi sono annunciate prima del pagamento.</label>
      {problem && <p role="alert" className="callout fear">{problem}</p>}
      <div className="row"><button type="submit" className="primary" disabled={!lead || !known}>Conferma il rito</button><button type="button" className="ghost" onClick={onClose}>Annulla</button></div>
    </form>
  </Modal>
}
