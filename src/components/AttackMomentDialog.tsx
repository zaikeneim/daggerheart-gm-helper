import { useState } from 'react'
import type { Combat, PC } from '../types.ts'
import { parseDice } from '../rules/dice.ts'
import { activeFireAuraSources, availableAttackMoments, type AttackMomentContext, type AttackMomentKind, type AttackMomentRequest } from '../rules/attackMoments.ts'
import { Modal } from './common.tsx'
import { hopeFearStage, isMartialArtist } from '../rules/hopeFear.ts'
import { usePcsInPlay } from './usePcsInPlay.ts'
import { availableAssassinPoisons, twinFangsAvailable } from '../rules/assassinPoisons.ts'
import { hfPoolValue } from '../rules/hopeFearPools.ts'
import { TRAITS } from '../rules/constants.ts'
import { pcStats } from '../rules/equipment.ts'
import type { TraitKey } from '../types.ts'

export function AttackMomentDialog({ pc, combat, context, onUse, onClose, allowed }: { pc: PC; combat: Combat | null; context: AttackMomentContext; onUse: (request: AttackMomentRequest) => string | null; onClose: () => void; /** Solo queste capacità, es. il contributo di un attaccante cooperativo */ allowed?: readonly AttackMomentKind[] }) {
  const party = usePcsInPlay(), fireSources = activeFireAuraSources(party)
  const choices = availableAttackMoments(pc, context, party).filter((c) => !allowed || allowed.includes(c.id))
  const [kind, setKind] = useState(choices[0]?.id ?? 'volatile')
  const [primaryId, setPrimaryId] = useState(context.targetId ?? '')
  const [indices, setIndices] = useState<number[]>([]), [values, setValues] = useState('')
  const [targets, setTargets] = useState<string[]>([]), [resistances, setResistances] = useState<Record<string, 'none' | 'resistant' | 'immune'>>({})
  const [confirmed, setConfirmed] = useState(false), [hit, setHit] = useState(false), [melee, setMelee] = useState(false), [dealtHp, setDealtHp] = useState(false)
  const [difficulty, setDifficulty] = useState<number | ''>(''), [problem, setProblem] = useState('')
  const [comboFocus, setComboFocus] = useState(false)
  const [trait, setTrait] = useState<TraitKey | ''>(''), [damageType, setDamageType] = useState<'phy' | 'mag'>(context.damageType === 'mag' ? 'phy' : 'mag'), [grapple, setGrapple] = useState<'restrained' | 'thrown'>('restrained'), [heal, setHeal] = useState<'hp' | 'stress'>('hp')
  const [firstHitConfirmed, setFirstHitConfirmed] = useState(false)
  const [severeConfirmed, setSevereConfirmed] = useState(false)
  const [overwhelm, setOverwhelm] = useState<'stress' | 'push'>('stress'), [pushConfirmed, setPushConfirmed] = useState(false)
  const [poisonId, setPoisonId] = useState(''), [secondPoison, setSecondPoison] = useState(''), [poisonable, setPoisonable] = useState(false)
  const poisons = availableAssassinPoisons(pc), twin = twinFangsAvailable(pc, combat?.adversaries.find((a) => a.id === primaryId))
  const [fireAuraOwners, setFireAuraOwners] = useState<string[]>(() => fireSources.some((p) => p.id === pc.id) ? [pc.id] : [])
  const choice = choices.find((c) => c.id === kind)
  const sides = parseDice(context.damage.expr)?.dice.flatMap((d) => Array.from({ length: Math.min(200, Math.abs(d.count)) }, () => d.count > 0 ? d.sides : -d.sides)) ?? []
  return <Modal title="Capacità sul danno già tirato" onClose={onClose} wide>
    <p className="muted">Modifica i dadi prima di applicare il danno agli avversari. Le conseguenze aggiuntive non riapplicano il danno al bersaglio originario e non producono un nuovo tiro azione.</p>
    <p>Danno attuale: <b>{context.damage.total}</b> · dadi [{context.damage.rolls.join(', ')}] · massimo critico {context.damage.bonusFromCrit} · modificatori {context.damage.modifier}</p>
    <label className="field"><span>Capacità da risolvere</span><select aria-label="Capacità da risolvere" value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setIndices([]); setValues(''); setTargets([]); setComboFocus(false); setConfirmed(false); setPushConfirmed(false); setSevereConfirmed(false); setProblem('') }}>{choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    {choice ? <div className="stack">
      <p className="callout">{choice.hint}</p>
      <small>Costo del personaggio: {choice.costs.hope ?? 0} Speranza · {choice.costs.stress ?? 0} Stress. Nessuna spesa se la risoluzione non è valida.</small>
      {kind === 'assassin-first-strike' && <label><input type="checkbox" checked={firstHitConfirmed} onChange={(e) => setFirstHitConfirmed(e.target.checked)} />Confermo il primo colpo riuscito della scena, inclusi i tiri fuori dall’app</label>}
      {(kind === 'assassin-death-strike' || kind === 'stance-crushing' || kind === 'beast-crushing' || kind === 'weapon-deadly') && <label><input type="checkbox" checked={severeConfirmed} onChange={(e) => setSevereConfirmed(e.target.checked)} />Confermo danno almeno Grave inflitto al bersaglio, dopo resistenze ed effetti</label>}
      {kind === 'juggernaut-overwhelm' && <div className="stack tight">
        <label>Conseguenza di Sopraffare<select aria-label="Conseguenza di Sopraffare" value={overwhelm} onChange={(e) => { setOverwhelm(e.target.value as 'stress' | 'push'); setPushConfirmed(false); setConfirmed(false); setProblem('') }}><option value="stress">Forza 1 Stress</option><option value="push">Scaraventa a distanza Ravvicinata</option></select></label>
        {overwhelm === 'push' && <><small>{combat?.stage ? 'Aggiorna solo la distanza Juggernaut–bersaglio e il loro ingaggio. Non sposta automaticamente gli altri partecipanti e non cambia il volo.' : 'Teatro chiuso: la spinta sarà annotata e risolta al tavolo, senza aprire o creare zone.'}</small><label><input type="checkbox" checked={pushConfirmed} onChange={(e) => setPushConfirmed(e.target.checked)} />Confermo destinazione Ravvicinata dal Juggernaut e spinta consentita dal GM</label></>}
      </div>}
      {kind === 'assassin-poison' && <div className="stack">
        <p>Tossine disponibili: {hfPoolValue(pc, 'toxins')} · costo selezionato: {poisonId ? 1 + Number(twin && !!secondPoison) : 0}.</p>
        <label>Primo veleno<select aria-label="Primo veleno" value={poisonId} onChange={(e) => { setPoisonId(e.target.value); setSecondPoison(''); setValues('') }}><option value="">Scegli…</option>{poisons.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
        {twin && <label>Secondo veleno · Zanne Gemelle<select aria-label="Secondo veleno · Zanne Gemelle" value={secondPoison} onChange={(e) => { setSecondPoison(e.target.value); setValues('') }}><option value="">Non usare</option>{poisons.filter((p) => p.id !== poisonId).map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label>}
        {poisons.filter((p) => p.id === poisonId || (twin && p.id === secondPoison)).map((p) => <small key={p.id}><b>{p.name}:</b> {p.hint}</small>)}
        {[poisonId, twin ? secondPoison : ''].includes('leech') && <label>D6 di Erba al tavolo · vuoto per l’app<input aria-label="D6 di Erba al tavolo" value={values} onChange={(e) => setValues(e.target.value)} inputMode="numeric" /></label>}
        <label><input type="checkbox" checked={poisonable} onChange={(e) => setPoisonable(e.target.checked)} />Confermo che il bersaglio possa subire i veleni selezionati</label>
      </div>}
      {kind === 'stance-favored' && <label className="field">Tratto della Posa Favorita<select aria-label="Tratto della Posa Favorita" value={trait} onChange={(e) => setTrait(e.target.value as TraitKey | '')}><option value="">Scegli…</option>{TRAITS.map((t) => <option key={t.key} value={t.key}>{t.name} {pcStats(pc).traits[t.key] >= 0 ? '+' : ''}{pcStats(pc).traits[t.key]}</option>)}</select></label>}
      {(kind === 'stance-otherworldly' || kind === 'weapon-otherworldly') && <label className="field">Tipo di danno della Posa Ultraterrena<select aria-label="Tipo di danno della Posa Ultraterrena" value={damageType} onChange={(e) => setDamageType(e.target.value as 'phy' | 'mag')}><option value="phy">Fisico</option><option value="mag">Magico</option></select></label>}
      {kind === 'stance-grappling' && <label className="field">Effetto della Posa Uncinante<select aria-label="Effetto della Posa Uncinante" value={grapple} onChange={(e) => setGrapple(e.target.value as 'restrained' | 'thrown')}><option value="restrained">Immobilizza temporaneamente</option><option value="thrown">Getta fino a Ravvicinata</option></select></label>}
      {(kind === 'stance-grappling' || kind === 'stance-quick') && <label><input type="checkbox" checked={comboFocus} onChange={(e) => setComboFocus(e.target.checked)} />Paga 1 Focus invece di 1 Stress</label>}
      {(kind === 'volatile' || kind === 'primal-double' || kind === 'warlock-terrifying' || kind === 'stance-exacting') && <fieldset><legend>Dadi da modificare · valori originali, non il massimo del critico</legend>{context.damage.rolls.map((n, i) => <label className="row" key={i}><input type={kind === 'primal-double' ? 'radio' : 'checkbox'} name="moment-die" disabled={sides[i] <= 0} checked={indices.includes(i)} onChange={(e) => setIndices(kind === 'primal-double' ? [i] : e.target.checked ? [...indices, i] : indices.filter((v) => v !== i))} />Dado {i + 1}: {n} (d{Math.abs(sides[i])})</label>)}</fieldset>}
      {kind === 'weapon-lifesteal' && <label className="field">Con il 6 del Risucchio Vitale<select aria-label="Effetto del Risucchio Vitale" value={heal} onChange={(e) => setHeal(e.target.value as 'hp' | 'stress')}><option value="hp">Cura 1 PF</option><option value="stress">Libera 1 Stress</option></select></label>}
      {(kind === 'volatile' || kind === 'warlock-terrifying' || kind === 'weapon-brutal' || kind === 'weapon-invigorating' || kind === 'weapon-lifesteal' || choice.die) && <label className="field">Nuovi valori al tavolo · vuoto per tirare nell’app<input value={values} onChange={(e) => setValues(e.target.value)} placeholder="6 3" /></label>}
      {kind === 'stance-invigorating' && <label className="field">D4 Rinvigorente al tavolo · vuoto per l’app<input aria-label="D4 Rinvigorente al tavolo" value={values} onChange={(e) => setValues(e.target.value)} inputMode="numeric" placeholder="1–4" /></label>}
      {kind === 'brawler-combo' && <>
        <label className="field">Catena Combo al tavolo · vuoto per tirare nell’app<input aria-label="Catena Combo al tavolo" value={values} onChange={(e) => setValues(e.target.value)} placeholder="2 4 4 1" /></label>
        {isMartialArtist(pc) && hopeFearStage(pc, 'brawler') === 'mastery' && <label><input type="checkbox" checked={comboFocus} onChange={(e) => setComboFocus(e.target.checked)} />Seguire la Corrente: paga 1 Focus invece di 1 Stress</label>}
      </>}
      {choice.target && <label className="field"><span>Bersaglio originario dell’attacco</span><select aria-label="Bersaglio originario dell’attacco" value={primaryId} disabled={!!context.targetId} onChange={(e) => { setPrimaryId(e.target.value); setTargets([]); setPushConfirmed(false); setSevereConfirmed(false) }}><option value="">Scegli…</option>{combat?.adversaries.map((a) => <option value={a.id} key={a.id}>{a.label}{a.defeated ? ' · già sconfitto' : ''}</option>)}</select></label>}
      {!!choice.extraTargets && <fieldset className="stack tight"><legend>Altri avversari entro la portata confermata · massimo {choice.extraTargets === 100 ? 'tutti quelli pertinenti' : choice.extraTargets}</legend>{combat?.adversaries.filter((a) => !a.defeated && a.id !== primaryId).map((a) => <div className="row" key={a.id}><label><input type="checkbox" checked={targets.includes(a.id)} onChange={(e) => setTargets(e.target.checked ? [...targets, a.id] : targets.filter((id) => id !== a.id))} />{a.label}</label>{targets.includes(a.id) && kind !== 'water-pulse' && <label>Resistenza di {a.label}<select value={resistances[a.id] ?? 'none'} onChange={(e) => setResistances({ ...resistances, [a.id]: e.target.value as 'none' | 'resistant' | 'immune' })}><option value="none">Nessuna</option><option value="resistant">Resistente</option><option value="immune">Immune</option></select></label>}</div>)}</fieldset>}
      {kind === 'water-pulse' && <label><input type="checkbox" checked={melee} onChange={(e) => setMelee(e.target.checked)} />Il danno effettivo ha colpito un avversario in Mischia; gli altri selezionati sono Prossimi al Druido</label>}
      {kind === 'fire-aura' && <fieldset className="stack tight"><legend>Fonti dell’Aura di Fuoco · portata confermata per ciascuna</legend>{fireSources.map((source) => <label key={source.id}><input type="checkbox" checked={fireAuraOwners.includes(source.id)} onChange={(e) => { setFireAuraOwners(e.target.checked ? [...fireAuraOwners, source.id] : fireAuraOwners.filter((id) => id !== source.id)); setProblem('') }} />Aura di Fuoco di {source.name} · bersaglio Ravvicinato</label>)}{!!fireAuraOwners.length && <button type="button" className="small ghost" onClick={() => { setFireAuraOwners([]); setProblem('') }}>Azzera selezione delle aure</button>}<label><input type="checkbox" checked={dealtHp} onChange={(e) => { setDealtHp(e.target.checked); setProblem('') }} />Il bersaglio Ravvicinato ha appena segnato almeno un PF</label></fieldset>}
      {kind === 'infused-reaction' && <label className="field">Difficoltà base della reazione all’incantesimo<input type="number" min={1} max={100} value={difficulty} onChange={(e) => setDifficulty(e.target.value ? Number(e.target.value) : '')} /></label>}
      {context.roll.success === undefined && !context.roll.crit && <label><input type="checkbox" checked={hit} onChange={(e) => setHit(e.target.checked)} />Confermo che l’attacco senza Difficoltà è riuscito</label>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />Confermo momento, portate e conseguenze non ancora applicate</label>
      {problem && <p role="alert">{problem}</p>}
      <button className="primary" disabled={!confirmed} onClick={() => {
        const physical = values.trim() ? values.trim().split(/[\s,;]+/).map(Number) : undefined
        const error = onUse({ kind, confirmed, hitConfirmed: hit, primaryId, indices, values: kind === 'brawler-combo' ? undefined : physical, comboRolls: kind === 'brawler-combo' ? physical : undefined, comboFocus: (kind === 'brawler-combo' || kind === 'stance-grappling' || kind === 'stance-quick') && comboFocus, trait: kind === 'stance-favored' && trait ? trait : undefined, damageType: kind === 'stance-otherworldly' || kind === 'weapon-otherworldly' ? damageType : undefined, heal: kind === 'weapon-lifesteal' ? heal : undefined, grapple: kind === 'stance-grappling' ? grapple : undefined, targets, resistances, melee, dealtHp, fireAuraOwners: kind === 'fire-aura' ? fireAuraOwners : undefined, poisonIds: kind === 'assassin-poison' ? [poisonId, ...(twin && secondPoison ? [secondPoison] : [])] : undefined, poisonable, reactionDifficulty: difficulty === '' ? undefined : difficulty, overwhelm: kind === 'juggernaut-overwhelm' ? overwhelm : undefined, pushConfirmed: kind === 'juggernaut-overwhelm' && pushConfirmed, firstHitConfirmed: kind === 'assassin-first-strike' && firstHitConfirmed, severeConfirmed: (kind === 'assassin-death-strike' || kind === 'stance-crushing' || kind === 'beast-crushing' || kind === 'weapon-deadly') && severeConfirmed })
        if (error) setProblem(error); else onClose()
      }}>Conferma capacità e costo</button>
    </div> : <p>Nessuna capacità disponibile dopo le conseguenze già risolte.</p>}
  </Modal>
}
