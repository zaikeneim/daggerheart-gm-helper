import { lazy, Suspense, useState } from 'react'
import { FRAME_PRESETS, presetFor } from '../../rules/campaign.ts'
import { tierOfLevel } from '../../rules/constants.ts'
import {
  brawlerStrike,
  COMBO_DICE,
  CURSES,
  hexCount,
  hexLimit,
  hfOf,
  hopeFearStage,
  isMartialArtist,
  LUNAR_PHASES,
  lunarPhaseOf,
  markedForDeathBonus,
  markedTarget,
  MARTIAL_STANCES,
  MAX_FEED_TOKENS,
  MAX_FOCUS,
  patronDieSides,
  spellcastTraitOf,
  STANCE_BY_ID,
  TRANSFORMATION_IDS,
  TRANSFORMATIONS,
  usesHopeFear,
} from '../../rules/hopeFear.ts'
import { LYCANTHROPY_START, lycanthropyCountdown, lycanthropyName, lycanthropyOf } from '../../rules/lycanthropy.ts'
import { useStore } from '../../store/useStore.ts'
import type { MartialStanceId, PC, TransformationId } from '../../types.ts'
import { Field, NumberField, Pips } from '../common.tsx'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { hasClass, subclassOf } from '../../rules/classAccess.ts'
import { HF_QUICK_NAMES, hfUses, learnMartialStance, martialStanceLimit, resolveHfQuick, type HfQuickRequest } from '../../rules/hopeFearQuick.ts'
import { hfPoolPatch, hfPools, hfPoolValue } from '../../rules/hopeFearPools.ts'
import { shapeshifterMask } from '../../rules/heritage.ts'
import { configureShapeshifter } from '../../rules/shapeshifter.ts'

import { pcCommandProblem, pcCommandStamp } from '../../store/pcCommandGuard.ts'
import { DEATHLESS_EMBRACE } from '../../rules/patronRecovery.ts'
import { hfUseAvailable } from '../../rules/hopeFearCosts.ts'
import { hfClassCommands } from '../../rules/witchWarlock.ts'
import { ancestryLabel, bilingualName, traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'
const ShapeshifterSetupDialog = lazy(() => import('./ShapeshifterSetupDialog.tsx'))
const TalismanDialog = lazy(() => import('./TalismanDialog.tsx').then((m) => ({ default: m.TalismanDialog })))
const PatronRecoveryDialog = lazy(() => import('./PatronRecoveryDialog.tsx'))
const HfSubclassDialog = lazy(() => import('./HfSubclassDialog.tsx').then((m) => ({ default: m.HfSubclassDialog })))
const EntryExitDialog = lazy(() => import('./EntryExitDialog.tsx'))
const WeredragonCurseDialog = lazy(() => import('../campaign/WeredragonCurseDialog.tsx'))

function Counter({ label, value, min = 0, max, onChange, title }: { label: string; value: number; min?: number; max?: number; onChange: (n: number) => void; title?: string }) {
  const set = (n: number) => onChange(Math.max(min, max === undefined ? n : Math.min(max, n)))
  return (
    <span className="tag hope" title={title}>
      {label}
      <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => set(value - 1)} disabled={value <= min} aria-label={t('{label} meno', { label })}>
        −
      </button>
      <b>{value}</b>
      {max !== undefined && t('/{max}', { max })}
      <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => set(value + 1)} disabled={max !== undefined && value >= max} aria-label={t('{label} più', { label })}>
        +
      </button>
    </span>
  )
}

const SPHERE_EXAMPLES = [t('Natura'), t('Caos'), t('Saggezza'), t('Inganno'), t('Amore'), t('Guerra'), t('Giustizia'), t('Morte'), t('Segreti'), t('Vendetta'), t('Viaggiatori'), t('Onore')]

/** Strumenti al tavolo per le meccaniche di Hope & Fear (trasformazione e risorse di classe) */
export function ExpansionQuick({ pc }: { pc: PC }) {
  const combat = useStore((s) => s.combat)
  const { updatePcHf, markPc, changeFear, addLog } = useStore.getState()
  const [last, setLast] = useState('')
  const [physical, setPhysical] = useState(''), [stancePayment, setStancePayment] = useState<'focus' | 'stress'>('focus')
  const [talismanOpen, setTalismanOpen] = useState(false)
  const [subclassOpen, setSubclassOpen] = useState(false)
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [entryExitOpen, setEntryExitOpen] = useState(false)
  const [curseOpen, setCurseOpen] = useState(false)
  if (!usesHopeFear(pc)) return null
  const hf = hfOf(pc)
  const tier = tierOfLevel(pc.level)
  const tform = hf.transformation ? TRANSFORMATIONS[hf.transformation] : null
  const strike = brawlerStrike(pc)
  const pools = hfPools(pc)
  const target = combat ? markedTarget(combat.adversaries, pc.id) : undefined
  const phase = lunarPhaseOf(hf.lunarPhase)
  const known = hf.stances.map((id) => STANCE_BY_ID[id]).filter(Boolean)

  function report(text: string) {
    setLast(text)
    addLog('roll', text)
  }
  async function quick(request: HfQuickRequest, message: string) {
    const before = useStore.getState().pcs.find((p) => p.id === pc.id)
    if (!before) return
    const signature = pcCommandStamp(), tableStamp = rollCommandStamp()
    const prepared = request.kind !== 'stance' && ['refocus', 'toxins', 'communion'].includes(request.kind) && physical.trim() ? { ...request, values: physical.trim().split(/[\s,;]+/).map(Number) } : request
    const ok = await confirmDialog({ title: request.kind === 'stance' ? t('Cambio di posa') : HF_QUICK_NAMES[request.kind], message, confirmLabel: t('Conferma presupposti e costo') })
    if (!ok) return
    const state = useStore.getState(), fresh = state.pcs.find((p) => p.id === pc.id)
    const changed = pcCommandProblem(signature) ?? rollCommandProblem(tableStamp)
    if (!fresh || changed) return void notify(changed ?? t('La scheda non è più disponibile.'), { kind: 'warning' })
    const result = resolveHfQuick(fresh, { ...prepared, confirmed: true }, undefined, undefined, state.campaign)
    if (!result.pc) return void notify(result.problem ?? t('Capacità non disponibile.'), { kind: 'warning' })
    useStore.setState({ pcs: state.pcs.map((p) => p.id === fresh.id ? result.pc! : p) })
    report(result.note!)
    setPhysical('')
  }

  return (
    <div className="stack tight">
      {strike && (
        <small title={strike.note}>
          <Icon name="trait-strength" /> <b>{strike.name}</b>{' '}{t('· Mischia · {damage}', { damage: strike.damage })}
        </small>
      )}
      <div className="row tight">
        {tform && (
          <span className="tag fear" title={`${tform.benefit}\n${tform.drawback}`}>
            {tform.name}
          </span>
        )}
        {hf.transformation === 'vampire' && (
          <>
            <Counter label={t('Nutrirsi')} value={hf.feedTokens} max={MAX_FEED_TOKENS} onChange={(n) => updatePcHf(pc.id, { feedTokens: n })} title={t('Un segnalino rende d20 il Dado Paura; se ne perde uno a ogni riposo lungo')} />
            {hf.feedTokens === 0 && <span className="tag warn">{t('svantaggio ad azioni e reazioni')}</span>}
          </>
        )}
        {hf.transformation === 'werewolf' && <small className={hf.wolfForm ? 'tag fear' : 'muted'}>{hf.wolfForm ? t('Forma di Lupo attiva · termina al riposo o con Furia') : t('Forma di Lupo: scegli l’ingresso in «Subisce danni» dopo aver segnato PF (1 Stress).')}</small>}
        {hf.transformation === 'ghost' && <button className="small" onClick={() => void quick({ kind: 'ghost-pass', confirmed: false }, t('Conferma l’attraversamento di un ostacolo solido: 2 Stress, nessun traboccamento in PF.'))}>{t('Attraversa · 2 Stress')}</button>}
        {hf.curse && (
          <span className="tag danger" title={CURSES[hf.curse]?.hint}>
            {CURSES[hf.curse]?.name ?? t('Maledizione non valida')}
            <button
              className="small ghost"
              style={{ padding: '0 0.3rem' }}
              title={t('Solo la magia la spezza: incantesimo, rituale, oggetto magico, luogo o potere superiore')}
              onClick={() => setCurseOpen(true)}
            >
              {t('cura magica…')}
            </button>
          </span>
        )}
        {hf.transformation === 'demigod' && (
          <span className="row tight" title={t('Quando fallisce un tiro')}>
            <small className="muted">{t('Peso della divinità:')}</small>
            <button className="small" onClick={() => markPc(pc.id, 'stress', 1, t('Peso della divinità'))}>
              {t('1 Stress')}
            </button>
            <button className="small fear" onClick={() => changeFear(1, t('{name}: Peso della divinità', { name: pc.name }))}>
              {t('+1 Paura')}
            </button>
          </span>
        )}

        {hasClass(pc, 'warlock') && (
          <>
            <Counter label={t('Favore')} value={hf.favor} onChange={(n) => updatePcHf(pc.id, { favor: n })} title={t('Tributo al patrono: mossa di riposo; dopo un successo con Speranza può prendere Favore invece di Speranza')} />
            <small className="muted">{t('Dado Patrono d{patronDieSides}: scegli l’aiuto nel pannello dadi, prima del tiro pertinente alla sfera', { patronDieSides: patronDieSides(pc) })}{hf.sphere ? t(' ({sphere})', { sphere: hf.sphere }) : ''}.</small>
            {subclassOf(pc, 'warlock') === "Patto dell'Infinito" && (
              <span className="row tight">
              <button
                className={`small ${hf.mantle ? 'active' : ''}`}
                disabled={hf.mantle || hf.favor < 1}
                title={t('Soglie +{tier} e vantaggio per intimidire, finché non subisce danno Grave o finisce la scena', { tier })}
                onClick={() => void quick({ kind: 'mantle', confirmed: false }, t('Indossa il Mantello: 1 Favore. Termina con danno Grave o a fine scena.'))}
              >
                {t('Manto')}{hf.mantle ? t(' attivo') : t(' (1 Favore)')}
              </button>
              <button className="small" disabled={!hfUseAvailable(pc, DEATHLESS_EMBRACE) || hf.favor < 1 || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax} onClick={() => setRecoveryOpen(true)}>{t('Abbraccio del Senzamorte…')}</button>
              </span>
            )}
          </>
        )}

        {hasClass(pc, 'brawler') && <small className="muted">{t('Combinazione d{comboDie}: dopo i danni, apri «Capacità sul danno già tirato» nel pannello dadi.', { comboDie: hf.comboDie })}</small>}

        {hasClass(pc, 'assassin') && <button className="small" disabled={pc.hope < 1} onClick={() => setEntryExitOpen(true)}>{t('Entra & Esci…')}</button>}
        {hasClass(pc, 'assassin') && combat && (
          <span className={`tag ${target ? 'danger' : ''}`} title={t('Colpo riuscito con un\'arma + 1 Stress: il bersaglio è Marchiato a Morte (dal pannello dell\'avversario)')}>
            <Icon name="narrative-objectives" /> {target ? t('{label} (+{markedForDeathBonus})', { label: target.label, markedForDeathBonus: markedForDeathBonus(pc) }) : t('nessun bersaglio')}
          </span>
        )}

        {hasClass(pc, 'witch') && <button className="small" disabled={hfUses(pc, 'communion') < 1} onClick={() => void quick({ kind: 'communion', confirmed: false }, t('Conferma un momento di calma per ascoltare il luogo. Un uso per riposo lungo; il GM conduce la risposta dopo la scelta del dado.'))}>{t('Comunione · 1/lungo')}</button>}
        {hasClass(pc, 'witch') && combat && (
          <span className="tag" title={t('Maledizione della Strega: 1 Stress, penalità {tier} a Difficoltà e danni; massimo pari al tratto da incantatore', { tier })}>
            {t('Maledizione {hexCount}', { hexCount: hexCount(combat.adversaries, pc.id) })}/{hexLimit(pc)}
          </span>
        )}
        {subclassOf(pc, 'witch') === 'Strega Lunare' && hopeFearStage(pc, 'witch') === 'mastery' && (
          <span className="tag" title={t('Fasi lunari (maestria): tira un d6 a inizio sessione; 1 Speranza per riposo sposta la fase di uno')}>
            <select value={hf.lunarPhase ?? ''} disabled={hfUses(pc, 'phase-roll') < 1} onChange={(e) => { if (e.target.value) void quick({ kind: 'phase-roll', confirmed: false, values: [Number(e.target.value)] }, t('Registra il d6 fisico di inizio sessione. Consuma l’unica determinazione della fase per questa sessione.')) }} aria-label={t('Fase lunare')}>
              <option value="">{t('Fase —')}</option>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} · {lunarPhaseOf(n)?.name}
                </option>
              ))}
            </select>
            <button className="small ghost" disabled={hfUses(pc, 'phase-roll') < 1} onClick={() => void quick({ kind: 'phase-roll', confirmed: false }, t('Conferma l’inizio della sessione: un solo d6 per determinare la fase.'))} title={t('Tira il d6')} aria-label={t('Tira il d6 della fase lunare')}>
              <Icon name="dice" />
            </button>
            <button className="small" disabled={!phase || hfUses(pc, 'phase-shift') < 1 || pc.hope < 1} onClick={() => void quick({ kind: 'phase-shift', confirmed: false }, t('Avanza di una fase spendendo 1 Speranza. Un uso per riposo; dopo 6 torna a 1.'))}>{t('Avanza fase · 1 Speranza')}</button>
            {phase && <small>{phase.hint}</small>}
          </span>
        )}

        {pools.map((pool) => <Counter key={pool.id} label={pool.label} value={hfPoolValue(pc, pool.id)} onChange={(n) => { if (Number.isSafeInteger(n)) updatePcHf(pc.id, hfPoolPatch(pc, pool.id, n)); else notify(t('La riserva supera la precisione numerica disponibile.'), { kind: 'warning' }) }} title={t('Correzione manuale GM: riserva indipendente, termina al riposo {clearsOn}. Non attiva la capacità.', { clearsOn: pool.clearsOn === 'long' ? 'lungo' : t('breve o lungo') })} />)}
        {subclassOf(pc, 'witch') === 'Strega Liminale' && <button className="small" onClick={() => setTalismanOpen(true)}>{t('Talismano Incantato…')}</button>}
        {hfClassCommands(pc).length > 0 && <button className="small" onClick={() => setSubclassOpen(true)}>{t('Privilegi di sottoclasse…')}</button>}
        {subclassOf(pc, 'assassin') === 'Gilda degli Avvelenatori' && (
          <button
            className="small"
            title={t('1 Stress: 1d4+1 tossine; si azzerano col riposo lungo')}
            onClick={() => void quick({ kind: 'toxins', confirmed: false }, t('Conferma la preparazione: 1 Stress, poi 1d4+1 tossine. I gettoni rimasti terminano al riposo lungo.'))}
          >
            {t('Prepara tossine')}
          </button>
        )}
      </div>

      {isMartialArtist(pc) && (
        <div className="row tight">
          <span className="track-label">
            {t('Focus')}{' '}<b>{hf.focus}</b>/{MAX_FOCUS}
          </span>
          <Pips max={MAX_FOCUS} filled={hf.focus} kind="hope" round title={t('Focus')} onSet={(v) => updatePcHf(pc.id, { focus: v })} />
          <select
            value={hf.activeStance ?? ''}
            title={hf.activeStance ? STANCE_BY_ID[hf.activeStance].hint : t('Entrare in una posizione costa 1 Focus')}
            onChange={(e) => void quick({ kind: 'stance', confirmed: false, stance: (e.target.value || null) as MartialStanceId | null, payment: stancePayment }, e.target.value ? t('Entra nella posa conosciuta: 1 {stancePayment}. La precedente termina.', { stancePayment: stancePayment === 'focus' ? t('Focus') : t('Stress') }) : t('Abbandona la posa, senza costo.'))}
            aria-label={t('Posizione attiva')}
          >
            <option value="">{t('Nessuna posizione')}</option>
            {known.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {hopeFearStage(pc, 'brawler') === 'mastery' && <label>{t('Costo posa')}<select aria-label={t('Costo posa')} value={stancePayment} onChange={(e) => setStancePayment(e.target.value as 'focus' | 'stress')}><option value="focus">{t('1 Focus')}</option><option value="stress">{t('1 Stress · Seguire la Corrente')}</option></select></label>}
          <button
            className="small"
            title={t('Una volta per riposo, in un momento di calma: d6 pari all\'Istinto, tiene il più alto')}
            disabled={hfUses(pc, 'refocus') < 1}
            onClick={() => void quick({ kind: 'refocus', confirmed: false }, t('Conferma un momento di calma. Un uso per riposo: d6 pari a Istinto, sostituisci il Focus con il risultato più alto (0 se nessun dado).'))}
          >
            {t('Ritrova concentrazione')}
          </button>
        </div>
      )}
      {hf.activeStance && isMartialArtist(pc) && <small className="muted">{STANCE_BY_ID[hf.activeStance].name}: {STANCE_BY_ID[hf.activeStance].hint}</small>}
      {(isMartialArtist(pc) || hasClass(pc, 'witch') || subclassOf(pc, 'assassin') === 'Gilda degli Avvelenatori') && <details><summary>{t('Dadi HF fisici e correzioni')}</summary><label className="field">{t('Dadi al tavolo per concentrazione, tossine o comunione · vuoto per usare l’app')}<input aria-label={t('Dadi HF al tavolo')} value={physical} onChange={(e) => setPhysical(e.target.value)} placeholder="2 5" /></label><small className="muted">{t('Contatori e pallini sono correzioni manuali del GM: non attivano capacità né ricariche. Per la fase usa il selettore dedicato.')}</small></details>}
      {last && <small className="muted">{last}</small>}
      {subclassOpen && <Suspense fallback={<span role="status">{t('Apertura privilegi…')}</span>}><HfSubclassDialog pcId={pc.id} onClose={() => setSubclassOpen(false)} /></Suspense>}
      {talismanOpen && <Suspense fallback={<span role="status">{t('Apertura talismano…')}</span>}><TalismanDialog ownerId={pc.id} onClose={() => setTalismanOpen(false)} /></Suspense>}
      {recoveryOpen && <Suspense fallback={<span role="status">{t('Apertura recupero…')}</span>}><PatronRecoveryDialog ownerId={pc.id} onClose={() => setRecoveryOpen(false)} /></Suspense>}
      {entryExitOpen && <Suspense fallback={<span role="status">{t('Apertura informazione…')}</span>}><EntryExitDialog ownerId={pc.id} onDone={setLast} onClose={() => setEntryExitOpen(false)} /></Suspense>}
      {curseOpen && <Suspense fallback={<span role="status">{t('Apertura maledizioni…')}</span>}><WeredragonCurseDialog initialPcId={pc.id} initialKind="cure" onClose={() => setCurseOpen(false)} /></Suspense>}
    </div>
  )
}

/** Scelte di Hope & Fear nell'editor del PG */
export function ExpansionEditor({ pc }: { pc: PC }) {
  const [maskSetup, setMaskSetup] = useState(false)
  const [curseOpen, setCurseOpen] = useState(false)
  const hide = useStore((s) => s.settings.hideHopeFear)
  const weredragon = useStore((s) => presetFor(s.campaign.frame?.id) === FRAME_PRESETS['reign-of-the-weredragon'])
  const { updatePcHf } = useStore.getState()
  if (hide && !usesHopeFear(pc)) return null
  const hf = hfOf(pc)
  const tier = tierOfLevel(pc.level)
  const tform = hf.transformation ? TRANSFORMATIONS[hf.transformation] : null
  const maxStances = martialStanceLimit(pc)
  const spellTrait = spellcastTraitOf(pc)
  const mask = shapeshifterMask(pc)
  const maskNeedsNumbers = hf.transformation === 'shapeshifter' && mask && !!configureShapeshifter(pc, mask.feature).requiredNumericBase?.length

  return (
    <div className="panel stack">
      <h3>{t('Hope & Fear')}</h3>
      <div className="fields">
        <Field label={t('Trasformazione')}>
          <select style={{ width: '100%' }} value={hf.transformation ?? ''} onChange={(e) => { const next = (e.target.value || null) as TransformationId | null; if (next === 'shapeshifter') setMaskSetup(true); else updatePcHf(pc.id, { transformation: next }) }}>
            <option value="">{t('— nessuna —')}</option>
            {TRANSFORMATION_IDS.map((id) => (
              <option key={id} value={id}>
                {bilingualName(TRANSFORMATIONS[id].name, TRANSFORMATIONS[id].nameEn)}
              </option>
            ))}
          </select>
        </Field>
        {hasClass(pc, 'brawler') && (
          <Field label={t('Dado Combo')}>
            <select value={hf.comboDie} title={t('Sale di un passo una volta per rango, come avanzamento')} onChange={(e) => updatePcHf(pc.id, { comboDie: parseInt(e.target.value, 10) })}>
              {COMBO_DICE.map((d) => (
                <option key={d} value={d}>
                  d{d}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {tform && (
        <small className="muted">
          <b>{t('Beneficio:')}</b> {tform.benefit} <b>{t('Svantaggio:')}</b> {tform.drawback}
        </small>
      )}
      {hf.transformation !== 'werewolf' && <LycanthropyControls pc={pc} />}
      {hf.transformation === 'shapeshifter' && <div className="callout stack tight">
        <b>{t('Solo una Maschera')}</b>
        {mask ? <small>{t('Attivo il')}{' '}{mask.feature === 0 ? t('primo privilegio (superiore)') : t('secondo privilegio (inferiore)')}{' '}{t('di {ancestry}. Per cambiare origine o privilegio, scegli Cambiare Forma / Solo una Maschera durante un riposo.', { ancestry: ancestryLabel(pc.ancestry) })}</small> : <><p>{t('La scelta iniziale non è registrata: i privilegi dell’origine restano da configurare.')}</p><button className="small" onClick={() => setMaskSetup(true)}>{t('Configura Solo una Maschera…')}</button></>}
        {maskNeedsNumbers && <><p>{t('Completa i massimi storici prima di cambiare Maschera.')}</p><button className="small" onClick={() => setMaskSetup(true)}>{t('Configura Solo una Maschera…')}</button></>}
      </div>}
      {(weredragon || hf.curse) && (
        <div className="fields">
          <span>{t('Maledizione:')}{' '}{hf.curse ? CURSES[hf.curse]?.name ?? t('dati non validi') : t('nessuna')}</span>
          <button onClick={() => setCurseOpen(true)}>{t('Maledizioni e cura magica…')}</button>
        </div>
      )}
      {hf.curse && <small className="muted">{CURSES[hf.curse]?.hint}</small>}

      {hasClass(pc, 'warlock') && (
        <div className="fields">
          <Field label={t('Patrono')}>
            <input value={hf.patron} placeholder={t('es. la Signora delle Ceneri')} onChange={(e) => updatePcHf(pc.id, { patron: e.target.value })} />
          </Field>
          <Field label={t('Sfera d\'influenza')}>
            <input list="patron-spheres" value={hf.sphere} onChange={(e) => updatePcHf(pc.id, { sphere: e.target.value })} />
            <datalist id="patron-spheres">
              {SPHERE_EXAMPLES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <NumberField label={t('Favore (Dado Patrono d{patronDieSides})', { patronDieSides: patronDieSides(pc) })} value={hf.favor} min={0} onChange={(n) => updatePcHf(pc.id, { favor: Math.max(0, n) })} />
        </div>
      )}

      {isMartialArtist(pc) && (
        <div className="stack tight">
          <small>
            {t('Posizioni conosciute: {stancesCount} (due di rango 1, poi una a ogni livello: {maxStances} al livello {level}', { stancesCount: hf.stances.length, maxStances, level: pc.level })})
          </small>
          {[1, 2, 3, 4].map((st) => (
            <div key={st} className="row tight">
              <small className="muted">R{st}</small>
              {MARTIAL_STANCES.filter((s) => s.tier === st).map((s) => (
                <label key={s.id} className="tag" title={s.hint} style={st > tier ? { opacity: 0.5 } : undefined}>
                  <input
                    type="checkbox"
                    disabled={st > tier && !hf.stances.includes(s.id)}
                    checked={hf.stances.includes(s.id)}
                    onChange={(e) => {
                      const state = useStore.getState(), fresh = state.pcs.find((p) => p.id === pc.id)
                      if (!fresh) return
                      const result = learnMartialStance(fresh, s.id, e.target.checked)
                      if (!result.pc) return void notify(result.problem!, { kind: 'warning' })
                      useStore.setState({ pcs: state.pcs.map((p) => p.id === pc.id ? result.pc! : p) })
                    }}
                  />
                  {s.name}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}

      {hasClass(pc, 'assassin') && (
        <small className="muted">
          {t('Marchiato a Morte: +{markedForDeathBonus} ai danni contro il bersaglio (d8 con la Maestria della Gilda dei Carnefici). Si applica dal pannello dell\'avversario in combattimento.', { markedForDeathBonus: markedForDeathBonus(pc) })}
        </small>
      )}
      {hasClass(pc, 'witch') && (
        <small className="muted">
          {t('Maledizione: fino a {hexLimit} creature (', { hexLimit: hexLimit(pc) })}{spellTrait ? traitLabel(spellTrait) : t('tratto da incantatore')}{t('), penalità {tier}', { tier })}.
          {subclassOf(pc, 'witch') === 'Strega Lunare' && t(' Fasi lunari (Maestria): {join}.', { join: LUNAR_PHASES.map((p) => `${p.from === p.to ? p.from : `${p.from}–${p.to}`} ${p.name}`).join(', ') })}
        </small>
      )}
      {maskSetup && <Suspense fallback={<p role="status">{t('Apro Solo una Maschera…')}</p>}><ShapeshifterSetupDialog pcId={pc.id} onClose={() => setMaskSetup(false)} /></Suspense>}
      {curseOpen && <Suspense fallback={<p role="status">{t('Apertura maledizioni…')}</p>}><WeredragonCurseDialog initialPcId={pc.id} initialKind={hf.curse ? 'cure' : 'petrify'} onClose={() => setCurseOpen(false)} /></Suspense>}
    </div>
  )
}

/** Morso del lupo mannaro: conto alla rovescia a lungo termine, contrastabile, che porta alla trasformazione */
function LycanthropyControls({ pc }: { pc: PC }) {
  const countdown = useStore((s) => lycanthropyOf(pc, s.countdowns))
  const { addCountdown, removeCountdown, updatePcHf, addLog } = useStore.getState()
  if (!countdown) {
    return (
      <div className="row tight">
        <button
          className="small ghost"
          onClick={async () => {
            const ok = await confirmDialog({
              title: t('Morso del lupo mannaro: {name}', { name: pc.name || 'PG' }),
              message: t('La licantropia è un conto alla rovescia da {LYCANTHROPY_START}: scende a ogni riposo. Contrastarla richiede una mossa di Interludio per quel riposo. A zero il PG diventa Licantropo. Vale solo se il giocatore è d’accordo.', { LYCANTHROPY_START }),
              confirmLabel: t('Il giocatore è d’accordo'),
            })
            if (!ok) return
            addCountdown(lycanthropyCountdown(pc))
            addLog('countdown', t('{lycanthropyName}: avviata ({LYCANTHROPY_START})', { lycanthropyName: lycanthropyName(pc), LYCANTHROPY_START }))
          }}
        >
          {t('Morso del lupo mannaro…')}
        </button>
      </div>
    )
  }
  return (
    <div className="callout stack tight" aria-label={lycanthropyName(pc)}>
      <div className="row between">
        <b>{t('Licantropia')}</b>
        <span className={countdown.current === 0 ? 'tag fear' : 'tag'}>
          {countdown.current} / {countdown.start}
        </span>
      </div>
      <small className="muted">{t('Scende di uno a ogni riposo concluso. Nel dialogo Riposo scegli Contrastare la licantropia: consuma una mossa e ferma soltanto quell’avanzamento. La vecchia pausa non concede riposi gratuiti.')}</small>
      <div className="row tight">
        {countdown.current > 0 ? (
          <small>{t('Il contrasto si sceglie nel budget del prossimo riposo.')}</small>
        ) : (
          <button
            className="small fear"
            onClick={() => {
              updatePcHf(pc.id, { transformation: 'werewolf' })
              removeCountdown(countdown.id)
              addLog('note', t('{name} diventa Licantropo', { name: pc.name || 'Il PG' }))
            }}
          >
            {t('Diventa Licantropo')}
          </button>
        )}
        <button
          className="small ghost"
          onClick={async () => {
            if (!(await confirmDialog({ title: t('Togliere la licantropia di {name}?', { name: pc.name || 'PG' }), message: t('Il conto alla rovescia viene eliminato, per esempio dopo una cura.'), confirmLabel: t('Togli') }))) return
            removeCountdown(countdown.id)
            addLog('countdown', t('{lycanthropyName}: rimossa', { lycanthropyName: lycanthropyName(pc) }))
          }}
        >
          {t('Guarita')}
        </button>
      </div>
    </div>
  )
}
