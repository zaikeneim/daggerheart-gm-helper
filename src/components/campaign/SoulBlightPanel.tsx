import { useState } from 'react'
import { resolveSoulBlight, soulBlightAvailable, soulBlightTemplates, SOUL_BLIGHT_FORMS, type SoulBlightForm } from '../../rules/soulBlight.ts'
import { PERSIST_KEY, useStore } from '../../store/useStore.ts'
import { readPersistedRaw } from '../../store/layeredStorage.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { Modal } from '../common.tsx'
import { notifyUndoable } from '../ui/undoActions.ts'

export function SoulBlightPanel() {
  const campaign = useStore((s) => s.campaign), combat = useStore((s) => s.combat)
  const [open, setOpen] = useState(false), [problem, setProblem] = useState('')
  function begin() {
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return setProblem(changed)
    const s = useStore.getState()
    if (s.combat || !soulBlightAvailable(s.campaign)) return setProblem('Contesto cambiato: verifica il modello e lo scontro attivo.')
    s.startCombat('Piaga dell’Anima', [], null)
    setProblem('')
  }
  if (!soulBlightAvailable(campaign)) return null
  return <section className="panel stack"><h3>Piaga dell’Anima</h3>
    <p>Subito dopo la morte di un PG o di un PNG umanoide, spendi 1 Paura per uno Zombi Traballante oppure 2 per uno Zombi Corpulento.</p>
    {combat ? <><small>Destinazione: {combat.name}. La vittima resta morta; lo zombi è un nuovo avversario.</small><button onClick={() => setOpen(true)}>Risolvi la Piaga dell’Anima…</button></> : <><small>Serve uno scontro per ospitare lo zombi. Puoi avviarne uno vuoto, poi risolvere la Piaga; l’avvio non spende Paura.</small><button onClick={begin}>Avvia uno scontro per la Piaga</button></>}
    {problem && <p role="alert">{problem}</p>}
    <small>Lo zombi cerca di uccidere coloro a cui teneva. Distrutto lo zombi, l’anima si unisce all’Umbra: ricomparse e conseguenze restano narrative.</small>
    {open && <SoulBlightDialog onClose={() => setOpen(false)} />}
  </section>
}

function SoulBlightDialog({ onClose }: { onClose: () => void }) {
  const [initial] = useState(() => useStore.getState()), [stamp] = useState(rollCommandStamp)
  const [kind, setKind] = useState<'pc' | 'npc'>('pc'), [pcId, setPcId] = useState(''), [name, setName] = useState('')
  const [form, setForm] = useState<SoulBlightForm>('shambling'), [templateId, setTemplateId] = useState('')
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const templates = soulBlightTemplates(initial.adversaries, form), template = templates.find((t) => t.id === templateId)
  function apply() {
    const changed = rollCommandProblem(stamp)
    if (changed) return setProblem(changed)
    const s = useStore.getState()
    try {
      const saved = JSON.parse(readPersistedRaw(PERSIST_KEY)).state
      if (JSON.stringify(s.adversaries) !== JSON.stringify(initial.adversaries) || JSON.stringify(saved?.adversaries) !== JSON.stringify(initial.adversaries)) return setProblem('Bestiario modificato: riapri il dialogo prima di spendere Paura.')
    } catch { return setProblem('Bestiario non leggibile: nessuna Paura spesa.') }
    const result = resolveSoulBlight(s, { source: kind === 'pc' ? { kind, id: pcId } : { kind, name }, form, templateId, confirmed })
    if (!result.combat) return setProblem(result.problem ?? 'Piaga non applicabile.')
    useStore.setState({ combat: result.combat, fear: result.fear! })
    s.addLog('combat', result.note!); setReport(result.note!); setProblem('')
    notifyUndoable('Piaga dell’Anima: Paura spesa e zombi aggiunto allo scontro.')
  }
  return <Modal title="Piaga dell’Anima" onClose={onClose}>
    {report ? <><p role="status">{report}</p><button onClick={onClose}>Chiudi</button></> : <div className="stack">
      <label className="field">Vittima<select value={kind} onChange={(e) => { setKind(e.target.value as 'pc' | 'npc'); setConfirmed(false) }}><option value="pc">PG morto</option><option value="npc">PNG umanoide</option></select></label>
      {kind === 'pc' ? <label className="field">PG morto<select value={pcId} onChange={(e) => { setPcId(e.target.value); setConfirmed(false) }}><option value="">Scegli il PG…</option>{initial.pcs.filter((p) => p.dead).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label> : <label className="field">Nome del PNG umanoide<input maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setConfirmed(false) }} /></label>}
      <label className="field">Forma dello zombi<select value={form} onChange={(e) => { setForm(e.target.value as SoulBlightForm); setTemplateId(''); setConfirmed(false) }}>{Object.entries(SOUL_BLIGHT_FORMS).map(([key, value]) => <option key={key} value={key}>{value.name} · {value.cost} Paura</option>)}</select></label>
      <label className="field">Profilo dal bestiario<select value={templateId} onChange={(e) => { setTemplateId(e.target.value); setConfirmed(false) }}><option value="">Scegli il profilo…</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name} · rango {t.tier} · PF {t.hp} · Difficoltà {t.difficulty}</option>)}</select></label>
      {!templates.length && <p role="status">Profilo assente: importa {SOUL_BLIGHT_FORMS[form].name} nel bestiario prima di procedere.</p>}
      {template && <small>{template.type} · Difficoltà {template.difficulty} · PF {template.hp} · Stress {template.stress} · ATT {template.atk} · Danni {template.damage}</small>}
      <small>Paura disponibile: {initial.fear}. Costo: {SOUL_BLIGHT_FORMS[form].cost}. Destinazione: {initial.combat?.name}.</small>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />Confermo la morte appena avvenuta, la vittima idonea e questa Piaga non ancora risolta</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed || !templateId || !(kind === 'pc' ? pcId : name.trim())} onClick={apply}>Spendi Paura e crea lo zombi</button><button onClick={onClose}>Annulla</button></div>
    </div>}
  </Modal>
}
