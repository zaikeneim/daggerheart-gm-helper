import { useState } from 'react'
import { useStore, uid } from '../../store/useStore.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { spellcastChoices } from '../../rules/classAccess.ts'
import { TRAITS } from '../../rules/constants.ts'
import { dreadDamageContribution, dreadMasteryAvailable } from '../../rules/dreadStates.ts'
import { DREAD_ADVANCED_SPELLS, dreadSpellDamage, payAndRollDreadSpell, resolveDreadJolt, resolveDreadSpell, resolveDreadWallCrossing, endDreadWall, type DreadAdvancedMechanic, type DreadSpellResolution } from '../../rules/dreadSpells.ts'
import type { Resistance } from '../../rules/damage.ts'
import type { TraitKey } from '../../types.ts'
import { Modal } from '../common.tsx'
import { demigodBurdenDue } from '../../rules/transformationRoll.ts'
import { t } from '../../i18n/i18n.ts'

export function DreadAdvancedSpellDialog({ pcId, mechanic, onClose }: { pcId: string; mechanic: DreadAdvancedMechanic; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign), combat = useStore((s) => s.combat)
  const gmFear = useStore((s) => s.fear)
  const pc = pcs.find((entry) => entry.id === pcId), party = pcsInPlay(pcs, campaign)
  const pending = pc?.classState?.dreadSpells?.pending
  const actual = pending?.mechanic ?? mechanic, metadata = DREAD_ADVANCED_SPELLS[actual]
  const [eventId] = useState(() => uid('dread-spell'))
  const [targetIds, setTargetIds] = useState<string[]>([])
  const [trait, setTrait] = useState<TraitKey>(pc?.spellcastTrait || 'knowledge')
  const [modifier, setModifier] = useState(0), [advantage, setAdvantage] = useState(0), [disadvantage, setDisadvantage] = useState(0)
  const [experiences, setExperiences] = useState<number[]>([])
  const [useMasteryBonus, setUseMasteryBonus] = useState(false)
  const [physical, setPhysical] = useState(false), [hope, setHope] = useState<number | ''>(''), [fear, setFear] = useState<number | ''>(''), [d6, setD6] = useState<number | ''>('')
  const [rangeConfirmed, setRangeConfirmed] = useState(false), [confirmed, setConfirmed] = useState(false)
  const [allyId, setAllyId] = useState(''), [allyDamageConfirmed, setAllyDamageConfirmed] = useState(false), [visibleConfirmed, setVisibleConfirmed] = useState(false)
  const [resolutionConfirmed, setResolutionConfirmed] = useState(false), [damageDice, setDamageDice] = useState('')
  const [manualResolution, setManualResolution] = useState(false)
  const [suppressFear, setSuppressFear] = useState(false)
  const [avatarDice, setAvatarDice] = useState('')
  const [settings, setSettings] = useState<DreadSpellResolution['targets']>([])
  const [failurePayment, setFailurePayment] = useState<'hope' | 'stress' | ''>('')
  const [burden, setBurden] = useState<'stress' | 'fear' | ''>('')
  const [spend, setSpend] = useState(1), [applyEffect, setApplyEffect] = useState(true)
  const [splashIds, setSplashIds] = useState<string[]>([]), [splashConfirmed, setSplashConfirmed] = useState(false)
  const [magicalDamage, setMagicalDamage] = useState(false), [teleport, setTeleport] = useState(false)
  const [crossing, setCrossing] = useState(false)
  const [problem, setProblem] = useState(''), [done, setDone] = useState('')
  if (!pc) return <Modal title={t('Incantesimo del Terrore')} onClose={onClose}><p role="alert">{t('Personaggio non disponibile.')}</p></Modal>
  const enemies = combat?.adversaries.filter((enemy) => !enemy.defeated) ?? []
  const multiple = actual === 'dread-dark-fire' || actual === 'dread-hungry-wall'
  const success = pending && (!pending.roll || pending.roll.crit || pending.roll.success)
  const damage = pending && success ? dreadSpellDamage(pc, pending, spend) : null
  const avatarCount = damage && damage.count > 0 ? dreadDamageContribution(pc, null, gmFear).avatarDice : 0
  const targets = (pending?.targetIds ?? []).map((id) => settings.find((entry) => entry.id === id) ?? { id, resistance: 'none' as const })
  const patchTarget = (id: string, patch: Partial<DreadSpellResolution['targets'][number]>) => setSettings((previous) => [...previous.filter((entry) => entry.id !== id), { id, resistance: 'none', ...previous.find((entry) => entry.id === id), ...patch }])
  const toggleTarget = (id: string, checked: boolean) => setTargetIds((current) => checked ? [...current, id] : current.filter((entry) => entry !== id))
  return <Modal title={t('{name} · {name2}', { name: metadata.name, name2: pc.name })} onClose={onClose} wide><div className="stack">
    <p className="muted">{t('Carta in dotazione con automatismo esplicito. I comandi guidati riguardano gli avversari dello scontro; altre creature e i presupposti narrativi si risolvono con il GM.')}</p>
    {actual === 'dread-withering-bolt' && <p>{t('Al prossimo attacco riuscito della creatura colpita, il GM dimezza i danni effettivi e rimuove il segno di Folgore Avvizzente. Il segno persiste fino a quel colpo.')}</p>}
    {!combat && <p role="alert">{t('Apri uno scontro per fissare i bersagli e conservare le ricevute di risoluzione.')}</p>}
    {done ? <div className="callout"><b>{t('Conseguenza registrata')}</b><p>{done}</p><button onClick={onClose}>{t('Torna alla scheda')}</button></div> : <>
      {!pending && <>
        <fieldset className="stack"><legend>{actual === 'dread-hungry-wall' ? t('Creature presenti nel muro alla creazione (facoltative)') : t('Bersaglio dell’incantesimo')}</legend>
          {multiple ? enemies.map((enemy) => <label key={enemy.id}><input type="checkbox" checked={targetIds.includes(enemy.id)} onChange={(e) => toggleTarget(enemy.id, e.target.checked)} />{enemy.label}</label>) : <label className="field"><span>{t('Bersaglio')}</span><select value={targetIds[0] ?? ''} onChange={(e) => setTargetIds(e.target.value ? [e.target.value] : [])}><option value="">{t('Scegli…')}</option>{enemies.map((enemy) => <option key={enemy.id} value={enemy.id}>{enemy.label}</option>)}</select></label>}
          <label><input type="checkbox" checked={rangeConfirmed} onChange={(e) => setRangeConfirmed(e.target.checked)} />{t('Il GM conferma la portata: {range}', { range: metadata.range })}{actual === 'dread-hungry-wall' ? t(', e le creature selezionate si trovano nel muro') : ''}</label>
        </fieldset>
        {actual === 'dread-horrid-retribution' && <fieldset className="stack"><legend>{t('Danno all’alleato e aggressore')}</legend><label className="field"><span>{t('Alleato che ha subito danni')}</span><select value={allyId} onChange={(e) => setAllyId(e.target.value)}><option value="">{t('Scegli…')}</option>{party.filter((entry) => entry.id !== pcId).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label><label><input type="checkbox" checked={allyDamageConfirmed} onChange={(e) => setAllyDamageConfirmed(e.target.checked)} />{t('L’alleato entro Ravvicinata ha appena subito danni dal bersaglio scelto')}</label><label><input type="checkbox" checked={visibleConfirmed} onChange={(e) => setVisibleConfirmed(e.target.checked)} />{t('L’aggressore è visibile')}</label><small>{t('È un Tiro Reazione: nessun premio ordinario di Speranza o Paura. Lo Stress della carta si paga soltanto sul successo.')}</small></fieldset>}
        {actual === 'dread-fear-jolt' ? <section className="stack"><label><input type="checkbox" checked={magicalDamage} onChange={(e) => setMagicalDamage(e.target.checked)} />{t('Ho appena inflitto danni magici al bersaglio selezionato; questo innesco non è già stato risolto')}</label><label><input type="checkbox" checked={teleport} onChange={(e) => setTeleport(e.target.checked)} />{t('Il GM conferma il teletrasporto a distanza di Mischia con il bersaglio')}</label><button className="primary" disabled={!combat || !rangeConfirmed} onClick={() => {
          let note = ''
          const issue = runDomainAction((s) => { const result = resolveDreadJolt(s.pcs, pcsInPlay(s.pcs, s.campaign), s.combat, pcId, targetIds[0] ?? '', eventId, magicalDamage, teleport, undefined, s.campaign); note = result.note ?? ''; return result })
          setProblem(issue ?? ''); if (!issue) setDone(note)
        }}>{t('Paga 1 Stress e risolvi Sobbalzo')}</button></section> : <form className="stack" onSubmit={(e) => {
          e.preventDefault()
          const issue = runDomainAction((s) => payAndRollDreadSpell(s.pcs, pcsInPlay(s.pcs, s.campaign), s.combat, { id: eventId, pcId, mechanic: actual, targetIds, confirmed, rangeConfirmed, visibleConfirmed, allyId, allyDamageConfirmed, trait, modifier, advantage, disadvantage, experiences, useMasteryBonus, table: physical ? { hope: hope || 0, fear: fear || 0, advantageDie: d6 || undefined } : undefined }, undefined, s.campaign, s.fear))
          setProblem(issue ?? '')
        }}>
          {actual === 'dread-dark-fire' ? <p className="callout">{t('Una Speranza per ogni bersaglio scelto, una volta per scena. Ogni avversario effettuerà una Reazione 15. Non si effettua un proprio Tiro Incantesimo.')}</p> : <>
            <div className="fields"><label className="field"><span>{t('Tratto da Incantatore')}</span><select value={trait} onChange={(e) => setTrait(e.target.value as TraitKey)}>{spellcastChoices(pc).map((key) => <option key={key} value={key}>{TRAITS.find((entry) => entry.key === key)?.name}</option>)}</select></label><label className="field">{t('Modificatore aggiuntivo')}<input type="number" min={-100} max={100} value={modifier} onChange={(e) => setModifier(Number(e.target.value))} /></label><label className="field">{t('Vantaggi')}<input type="number" min={0} max={10} value={advantage} onChange={(e) => setAdvantage(Number(e.target.value))} /></label><label className="field">{t('Svantaggi')}<input type="number" min={0} max={10} value={disadvantage} onChange={(e) => setDisadvantage(Number(e.target.value))} /></label></div>
            <small>{t('I vantaggi di classe compatibili sono già inclusi; non contarli fra i vantaggi manuali. Il costo delle Esperienze si paga prima dei dadi.')}</small>
            {pc.experiences.map((entry, index) => <label key={index}><input type="checkbox" checked={experiences.includes(index)} onChange={(e) => setExperiences(e.target.checked ? [...experiences, index] : experiences.filter((value) => value !== index))} />{entry.name} ({entry.bonus >= 0 ? '+' : ''}{t('{bonus}) · 1 Speranza', { bonus: entry.bonus })}</label>)}
            {actual !== 'dread-horrid-retribution' && dreadMasteryAvailable(pc) && <label><input type="checkbox" checked={useMasteryBonus} onChange={(e) => setUseMasteryBonus(e.target.checked)} />{t('Usa Padronanza del Terrore · +{gmFear} al tiro, una volta per riposo', { gmFear })}</label>}
            <label><input type="checkbox" checked={physical} onChange={(e) => setPhysical(e.target.checked)} />{t('Dadi Dualità fisici al tavolo')}</label>
            {physical && <div className="fields"><label className="field">{t('Speranza d12')}<input type="number" min={1} max={12} value={hope} onChange={(e) => setHope(e.target.value ? Number(e.target.value) : '')} required /></label><label className="field">{t('Paura d12')}<input type="number" min={1} max={12} value={fear} onChange={(e) => setFear(e.target.value ? Number(e.target.value) : '')} required /></label><label className="field">{t('d6 vantaggio o svantaggio')}<input type="number" min={1} max={6} value={d6} onChange={(e) => setD6(e.target.value ? Number(e.target.value) : '')} /></label></div>}
          </>}
          {actual === 'dread-dark-fire' && <label className="field"><span>{t('Tratto che determina i d8')}</span><select value={trait} onChange={(e) => setTrait(e.target.value as TraitKey)}>{spellcastChoices(pc).map((key) => <option key={key} value={key}>{TRAITS.find((entry) => entry.key === key)?.name}</option>)}</select></label>}
          {actual === 'dread-summon-horror' && <p className="callout">{t('Una volta per scena: 1 Stress prima del tiro. Il numero di d8 del danno è il valore del Tratto da Incantatore; se il bersaglio segna PF segue la Reazione 12.')}</p>}
          {actual === 'dread-essence-drain' && <p className="callout">{t('Un successo per riposo lungo. La cura seguirà i PF effettivamente segnati dal bersaglio, dopo resistenze e soglie.')}</p>}
          <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} required />{t('Confermo un nuovo tiro e i presupposti specifici della carta')}</label>
          <button className="primary" type="submit" disabled={!combat || !rangeConfirmed || !confirmed}>{t('Paga i costi iniziali e salva il tiro')}</button>
        </form>}
        {actual === 'dread-hungry-wall' && pc.classState?.dreadSpells?.wall && <section className="card stack"><h4>{t('Muro attivo')}</h4><p>{t('Seleziona sopra le creature coinvolte in un nuovo attraversamento. Il muro termina quando subisci un PF oppure quando lanci nuovamente l’incantesimo.')}</p><label><input type="checkbox" checked={crossing} onChange={(e) => setCrossing(e.target.checked)} />{t('Il GM conferma un nuovo ingresso o attraversamento del muro attivo')}</label><button onClick={() => { let note = ''; const issue = runDomainAction((s) => { const result = resolveDreadWallCrossing(s.pcs, s.combat, pcId, targetIds, eventId, crossing); note = result.note ?? ''; return result }); setProblem(issue ?? ''); if (!issue) setDone(note) }}>{t('Risolvi attraversamento · 2 Stress')}</button><button className="ghost" onClick={() => { const issue = runDomainAction((s) => ({ pcs: endDreadWall(s.pcs, pcId), note: t('Muro della Fame terminato dal GM.') })); setProblem(issue ?? ''); if (!issue) setDone(t('Muro terminato.')) }}>{t('Termina questo muro')}</button></section>}
      </>}
      {pending && <section className="stack"><h4>{t('Risultato e costi conservati')}</h4><p className="callout">{pending.roll ? t('{total} · {crit}{crit2} · Speranza {hope}, Paura {fear}', { total: pending.roll.total, crit: pending.roll.crit ? t('Critico') : pending.roll.success ? t('Successo') : t('Fallimento'), crit2: pending.roll.crit ? '' : pending.roll.withHope ? t(' con Speranza') : t(' con Paura'), hope: pending.roll.hope, fear: pending.roll.fear }) : t('Fuoco Oscuro: i bersagli risolvono le proprie Reazioni 15.')}</p><p>{t('Chiudere o ricaricare conserva questo tiro. I premi ordinari verranno assegnati una volta alla conferma finale.')}</p>
        {pending.roll && pc && demigodBurdenDue(pc, pending.roll) && <fieldset><legend>{t('Fardello della Divinità')}</legend><label><input type="radio" name="dread-demigod-burden" checked={burden === 'stress'} onChange={() => setBurden('stress')} />{t('Marca 1 Stress')}</label><label><input type="radio" name="dread-demigod-burden" checked={burden === 'fear'} onChange={() => setBurden('fear')} />{t('Il GM ottiene 1 Paura')}</label></fieldset>}
        {!success && actual === 'dread-withering-bolt' && <fieldset><legend>{t('Costo del fallimento')}</legend><label><input type="radio" name="dread-failure-payment" checked={failurePayment === 'hope'} onChange={() => setFailurePayment('hope')} />{t('Spendi 1 Speranza')}</label><label><input type="radio" name="dread-failure-payment" checked={failurePayment === 'stress'} onChange={() => setFailurePayment('stress')} />{t('Marca 1 Stress')}</label></fieldset>}
        {success && actual === 'dread-damnation' && <label className="field">{t('Stress da marcare per i d20')}<input type="number" min={0} max={100} value={spend} onChange={(e) => setSpend(Number(e.target.value))} /></label>}
        {success && actual === 'dread-hungry-wall' && <label><input type="checkbox" checked={applyEffect} onChange={(e) => setApplyEffect(e.target.checked)} />{t('Spendi 1 Speranza e crea il nuovo muro, sostituendo il precedente')}</label>}
        {damage && damage.count > 0 && <label className="field">{t('Dadi danno fisici (facoltativi)')}<input value={damageDice} onChange={(e) => setDamageDice(e.target.value)} placeholder={t('Inserisci {count} risultati d{sides} separati da spazi', { count: damage.count, sides: damage.sides })} /><small>{t('Danno: {count}', { count: damage.count })}d{damage.sides}{damage.bonus ? t('+{bonus}', { bonus: damage.bonus }) : ''}{damage.crit ? t(', più il massimo dei dadi per il critico') : ''}{t('. Campo vuoto: tira l’app.')}</small></label>}
        {avatarCount > 0 && <label className="field">{t('d6 Avatar del Terrore fisici (facoltativi)')}<input value={avatarDice} onChange={(e) => setAvatarDice(e.target.value)} placeholder={t('{avatarCount} risultati d6, oppure vuoto per l’app', { avatarCount })} /><small>{t('Paura attuale: {gmFear}; il bonus è incluso prima di resistenze e soglie, e nel massimo dei dadi soltanto per un vero attacco critico.', { gmFear })}</small></label>}
        {success && targets.map((target) => <fieldset className="stack tight" key={target.id}><legend>{combat?.adversaries.find((enemy) => enemy.id === target.id)?.label ?? t('Bersaglio originario')}</legend>
          {damage && damage.count > 0 && <label className="field"><span>{t('Resistenza ai danni magici')}</span><select value={target.resistance} onChange={(e) => patchTarget(target.id, { resistance: e.target.value as Resistance })}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label>}
          {(actual === 'dread-dark-fire' || actual === 'dread-summon-horror') && <label className="field"><span>{t('Reazione del bersaglio (')}{actual === 'dread-dark-fire' ? 15 : 12})</span><select disabled={actual === 'dread-summon-horror' && target.resistance === 'immune'} value={target.reactionPassed === undefined ? '' : target.reactionPassed ? 'pass' : 'fail'} onChange={(e) => patchTarget(target.id, { reactionPassed: e.target.value ? e.target.value === 'pass' : undefined })}><option value="">{t('Risolvi al tavolo…')}</option><option value="pass">{t('Superata')}</option><option value="fail">{t('Fallita')}</option></select></label>}
        </fieldset>)}
        {success && actual === 'dread-summon-horror' && <p className="callout">{t('Se il bersaglio segna almeno un PF e fallisce la Reazione 12, segna Stress pari ai PF effettivamente segnati. Un bersaglio immune non richiede la reazione e non segna Stress.')}</p>}
        {success && actual === 'dread-damnation' && <fieldset className="stack"><legend>{t('Eventuale sconfitta del bersaglio')}</legend>{enemies.filter((enemy) => !pending.targetIds.includes(enemy.id)).map((enemy) => <label key={enemy.id}><input type="checkbox" checked={splashIds.includes(enemy.id)} onChange={(e) => setSplashIds(e.target.checked ? [...splashIds, enemy.id] : splashIds.filter((id) => id !== enemy.id))} />{enemy.label}</label>)}<label><input type="checkbox" checked={splashConfirmed} onChange={(e) => setSplashConfirmed(e.target.checked)} />{t('Gli avversari selezionati sono entro Lontana dal bersaglio: segneranno 1 Stress soltanto se questo attacco lo sconfigge')}</label></fieldset>}
        {success && pending.roll && !pending.roll.withHope && !pending.roll.crit && actual !== 'dread-horrid-retribution' && dreadMasteryAvailable(pc) && <label><input type="checkbox" checked={suppressFear} onChange={(e) => setSuppressFear(e.target.checked)} />{t('Padronanza del Terrore: marca 2 Stress per impedire la Paura di questo successo')}</label>}
        <label><input type="checkbox" checked={manualResolution} onChange={(e) => setManualResolution(e.target.checked)} />{t('Risoluzione già gestita al tavolo: costi successivi, danni, conseguenze e premi ordinari sono già stati applicati dal GM')}</label>
        {manualResolution && <p className="callout">{t('Verranno registrati soltanto la chiusura e una nota. Nessun altro pagamento, dado, danno, condizione o premio automatico. Questa conferma permette di chiudere anche una scheda cambiata o uno scontro terminato.')}</p>}
        <label><input type="checkbox" checked={resolutionConfirmed} onChange={(e) => setResolutionConfirmed(e.target.checked)} />{manualResolution ? t('Confermo che il GM ha già risolto ogni conseguenza di questo risultato salvato') : t('Confermo resistenze, reazioni e conseguenze non ancora applicate')}</label>
        <button className="primary" disabled={!resolutionConfirmed} onClick={() => {
          let note = ''
          const issue = runDomainAction((s) => { const result = resolveDreadSpell(s.pcs, pcsInPlay(s.pcs, s.campaign), s.combat, pcId, { confirmed: resolutionConfirmed, manual: manualResolution, suppressFear, ...(burden ? { burden } : {}), failurePayment: failurePayment || undefined, spend, applyEffect, damageDice: damageDice.trim() ? damageDice.trim().split(/[\s,;]+/).map(Number) : undefined, avatarDice: avatarDice.trim() ? avatarDice.trim().split(/[\s,;]+/).map(Number) : undefined, targets, splashIds, splashConfirmed }, undefined, s.campaign, s.fear); note = result.note ?? ''; return result })
          setProblem(issue ?? ''); if (!issue) setDone(note)
        }}>{t('Conferma conseguenze dell’incantesimo')}</button>
        {pending.notes.length > 0 && <details><summary>{t('Costi già pagati')}</summary>{pending.notes.map((note, index) => <p key={index}>{note}</p>)}</details>}
      </section>}
    </>}
    {problem && <p role="alert" className="callout fear">{problem}</p>}
  </div></Modal>
}
