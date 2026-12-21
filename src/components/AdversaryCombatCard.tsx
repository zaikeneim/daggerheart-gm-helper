import { useEffect, useState } from 'react'
import type { SavedResolution } from '../features/table/actions/types.ts'
import { Icon } from './ui/Icon.tsx'
import { colossusHas, segmentArmored, segmentAttackRange, segmentWeakPoint, SLAM, slamHeldBy, SWAT_BUGS } from '../rules/colossusFeatures.ts'
import { rollDie } from '../rules/dice.ts'
import { isTerranamancer } from '../rules/terranamancer.ts'
import { TerranamancerDialog } from './TerranamancerDialog.tsx'
import { CurseDialog } from './CurseDialog.tsx'
import { curseKinds } from '../rules/andaluriaCurses.ts'
import { conditionsOf } from '../rules/effects.ts'
import { shadowCloudCloaked } from '../rules/shadowCloud.ts'
import { ConditionTags, Modal, Pips } from './common.tsx'
import { D20View } from './dice/D20View.tsx'
import { PcDamageModal } from './PcCard.tsx'
import { dreadWitheringReceipt, rollAdversaryAttackDamage } from '../rules/dreadAttack.ts'
import { AdversaryBlock } from './StatBlocks.tsx'
import { tierOfLevel } from '../rules/constants.ts'
import { isHomebrewAdversary } from '../rules/adversaryBuilder.ts'
import { hordeIsWeakened, type Resistance } from '../rules/damage.ts'
import { type D20Result, type DamageRoll } from '../rules/dice.ts'
import { ADVERSARY_MARK_KINDS, ADVERSARY_MARKS, doomActive, effectiveDifficulty, effectiveThresholds, hasMark, hexCount, hexLimit, marksOf, removeMark } from '../rules/hopeFear.ts'
import { LOG_LIMIT, pcEvasion, uid, useStore } from '../store/useStore.ts'
import type { AdversaryInstance, AdversaryMarkKind, Feature, LogEntry, PC } from '../types.ts'
import { attackLabel, signed, thresholdsLabel } from '../utils.ts'
import { rangeWithGrid } from '../rules/variants.ts'
import { describeHit } from '../rules/describe.ts'
import { ADVERSARY_TACTICS } from '../data/theater.ts'
import { notify } from './ui/dialogStore.ts'
import { classInfo } from '../rules/classes.ts'
import { useBlobUrl } from '../storage/useBlobUrl.ts'
import { activationCount, activationLimit, hasOpenSpotlight, isSlow, resolveAdversaryAction } from '../rules/adversaryActions.ts'
import { commitAdversaryAction } from '../store/adversaryActions.ts'
import { AdversaryFeatureDialog } from './AdversaryFeatureDialog.tsx'
import { prepareAdversaryAttack } from '../rules/adversaryAttack.ts'
import { hfEnemyAttackDisadvantage } from '../rules/witchWarlock.ts'
import { colossusOccupant } from '../rules/colossusSpace.ts'
import { umbraHatredAvailable } from '../rules/umbraHatred.ts'
import { defensiveAttackAdvantage, defensiveStanceAvailable } from '../rules/defensiveStance.ts'
import { CombatReactionsDialog } from './CombatReactionsDialog.tsx'
import { adversaryConditionSources, adversaryConditions } from '../rules/adversaryEffects.ts'
import { AttackDefenseDialog } from './AttackDefenseDialog.tsx'
import { availableAttackDefenses, resolveAttackDefense, type AttackDefenseContext, type AttackDefenseRequest } from '../rules/attackDefenses.ts'
import { companionDefenseAvailable, focusDefenseAvailable, scorpionDefenseAvailable } from '../rules/attackDefenseMath.ts'
import { hasClass } from '../rules/classAccess.ts'
import { applyHfMark } from '../rules/hopeFearMarks.ts'
import { readPersistedFields } from '../store/layeredStorage.ts'
import { TablePortraitsButton } from './TablePortraitsButton.tsx'
import { clearAttackPoison } from '../rules/assassinPoisons.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { colossusOf } from '../rules/colossusCombat.ts'
import { resolveSummonDamage, summonAttackTargets } from '../rules/summonTargets.ts'
import { runDomainAction } from '../store/domainActions.ts'
import { adversaryTypeHint, adversaryTypeLabel, rangeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'
import { resolveEnemyDamage } from '../rules/enemyDamage.ts'
import { ResolutionSurface } from '../features/table/components/ResolutionSurface.tsx'

export function AdversaryCombatCard({ inst, pcs, onAttack, onFeature }: { inst: AdversaryInstance; pcs: PC[]; onAttack?: (featureIndex?: number) => void; onFeature?: (featureIndex: number) => void }) {
  const combat = useStore((s) => s.combat)!
  const grid = useStore((s) => !!s.settings.gridRanges)
  const { updateInstance, removeInstance, addLog } = useStore.getState()
  const tpl = inst.template
  const colossus = colossusOf(combat, inst.id)
  const portraitKey = useStore((s) => s.adversaries.find((adversary) => adversary.id === tpl.id)?.portraitKey ?? tpl.portraitKey ?? null)
  const { url: portraitUrl } = useBlobUrl(portraitKey)
  const [dmg, setDmg] = useState<number | ''>('')
  const [resistance, setResistance] = useState<Resistance>('none')
  // Colossi: origine del danno per immunità di portata, Corazzato e Punto Debole del segmento
  const [hitSource, setHitSource] = useState<'melee' | 'ranged' | 'other'>('melee')
  const segmentPassives = !!colossusOf(combat, inst.id) && (!!segmentAttackRange(inst) || segmentArmored(inst) || segmentWeakPoint(inst))
  const [lastHit, setLastHit] = useState('')
  const [minionExtra, setMinionExtra] = useState(0)
  const [attacking, setAttacking] = useState(false)
  const [marking, setMarking] = useState(false)
  const [details, setDetails] = useState(false)
  const [usingFeature, setUsingFeature] = useState<Feature | null>(null)
  const [reacting, setReacting] = useState(false)
  const [terra, setTerra] = useState(false)
  const [curse, setCurse] = useState(false)
  // Hope & Fear: Malocchio abbassa la Difficoltà, Seme della Rovina le soglie
  const difficulty = effectiveDifficulty(inst)
  const th = effectiveThresholds(inst)
  const weakened = tpl.type === 'Horde' && !!tpl.hordeDamage && hordeIsWeakened(inst.hpMarked, tpl.hp)
  const currentDamage = weakened ? tpl.hordeDamage! : tpl.damage

  function applyDamage() {
    if (dmg === '' || dmg <= 0) return
    const eventId = crypto.randomUUID()
    let note = '', extraMinions = 0
    const problem = runDomainAction((state) => {
      if (!state.combat || state.combat.id !== combat.id) return { problem: t('Scontro non più disponibile.') }
      const result = resolveEnemyDamage(state.pcs, state.combat, { eventId, targetId: inst.id, amount: dmg, resistance, source: hitSource })
      note = result.note ?? ''
      extraMinions = result.extraMinions ?? 0
      return result
    })
    if (problem) return void notify(problem, { kind: 'warning' })
    setLastHit(note)
    setMinionExtra(extraMinions)
    setDmg('')
  }

  function defeatOtherMinions() {
    const others = combat.adversaries.filter((a) => a.template.id === tpl.id && !a.defeated && a.id !== inst.id).slice(0, minionExtra)
    others.forEach((o) => updateInstance(o.id, { defeated: true, hpMarked: o.template.hp }))
    if (others.length) addLog('combat', t('Abbattuti altri {othersCount} {name}', { othersCount: others.length, name: tpl.name }))
    setMinionExtra(0)
  }

  function spotlight() {
    const result = commitAdversaryAction(inst.id, { mode: 'spotlight' })
    if (result.problem) return notify(result.problem, { kind: 'warning' })
    // Schianto: il braccio protagonista stritola chi tiene ancora Trattenuto
    for (const p of tpl.features.some((f) => SLAM.test(f.name.trim())) ? slamHeldBy(useStore.getState().pcs, inst.id) : []) addLog('combat', t('{label}: Schianto, {name} ancora Trattenuto subisce {rollDie} danni fisici (1d20); applicali dalla sua scheda', { label: inst.label, name: p.name, rollDie: rollDie(20) }))
  }

  function spendFear(f: Feature) {
    if (onFeature) return onFeature(tpl.features.indexOf(f))
    setUsingFeature(f)
  }

  return (
    <div className={`card ${inst.defeated ? 'defeated' : ''} ${inst.acted ? 'acted' : ''}`}>
      <div className="card-title">
        {portraitUrl && <img className="portrait-combat" src={portraitUrl} alt="" />}
        <h3>{inst.label}</h3>
        <span className="tag" title={t('Rango')}>R{tpl.tier}</span>
        <span className="tag" title={adversaryTypeHint(tpl.type)}>
          {adversaryTypeLabel(tpl.type)}
        </span>
        {isHomebrewAdversary(tpl) && <span className="tag hope" title={t('Creato o modificato dal tavolo')}>{t('homebrew')}</span>}
        {inst.acted && <span className="tag hope">{t('attivazioni {activationCount}', { activationCount: activationCount(inst) })}/{activationLimit(inst)}</span>}
        {isSlow(inst) && <span className="tag">{t('Lento:')}{' '}{inst.slowReady ? t('preparato') : t('da preparare')}</span>}
        {inst.defeated && <span className="tag danger">{t('sconfitto')}</span>}
        {colossus && <span className="tag">{colossus.name} · {inst.hpMarked >= tpl.hp ? t('Distrutto') : colossus.brokenIds.includes(inst.id) ? t('Spezzato') : t('segmento')}</span>}
        {inst.evolutionUsed && <span className="tag fear">{t('Evoluzione usata · questa scena')}</span>}
      </div>
      <small className="muted" title={[t('Intenzioni tipiche ({adversaryTypeLabel}):', { adversaryTypeLabel: adversaryTypeLabel(tpl.type) }), ...ADVERSARY_TACTICS[tpl.type]].join(' · ')}>
        <Icon name="narrative-objectives" /> {ADVERSARY_TACTICS[tpl.type][[...inst.id].reduce((n, c) => n + c.charCodeAt(0), 0) % ADVERSARY_TACTICS[tpl.type].length]}
      </small>
      <div className="row tight">
        <span className="stat" title={difficulty !== tpl.difficulty ? t('Base {difficulty}; modifiche temporanee {signed}', { difficulty: tpl.difficulty, signed: signed(difficulty - tpl.difficulty) }) : undefined}>
          <b style={difficulty !== tpl.difficulty ? { color: 'var(--warn)' } : undefined}>{difficulty}</b>
          <span>{t('Diff.')}</span>
        </span>
        <span className="stat" title={th.major !== tpl.major ? t('Base {thresholdsLabel}, Seme della Rovina −3', { thresholdsLabel: thresholdsLabel(tpl.major, tpl.severe) }) : undefined}>
          <b style={th.major !== tpl.major ? { color: 'var(--warn)' } : undefined}>{thresholdsLabel(th.major, th.severe)}</b>
          <span>{t('Soglie')}</span>
        </span>
        <span className="stat">
          <b>{attackLabel(tpl)}</b>
          <span>{t('Att.')}</span>
        </span>
        <span className="stat" title={weakened ? t('Orda indebolita: danno ridotto') : undefined}>
          <b style={weakened ? { color: 'var(--warn)' } : undefined}>{currentDamage}</b>
          <span>{rangeWithGrid(rangeLabel(tpl.range), tpl.range, grid)}</span>
        </span>
      </div>
      {tpl.type !== 'Minion' && (
        <div className="track">
          <span className="track-label">
            {t('PF {hpMarked}', { hpMarked: inst.hpMarked })}/{tpl.hp}
          </span>
          <Pips max={tpl.hp} filled={inst.hpMarked} kind="hp" title={t('PF')} onSet={(v) => updateInstance(inst.id, { hpMarked: v, defeated: v >= tpl.hp })} />
        </div>
      )}
      {tpl.stress > 0 && (
        <div className="track">
          <span className="track-label">
            {t('Stress {stressMarked}', { stressMarked: inst.stressMarked })}/{tpl.stress}
          </span>
          <Pips max={tpl.stress} filled={inst.stressMarked} kind="stress" title={t('Stress')} onSet={(v) => updateInstance(inst.id, { stressMarked: v })} />
        </div>
      )}
      <ConditionTags
        active={adversaryConditions(inst)}
        onToggle={(c) => { if (!inst.conditions.includes(c) && adversaryConditions(inst).includes(c)) return void notify(t('La condizione dipende da una fonte: rimuovi l’effetto o libera Stress, senza cancellare altre cause.'), { kind: 'info' }); updateInstance(inst.id, { conditions: inst.conditions.includes(c) ? inst.conditions.filter((x) => x !== c) : [...inst.conditions, c] }) }}
      />
      {adversaryConditionSources(inst).some((s) => s.source !== 'Annotazione manuale') && <small className="muted">{t('Cause: {join}', { join: adversaryConditionSources(inst).filter((s) => s.source !== 'Annotazione manuale').map((s) => s.source).join(', ') })}</small>}
      {!!inst.effects?.length && <div className="row tight">{inst.effects.map((e) => <button className="small ghost" key={e.id} onClick={() => { updateInstance(inst.id, { effects: inst.effects!.filter((x) => x.id !== e.id) }); addLog('combat', t('{label}: termina {name} ({source})', { label: inst.label, name: e.name, source: e.source })) }}>{t('Termina {name}', { name: e.name })} · {e.source}</button>)}</div>}
      <MarkTags inst={inst} pcs={pcs} />
      {!inst.defeated && (
        <div className="row tight">
          <input
            type="number"
            placeholder={t('Danni')}
            aria-label={t('Danni a {label}', { label: inst.label })}
            value={dmg}
            onChange={(e) => setDmg(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
            onKeyDown={(e) => e.key === 'Enter' && applyDamage()}
          />
          {segmentPassives && <select value={hitSource} onChange={(e) => setHitSource(e.target.value as typeof hitSource)} aria-label={t('Origine del danno a {label}', { label: inst.label })} title={t('Origine del danno al segmento')}><option value="melee">{t('Attacco in Mischia')}</option><option value="ranged">{t('Attacco a distanza')}</option><option value="other">{t('Non da attacco')}</option></select>}
          <select value={resistance} onChange={(e) => setResistance(e.target.value as Resistance)} title={t('Resistenza')} aria-label={t('Resistenza di {label}', { label: inst.label })}>
            <option value="none">—</option>
            <option value="resistant">{t('Resist.')}</option>
            <option value="immune">{t('Immune')}</option>
          </select>
          <button className="small" onClick={applyDamage}>
            {t('Applica')}
          </button>
        </div>
      )}
      {lastHit && <small className="muted">{lastHit}</small>}
      {minionExtra > 0 && (
        <button className="small" onClick={defeatOtherMinions}>
          {t('Abbatti altri {minionExtra}', { minionExtra })} {tpl.name}
        </button>
      )}
      <div className="row tight">
        {!inst.defeated && (
          <>
            <button className="small" onClick={spotlight} disabled={hasOpenSpotlight(combat, inst.id) || activationCount(inst) >= activationLimit(inst)}>
              <Icon name="session-spotlight" />{' '}{t('Riflettori')}
            </button>
            <button className="small" onClick={() => onAttack ? onAttack() : setAttacking(true)}>
              <Icon name="dice-action" />{' '}{t('Attacca')}
            </button>
          </>
        )}
        {!inst.defeated && (
          <button className="small ghost" onClick={() => setMarking(true)} title={t('Marchiato a Morte, Maledizione della Strega e correzioni degli effetti già risolti')}>
            {t('+ Effetto')}
          </button>
        )}
        <button className="small ghost" onClick={() => setDetails(!details)}>
          {details ? t('Meno') : t('Scheda')}
        </button>
        <TablePortraitsButton initial={`adversary:${tpl.id}`} label={t('Immagine…')} />
        {inst.defeated ? (
          <button className="small ghost right" onClick={() => updateInstance(inst.id, { defeated: false, hpMarked: Math.max(0, tpl.hp - 1) })}>
            {t('Rianima')}
          </button>
        ) : (
          <button className="small ghost right" onClick={() => updateInstance(inst.id, { defeated: true })}>
            {t('Sconfitto')}
          </button>
        )}
        <button className="small ghost" onClick={() => removeInstance(inst.id)} aria-label={t('Rimuovi')}>
          <Icon name="close" />
        </button>
      </div>
      {details && <AdversaryBlock a={tpl} onUseFear={spendFear} compact />}
      {tpl.features.length > 0 && <details><summary>{t('Usa una caratteristica · costi e Riflettori')}</summary><div className="row tight">{tpl.features.map((f, i) => <button className="small" key={i} onClick={() => onFeature ? onFeature(i) : setUsingFeature(f)}>{f.name}</button>)}</div><small className="muted">{t('Paura dei Riflettori separata dalla Paura della capacità; Stress a carico dell’avversario.')}</small></details>}
      {usingFeature && <AdversaryFeatureDialog inst={inst} feature={usingFeature} onClose={() => setUsingFeature(null)} />}
      {!inst.defeated && <button className="small ghost" onClick={() => setReacting(true)}>{t('Opportunità / Esperienze…')}</button>}
      {reacting && <CombatReactionsDialog inst={inst} onClose={() => setReacting(false)} />}
      {!inst.defeated && isTerranamancer(inst) && <button className="small ghost" onClick={() => setTerra(true)}>{t('Terranamante…')}</button>}
      {terra && <TerranamancerDialog inst={inst} onClose={() => setTerra(false)} />}
      {!inst.defeated && curseKinds(inst).length > 0 && <button className="small ghost" onClick={() => setCurse(true)}>{t('Maledizione…')}</button>}
      {curse && <CurseDialog inst={inst} onClose={() => setCurse(false)} />}
      {!onFeature && !details && tpl.features.some((f) => f.fearCost) && (
        <div className="row tight">
          {tpl.features
            .filter((f) => f.fearCost)
            .map((f) => (
              <button key={f.name} className="small fear" onClick={() => spendFear(f)} title={f.text}>
                {f.name} (−{f.fearCost})
              </button>
            ))}
        </div>
      )}
      {attacking && <AttackModal inst={inst} damage={currentDamage} pcs={pcs} onClose={() => setAttacking(false)} />}
      {marking && <MarkModal inst={inst} pcs={pcs} onClose={() => setMarking(false)} />}
    </div>
  )
}

/** Effetti di Hope & Fear sull'avversario: clic su ✕ per toglierli */
function MarkTags({ inst, pcs }: { inst: AdversaryInstance; pcs: PC[] }) {
  const fear = useStore((s) => s.fear)
  const { updateInstance, changeFear, addLog } = useStore.getState()
  const marks = marksOf(inst)
  if (marks.length === 0) return null
  return (
    <div className="row tight">
      {marks.map((m) => {
        const info = ADVERSARY_MARKS[m.kind]
        const who = pcs.find((p) => p.id === m.pcId)
        const cost = m.tier ?? 1
        const remove = () => updateInstance(inst.id, { marks: removeMark(inst, m.kind, m.pcId, m.source) })
        return (
          <span key={`${m.kind}-${m.pcId ?? ''}-${m.source ?? ''}`} className="tag danger" title={info.hint}>
            {info.name}
            {who ? t(' · {name}', { name: who.name }) : ''}
            {m.kind === 'hexed' ? t(' (−{cost})', { cost }) : ''}
            {m.kind === 'markedForDeath' && (
              <button
                className="small ghost"
                style={{ padding: '0 0.3rem' }}
                disabled={fear < cost}
                title={t('Il GM spende {cost} Paura per liberare l\'avversario', { cost })}
                onClick={() => {
                  changeFear(-cost, t('{label} si libera da Marchiato a Morte', { label: inst.label }))
                  remove()
                }}
              >
                −{t('{cost} Paura', { cost })}
              </button>
            )}
            {m.kind === 'attackPoison' && <button className="small ghost" disabled={inst.defeated || inst.stressMarked >= inst.template.stress} onClick={() => {
              const changed = rollCommandProblem(rollCommandStamp())
              if (changed) return void notify(changed, { kind: 'warning' })
              const state = useStore.getState()
              if (!state.combat) return
              const out = clearAttackPoison(state.combat, inst.id, m.pcId)
              if (!out.combat) return void notify(out.problem ?? t('Veleno non disponibile.'), { kind: 'warning' })
              useStore.setState({ combat: out.combat }); state.addLog('combat', out.note!)
            }}>{t('Libera con 1 Stress')}</button>}
            <button
              className="small ghost"
              style={{ padding: '0 0.3rem' }}
              aria-label={t('Togli {name}', { name: info.name })}
              onClick={() => {
                remove()
                addLog('combat', t('{label}: termina {name}', { label: inst.label, name: info.name }))
              }}
            >
              <Icon name="close" />
            </button>
          </span>
        )
      })}
    </div>
  )
}

function MarkModal({ inst, pcs, onClose }: { inst: AdversaryInstance; pcs: PC[]; onClose: () => void }) {
  const combat = useStore((s) => s.combat)
  const [signature] = useState(() => { const s = useStore.getState(); return JSON.stringify([s.pcs, s.combat]) })
  const persistedSignature = () => { const saved = readPersistedFields('daggerheart-gm-helper', ['pcs', 'combat']); return JSON.stringify([saved?.pcs, saved?.combat]) }
  const [savedSignature] = useState(persistedSignature)
  const [markStamp] = useState(rollCommandStamp)
  const firstKind: AdversaryMarkKind = pcs.some((p) => hasClass(p, 'assassin')) ? 'markedForDeath' : pcs.some((p) => hasClass(p, 'witch')) ? 'hexed' : 'drained'
  const [kind, setKind] = useState<AdversaryMarkKind>(firstKind)
  const [mode, setMode] = useState<'ability' | 'manual'>(ADVERSARY_MARKS[firstKind].byClass ? 'ability' : 'manual')
  const [confirmed, setConfirmed] = useState(false), [weaponHit, setWeaponHit] = useState(false)
  const [reason, setReason] = useState(''), [problem, setProblem] = useState('')
  const info = ADVERSARY_MARKS[kind]
  const candidates = info.byClass && mode === 'ability' ? pcs.filter((p) => hasClass(p, info.byClass!)) : pcs
  const [pcId, setPcId] = useState(candidates[0]?.id ?? '')
  const pc = candidates.find((p) => p.id === pcId)
  const hexes = pc && combat ? hexCount(combat.adversaries, pc.id) : 0
  const overHex = kind === 'hexed' && pc && hexes >= hexLimit(pc)

  function choose(k: AdversaryMarkKind) {
    setKind(k)
    const by = ADVERSARY_MARKS[k].byClass
    const list = by ? pcs.filter((p) => hasClass(p, by)) : pcs
    setMode(by ? 'ability' : 'manual'); setConfirmed(false); setWeaponHit(false); setProblem('')
    setPcId(by ? (list.some((p) => p.id === pcId) ? pcId : (list[0]?.id ?? '')) : '')
  }

  function apply() {
    const s = useStore.getState()
    if (!s.combat || JSON.stringify([s.pcs, s.combat]) !== signature || persistedSignature() !== savedSignature) { setProblem(t('Schede o scontro modificati: ricarica l’app e riapri il dialogo prima di applicare.')); return }
    const changed = rollCommandProblem(markStamp)
    if (changed) return setProblem(changed)
    const r = applyHfMark(s.pcs, s.combat, { enemyId: inst.id, kind, ownerId: pc?.id, mode, confirmed, weaponHitConfirmed: weaponHit, reason }, undefined, s.campaign)
    if (!r.pcs || !r.combat) { setProblem(r.problem!); return }
    useStore.setState({ pcs: r.pcs, combat: r.combat })
    s.addLog('combat', r.note!)
    onClose()
  }

  return (
    <Modal title={t('Effetto su {label}', { label: inst.label })} onClose={onClose}>
      <div className="row">
        <label>
          {t('Effetto')}
          <select value={kind} onChange={(e) => choose(e.target.value as AdversaryMarkKind)}>
            {ADVERSARY_MARK_KINDS.map((k) => (
              <option key={k} value={k}>
                {ADVERSARY_MARKS[k].name}
                {ADVERSARY_MARKS[k].byClass ? t(' ({name})', { name: classInfo(ADVERSARY_MARKS[k].byClass!).name }) : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          {info.byClass ? classInfo(info.byClass).name : t('Applicato da')}
          <select value={pcId} onChange={(e) => setPcId(e.target.value)}>
            {!info.byClass && <option value="">—</option>}
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {t('{name} (rango {tierOfLevel}', { name: p.name, tierOfLevel: tierOfLevel(p.level) })})
              </option>
            ))}
          </select>
        </label>
      </div>
      <small className="muted">{info.hint}</small>
      <label>{t('Modalità')}
        <select value={mode} onChange={(e) => { setMode(e.target.value as 'ability' | 'manual'); setConfirmed(false); setProblem('') }}>
          {info.byClass && <option value="ability">{t('Usa la capacità · paga 1 Stress')}</option>}
          <option value="manual">{t('Correzione GM · effetto già risolto')}</option>
        </select>
      </label>
      {info.byClass && candidates.length === 0 && <small className="tag warn">{t('Nessun PG {name}, anche multiclasse, nel gruppo.', { name: classInfo(info.byClass).name })}</small>}
      {mode === 'manual' ? <label>{t('Motivazione GM')}<input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></label> : <>
        <p>{t('Spesa volontaria: 1 Stress. Senza spazio disponibile l’intera applicazione viene rifiutata, senza segnare PF.')}</p>
        {kind === 'markedForDeath' && <label><input type="checkbox" checked={weaponHit} onChange={(e) => setWeaponHit(e.target.checked)} />{t('Confermo un attacco riuscito con un’arma contro questo bersaglio')}</label>}
      </>}
      {overHex && <small className="tag warn">{pc!.name}: {hexes}/{t('{hexLimit} creature sotto Maledizione. Nuove attivazioni bloccate.', { hexLimit: hexLimit(pc!) })}</small>}
      {kind === 'markedForDeath' && <small className="muted">{t('Un assassino può avere un solo bersaglio: il precedente viene liberato.')}</small>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo portata e presupposti narrativi')}{kind === 'hexed' && mode === 'ability' ? t(' · bersaglio entro Lontana') : ''}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row">
        <button className="primary" onClick={apply} disabled={!confirmed || (!!info.byClass && !pc) || (mode === 'manual' && !reason.trim()) || (mode === 'ability' && kind === 'markedForDeath' && !weaponHit)}>
          {t('Applica')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}

export function AttackModal({ inst, damage, pcs, onClose, inline = false, initialFeatureIndex = -1, onReceipt }: { inst: AdversaryInstance; damage: string; pcs: PC[]; onClose: () => void; inline?: boolean; initialFeatureIndex?: number; onReceipt?: (receipt: SavedResolution) => void }) {
  const { addLog, updateInstance } = useStore.getState()
  const [originCampaignId] = useState(() => useStore.getState().activeCampaignId)
  const fear = useStore((s) => s.fear)
  const grid = useStore((s) => !!s.settings.gridRanges)
  const tpl = inst.template
  // Hope & Fear: Prosciugato attacca col d12, Vite di Mezzanotte dà svantaggio, Incatenato toglie 1 PF
  const drained = hasMark(inst, 'drained')
  const poisoned = hasMark(inst, 'attackPoison')
  const chained = hasMark(inst, 'chained')
  // Tracciato della Rovina, rango 3: gli avversari hanno Cuore Oscuro
  const darkHearted = useStore((s) => doomActive(s.campaign.trackers, 'doom-3'))
  const [targetId, setTargetId] = useState(inline ? '' : pcs[0]?.id ?? '')
  const [adv, setAdv] = useState<-1 | 0 | 1>(poisoned ? -1 : 0)
  const [dmgNotes, setDmgNotes] = useState<string[]>([])
  const [expIndex, setExpIndex] = useState<number>(-1)
  const [roll, setRoll] = useState<D20Result | null>(null)
  const [hitLine, setHitLine] = useState('')
  const [dmgRoll, setDmgRoll] = useState<DamageRoll | null>(null)
  const [applyTo, setApplyTo] = useState<PC | null>(null)
  const [additionalTargets, setAdditionalTargets] = useState<string[]>([])
  const [confirmedTargets, setConfirmedTargets] = useState(false)
  const [groupIds, setGroupIds] = useState<string[] | null>(null)
  const [damageExpr, setDamageExpr] = useState(damage)
  const [featureIndex, setFeatureIndex] = useState(initialFeatureIndex)
  const [featureStress, setFeatureStress] = useState(tpl.features[initialFeatureIndex]?.stressCost ?? 0), [featureFear, setFeatureFear] = useState(tpl.features[initialFeatureIndex]?.fearCost ?? 0)
  const [confirmedCosts, setConfirmedCosts] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')
  const [tableDie, setTableDie] = useState<number | ''>(''), [secondDie, setSecondDie] = useState<number | ''>('')
  const [tableMode, setTableMode] = useState(false), [darkHeartSelected, setDarkHeartSelected] = useState(false)
  const [shadowBlight, setShadowBlight] = useState(false)
  const umbra = useStore((s) => umbraHatredAvailable(s.campaign))
  const [umbraTouched, setUmbraTouched] = useState(false)
  const [swatBugs, setSwatBugs] = useState(false)
  const [problem, setProblem] = useState('')
  const [manualEnemyDamage, setManualEnemyDamage] = useState<number | ''>('')
  const [dissolvedSummons, setDissolvedSummons] = useState<{ id: string; name: string }[]>([])
  const [resolvedTargets, setResolvedTargets] = useState<{ id: string; name: string; evasion: number; hit: boolean }[]>([])
  const [appliedTargets, setAppliedTargets] = useState<string[]>([])
  const [resolvedDamage, setResolvedDamage] = useState(damage)
  const [resolvedType, setResolvedType] = useState<'phy' | 'mag'>(tpl.damageType === 'mag' ? 'mag' : 'phy')
  const [damageType, setDamageType] = useState<'phy' | 'mag'>(tpl.damageType === 'mag' ? 'mag' : 'phy')
  const [focusDefenses, setFocusDefenses] = useState<Record<string, boolean>>({})
  const [scorpionDefenses, setScorpionDefenses] = useState<Record<string, boolean>>({})
  const [companionEngaged, setCompanionEngaged] = useState<string[]>([])
  const [melee, setMelee] = useState(tpl.range === 'Melee')
  const [ignoreDefensiveStress, setIgnoreDefensiveStress] = useState(false)
  const [colossusOccupantTargets, setColossusOccupantTargets] = useState(false)
  const [defenseContext, setDefenseContext] = useState<AttackDefenseContext | null>(null)
  const [defending, setDefending] = useState(false)
  const combat = useStore((s) => s.combat)
  const groupCandidates = combat?.adversaries.filter((a) => a.template.id === tpl.id && !a.defeated && a.id !== inst.id) ?? []
  const summons = summonAttackTargets(pcs)
  const selectedFeature = tpl.features[featureIndex]
  const target = pcs.find((p) => p.id === targetId)
  const targetConditions = target ? conditionsOf(target) : []
  const autoAdv = targetConditions.includes('vulnerable') ? 1 : targetConditions.includes('hidden') || target && shadowCloudCloaked(target, combat, inst.id) ? -1 : 0
  const chosenTargets = [...new Set([targetId, ...additionalTargets])]
  const targetingOccupant = !!combat && chosenTargets.some((id) => colossusOccupant(combat, inst.id, id))
  const defensiveTargets = melee ? pcs.filter((p) => chosenTargets.includes(p.id) && defensiveStanceAvailable(p)) : []
  const defensiveSingle = chosenTargets.length === 1 && defensiveTargets.length === 1
  const canIgnoreDefensive = defensiveSingle && (groupIds?.length ?? 0) === 0
  const payingDefensive = canIgnoreDefensive && ignoreDefensiveStress
  // stesso calcolo della regola: Invocazione Straziante aggiunge uno svantaggio
  const harrowed = hfEnemyAttackDisadvantage(inst)
  const effectiveAdvantage = Math.max(-1, (defensiveSingle && target ? defensiveAttackAdvantage(target, adv, melee, payingDefensive) : adv) - harrowed) as -1 | 0 | 1
  const activationPreview = inline && combat ? resolveAdversaryAction(combat, fear, inst.id, {
    mode: selectedFeature?.kind === 'Reaction' ? 'reaction' : 'action',
    fear: featureFear + Number(expIndex >= 0) + Number(darkHeartSelected),
    stress: featureStress + Number(payingDefensive), featureName: selectedFeature?.name,
    confirmed: confirmedTargets, overrideReason,
    groupIds: groupIds ? [inst.id, ...groupIds] : undefined,
  }) : undefined

  function attack() {
    const state = useStore.getState()
    if (!state.combat) return setProblem(t('Scontro non più disponibile.'))
    if (inline) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setProblem(changed)
      if (roll) return
    }
    if (umbraTouched && !umbraHatredAvailable(state.campaign)) return setProblem(t('Toccato dall’Umbra richiede il modello L’Era di Umbra attivo.'))
    if (melee || umbraTouched || colossusOf(state.combat, inst.id)) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setProblem(changed)
    }
    if (selectedFeature && !confirmedCosts) return setProblem(t('Conferma i costi della caratteristica, distinti dalle conseguenze del colpo.'))
    const targets = [...new Set([targetId, ...additionalTargets])]
    const focused = Object.fromEntries(Object.entries(focusDefenses).filter(([id]) => targets.includes(id) && state.pcs.some((p) => p.id === id && focusDefenseAvailable(p, inst.id))))
    const scorpion = Object.fromEntries(Object.entries(scorpionDefenses).filter(([id]) => targets.includes(id)))
    const engaged = companionEngaged.filter((id) => targets.includes(id) && state.pcs.some((p) => p.id === id && companionDefenseAvailable(p)))
    const result = prepareAdversaryAttack(state.combat, state.pcs, state.fear, inst.id, { mode: selectedFeature?.kind === 'Reaction' ? 'reaction' : 'action', targets, advantage: adv, experienceIndex: expIndex, damage: damageExpr, confirmedTargets, focusDefenses: focused, scorpionDefenses: scorpion, companionEngagedTargets: engaged, shadowBlight, umbraTouched, swatBugs, melee, ignoreDefensiveStress: payingDefensive, colossusOccupantTargets, fear: featureFear + Number(darkHeartSelected), stress: featureStress, featureName: selectedFeature?.name, groupIds: groupIds ? [inst.id, ...groupIds] : undefined, confirmed: confirmedTargets, overrideReason, ...(tableMode ? { tableRolls: effectiveAdvantage === 0 ? [Number(tableDie)] : [Number(tableDie), Number(secondDie)] } : {}) })
    if (!result.combat || result.fear === undefined || !result.targets) return setProblem(result.problem ?? t('Attacco non disponibile.'))
    setDissolvedSummons(result.dissolvedSummons ?? [])
    if (!result.roll || !result.damage) {
      if (!result.dissolvedSummons?.length) return setProblem(result.problem ?? t('Attacco non disponibile.'))
      useStore.setState({ combat: result.combat, fear: result.fear, ...(result.pcs ? { pcs: result.pcs } : {}) })
      addLog('combat', result.note ?? t('Famiglio dissolto al bersagliamento.'))
      setProblem(''); setRoll(null); setDefenseContext(null); setResolvedTargets([]); setDmgRoll(null); setHitLine(''); setDarkHeartSelected(false)
      return
    }
    const r = result.roll
    useStore.setState({ combat: result.combat, fear: result.fear, ...(result.pcs ? { pcs: result.pcs } : {}) })
    addLog('combat', t('{note} · attacco condiviso {total}: {v}', { note: result.note, total: r.total, v: result.targets.map((p) => `${p.name} ${p.hit ? 'colpito' : 'mancato'}`).join(', ') }), { fear: -(result.spent ?? 0) })
    setProblem(''); setResolvedTargets(result.targets); setAppliedTargets([]); setResolvedDamage(result.damage); setResolvedType(damageType); setDarkHeartSelected(false)
    setDefenseContext({ id: uid('enemy-attack'), combatId: result.combat.id, enemyId: inst.id, roll: r, targets: result.targets, damageExpr: result.damage, damageInst: inst, ...(groupIds ? { groupDamage: [inst.id, ...groupIds].map((id) => ({ instance: state.combat!.adversaries.find((a) => a.id === id)!, amount: Number(result.damage) / (result.count ?? 1) })) } : {}), advantage: result.effectiveAdvantage ?? adv, attackSides: drained ? 12 : 20, attackDice: tpl.atkDice, focusDefenses: focused, scorpionDefenses: result.scorpionDefenses, companionEngagedTargets: engaged, meleeTargets: melee ? targets : [], appliedIds: [], shadowBlight, umbraTouched })
    setRoll(r)
    setHitLine(result.targets.map((p) => describeHit(r.crit ? 'crit' : p.hit ? 'hit' : 'miss', inst.label, p.name)).join(' · '))
    setDmgRoll(null)
    addLog('combat', t('{label} attacca {name}{drained}{umbraTouched}: {total}{target} — {crit}', { label: inst.label, name: target?.name ?? '', drained: drained ? t(' (d12, Prosciugato)') : '', umbraTouched: umbraTouched ? t(' (Toccato dall’Umbra: critico 19–20)') : '', total: r.total, target: target ? t(' vs Evasione {pcEvasion}', { pcEvasion: pcEvasion(target) }) : '', crit: r.crit ? 'CRITICO' : r.success ? 'colpisce' : 'manca' }))
    if (drained && r.success === false) {
      updateInstance(inst.id, { marks: removeMark(inst, 'drained') })
      addLog('combat', t('{label} fallisce e non è più Prosciugato', { label: inst.label }))
    }
  }

  function rollDmg() {
    if (!defenseContext) return
    if (inline && (dmgRoll || appliedTargets.length)) return
    if (manualEnemyDamage !== '' && (!Number.isSafeInteger(manualEnemyDamage) || manualEnemyDamage < 0)) return setProblem(t('Danno non valido.'))
    if (manualEnemyDamage !== '') {
      const damage: DamageRoll = { expr: resolvedDamage, total: manualEnemyDamage, rolls: [], modifier: manualEnemyDamage, bonusFromCrit: 0 }
      setDmgRoll(damage)
      setDefenseContext((context) => context ? { ...context, damage } : context)
      addLog('combat', t('{name}: danno totale dichiarato {amount}', { name: inst.label, amount: damage.total }))
      return
    }
    const rolled = rollAdversaryAttackDamage(defenseContext)
    if (!rolled) return setDmgRoll(null)
    setDmgRoll(rolled.damage)
    setDmgNotes(rolled.notes)
    setDefenseContext((c) => c ? { ...c, damage: rolled.damage, damageNotes: rolled.notes } : c)
    addLog('combat', t('{label} infligge {total} danni condivisi ({resolvedDamage}{crit}{v})', { label: inst.label, total: rolled.damage.total, resolvedDamage, crit: roll?.crit ? t(', critico') : '', v: rolled.notes.length ? `; ${rolled.notes.join(', ')}` : '' }))
    if (hasMark(inst, 'weakened')) updateInstance(inst.id, { marks: marksOf(inst).filter((m) => m.kind !== 'weakened') })
  }

  function damageSummon(targetId: string) {
    const state = useStore.getState()
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return setProblem(changed)
    if (!state.combat || !defenseContext || state.combat.id !== defenseContext.combatId || !dmgRoll || !defenseContext.targets.some((tpl) => tpl.id === targetId && tpl.hit) || appliedTargets.includes(targetId)) return setProblem(t('Danno non più disponibile per questa evocazione.'))
    const problem = runDomainAction((s) => !s.combat || s.combat.id !== defenseContext.combatId ? { problem: t('Scontro non più disponibile.') } : resolveSummonDamage(s.pcs, s.combat, targetId, dmgRoll.total, defenseContext.id))
    if (problem) return setProblem(problem)
    setAppliedTargets((ids) => [...ids, targetId]); setDefenseContext((c) => c ? { ...c, appliedIds: [...c.appliedIds, targetId] } : c)
    setProblem('')
  }

  function defend(request: AttackDefenseRequest): string | null {
    const state = useStore.getState()
    if (!state.combat || !defenseContext) return t('Attacco non più disponibile.')
    const result = resolveAttackDefense(state.pcs, state.combat, defenseContext, request, undefined, state.campaign)
    if (!result.pcs || !result.combat || !result.context) return result.problem ?? t('Reazione non disponibile.')
    const context = result.context
    const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'combat', text: result.note! }
    useStore.setState({ pcs: result.pcs, combat: result.combat, log: [entry, ...state.log].slice(0, LOG_LIMIT) })
    setDefenseContext(context); setRoll(context.roll); setResolvedTargets(context.targets); setDmgRoll(context.damage ?? null); setDmgNotes(context.damageNotes ?? [])
    setHitLine(context.targets.map((p) => describeHit(context.roll.crit ? 'crit' : p.hit ? 'hit' : 'miss', inst.label, p.name)).join(' · '))
    return null
  }

  useEffect(() => {
    if (!roll || !defenseContext || !onReceipt) return
    onReceipt({
      resolutionKind: 'enemy-roll', eventId: defenseContext.id,
      campaignId: originCampaignId, combatId: defenseContext.combatId, actorId: inst.id,
      total: roll.total, outcome: hitLine, formula: resolvedDamage,
      damage: dmgRoll?.total, damageType: resolvedType, melee,
      hit: resolvedTargets.some((target) => target.hit),
      special: !!defenseContext.groupDamage || !!shadowBlight || !!umbraTouched || !!defenseContext.damageByTarget,
      applied: appliedTargets.length === resolvedTargets.filter((target) => target.hit).length,
      enemyTargets: resolvedTargets,
    })
  }, [roll, defenseContext, originCampaignId, inst.id, hitLine, resolvedDamage, dmgRoll, resolvedType, melee, resolvedTargets, shadowBlight, umbraTouched, appliedTargets, onReceipt])
  return (
    <ResolutionSurface inline={inline} title={t('{label} attacca', { label: inst.label })} onClose={onClose}>
      <fieldset disabled={inline && !!roll} className="table-preparation">
      <div className="row">
        <label>
          {t('Bersaglio')}
          <select aria-label={t('Bersaglio')} value={targetId} onChange={(e) => { setTargetId(e.target.value); setIgnoreDefensiveStress(false) }}>
            {inline && <option value="">{t('Scegli un bersaglio')}</option>}
            {pcs.map((p) => (
              <option key={p.id} value={p.id}>
                {t('{name} (Evasione {pcEvasion}', { name: p.name, pcEvasion: pcEvasion(p) })})
              </option>
            ))}
            {summons.map((s) => <option key={s.id} value={s.id}>{s.name}{s.evasion === undefined ? t(' (si dissolve al bersagliamento)') : t(' (Evasione {evasion})', { evasion: s.evasion })}</option>)}
          </select>
        </label>
        {tpl.experiences.length > 0 && (
          <label title={t('Costa 1 Paura')}>
            {t('Esperienza')}
            <select value={expIndex} onChange={(e) => setExpIndex(parseInt(e.target.value, 10))}>
              <option value={-1}>—</option>
              {tpl.experiences.map((x, i) => (
                <option key={i} value={i}>
                  {x.name} +{t('{bonus} (1 Paura)', { bonus: x.bonus })}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {summons.length > 0 && <p className="muted">{t('Costrutto: Evasione del proprietario; qualsiasi danno positivo lo dissolve. Famiglio Naturale: si dissolve appena bersagliato. Lo Spirito di Mezzanotte non ha statistiche difensive: eventuali interazioni restano narrative, senza dissoluzione automatica.')}</p>}
      {pcs.some((p) => [targetId, ...additionalTargets].includes(p.id) && (focusDefenseAvailable(p, inst.id) || companionDefenseAvailable(p))) && <details><summary>{t('Difese condizionali del Ranger')}</summary><div className="stack tight">{pcs.filter((p) => [targetId, ...additionalTargets].includes(p.id)).map((p) => <div key={p.id}>
        {focusDefenseAvailable(p, inst.id) && <label className="row"><input type="checkbox" checked={focusDefenses[p.id] ?? p.coreRules === 'automatic'} onChange={(e) => setFocusDefenses({ ...focusDefenses, [p.id]: e.target.checked })} />{t('{name}: Predatore Furtivo +2 contro il Focus (in manuale, verifica che non sia già incluso)', { name: p.name })}</label>}
        {companionDefenseAvailable(p) && <label className="row"><input type="checkbox" checked={companionEngaged.includes(p.id)} onChange={(e) => setCompanionEngaged(e.target.checked ? [...companionEngaged, p.id] : companionEngaged.filter((id) => id !== p.id))} />{t('{name}: confermo compagno in Mischia con l’attaccante, +2 Evasione', { name: p.name })}</label>}
      </div>)}</div></details>}
      {pcs.some((p) => [targetId, ...additionalTargets].includes(p.id) && scorpionDefenseAvailable(p, inst)) && <details><summary>{t('Posa dello Scorpione · Evasione condizionale')}</summary><div className="stack tight">{pcs.filter((p) => [targetId, ...additionalTargets].includes(p.id) && scorpionDefenseAvailable(p, inst)).map((p) => <label className="row" key={p.id}><input type="checkbox" checked={scorpionDefenses[p.id] ?? p.coreRules === 'automatic'} onChange={(e) => setScorpionDefenses({ ...scorpionDefenses, [p.id]: e.target.checked })} />{t('{name}: Posa dello Scorpione +2 contro l’attaccante Marchiato a Morte (in manuale, verifica che non sia già incluso)', { name: p.name })}</label>)}</div></details>}
      <label className="row"><input type="checkbox" checked={melee} onChange={(e) => { setMelee(e.target.checked); setIgnoreDefensiveStress(false) }} />{t('L’attacco è in Mischia con i bersagli scelti')}</label>
      {defensiveSingle && <div className="callout stack tight"><b>{t('Posa Difensiva · {name}', { name: target?.name })}</b><p>{t('L’attacco in Mischia ha svantaggio. L’attaccante può segnare 1 Stress per ignorarlo; il costo si somma a quelli della caratteristica.')}</p><label className="row"><input type="checkbox" disabled={!canIgnoreDefensive} checked={payingDefensive} onChange={(e) => setIgnoreDefensiveStress(e.target.checked)} />{t('L’attaccante segna 1 Stress per ignorare Difensiva')}</label>{!canIgnoreDefensive && <small>{t('Attacco in Massa: per ignorare Difensiva ogni attaccante deve segnare Stress. Risolvi questa scelta al tavolo.')}</small>}<small>{t('Modificatore effettivo:')}{' '}{effectiveAdvantage === -1 ? t('svantaggio') : effectiveAdvantage === 1 ? t('vantaggio') : t('normale')}. {payingDefensive ? t('1 Stress dell’attaccante, pagato insieme al tiro.') : t('Nessun costo aggiuntivo.')}</small></div>}
      {defensiveTargets.length > 0 && chosenTargets.length > 1 && <p role="alert">{t('Difensiva richiede una risoluzione assistita per bersagli multipli: risolvi i tiri al tavolo.')}</p>}
      {targetingOccupant && <div className="callout stack tight"><b>{t('Bersaglio sul segmento attaccante')}</b><small>{t('L’attacco base non può sceglierlo. Seleziona una caratteristica e verifica che il suo testo consenta espressamente questo bersaglio.')}</small><label><input type="checkbox" disabled={!selectedFeature} checked={!!selectedFeature && colossusOccupantTargets} onChange={(e) => setColossusOccupantTargets(e.target.checked)} />{t('Il testo della caratteristica permette di colpire chi occupa il segmento')}</label></div>}
      <details><summary>{t('Bersagli multipli o Attacco in Massa')}</summary><div className="stack tight">
        <small>{t('Solo se una caratteristica o il GM lo permette. Un tiro attacco, un tiro danni; ciascuna Evasione viene confrontata separatamente.')}</small>
        {[...pcs, ...summons].filter((p) => p.id !== targetId).map((p) => <label className="row" key={p.id}><input type="checkbox" checked={additionalTargets.includes(p.id)} onChange={(e) => { setAdditionalTargets(e.target.checked ? [...additionalTargets, p.id] : additionalTargets.filter((id) => id !== p.id)); setIgnoreDefensiveStress(false) }} />{t('Colpisci anche {name}', { name: p.name })}</label>)}
        {tpl.type === 'Minion' && <><label className="row"><input type="checkbox" checked={groupIds !== null} onChange={(e) => setGroupIds(e.target.checked ? [] : null)} />{t('Attacco in Massa · 1 Paura aggiuntiva')}</label>{groupIds !== null && groupCandidates.map((a) => <label className="row" key={a.id}><input type="checkbox" checked={groupIds.includes(a.id)} onChange={(e) => setGroupIds(e.target.checked ? [...groupIds, a.id] : groupIds.filter((id) => id !== a.id))} />{a.label} · {activationCount(a)}/{t('{activationLimit} attivazioni', { activationLimit: activationLimit(a) })}</label>)}</>}
        <label className="row"><input type="checkbox" checked={confirmedTargets} onChange={(e) => setConfirmedTargets(e.target.checked)} />{t('Confermo bersagli, gregari e portata della caratteristica')}</label>
      </div></details>
      <details><summary>{t('Caratteristica, costi e danni')}</summary><div className="stack tight"><label>{t('Caratteristica dell’attacco')}<select value={featureIndex} onChange={(e) => { const i = +e.target.value, feature = tpl.features[i]; setFeatureIndex(i); setFeatureFear(feature?.fearCost ?? 0); setFeatureStress(feature?.stressCost ?? 0); setConfirmedCosts(false); setColossusOccupantTargets(false) }}><option value={-1}>{t('Attacco base')}</option>{tpl.features.map((f, i) => f.kind !== 'Passive' && <option key={i} value={i}>{f.name} · {f.kind === 'Reaction' ? t('Reazione') : t('Azione')}</option>)}</select></label>
      {selectedFeature && <p>{selectedFeature.text}</p>}
      {!!combat && colossusHas(combat, inst.id, SWAT_BUGS) && <label className="row"><input type="checkbox" checked={swatBugs} onChange={(e) => setSwatBugs(e.target.checked)} />{t('Schiacciare gli Insetti: reazione contro un attaccante volante entro Lontana, +1d20 al danno se colpisce')}</label>}
      {umbra && <><label className="row"><input type="checkbox" checked={umbraTouched} onChange={(e) => setUmbraTouched(e.target.checked)} />{t('Confermo attaccante Toccato dall’Umbra · critico 19–20')}</label><small>{t('La Forza dell’Odio: descrivi la deformazione dell’avversario. Conta il dado tenuto, non ATT o dadi aggiuntivi; Prosciugato usa un d12. Il tiro e i suoi rilanci conservano questa conferma anche se cambi la scelta dopo il tiro.')}</small></>}
      <label className="row"><input type="checkbox" checked={shadowBlight} onChange={(e) => setShadowBlight(e.target.checked)} />{t('Confermo Piagato dall’Ombra e contesto piagato · critico 18–20')}</label>
      <small>{t('Solo se la creatura possiede la caratteristica ed è in una regione piagata o presso una potente fonte della maledizione. Conta il dado tenuto, non il totale; Prosciugato non può raggiungere 18 col d12. Il risultato già tirato conserva il proprio contesto anche se cambi questa scelta.')}</small>
      <div className="row"><label>{t('Danni dell’attacco')}<input value={damageExpr} onChange={(e) => setDamageExpr(e.target.value)} /></label><label>{t('Tipo di danno dell’attacco')}<select value={damageType} onChange={(e) => setDamageType(e.target.value as 'phy' | 'mag')}><option value="phy">{t('Fisico')}</option><option value="mag">{t('Magico')}</option></select></label><label>{t('Paura aggiuntiva')}<input type="number" min={0} value={featureFear} onChange={(e) => setFeatureFear(+e.target.value)} /></label><label>{t('Stress dell’avversario')}<input type="number" min={0} value={featureStress} onChange={(e) => setFeatureStress(+e.target.value)} /></label></div>
      {combat?.damageBoost ? <small>{t('Preparazione dello scontro: +{damageBoost} danni per avversario, inclusi nel risultato (per ogni gregario nel gruppo).', { damageBoost: combat.damageBoost })}</small> : null}
      <label className="row"><input type="checkbox" checked={confirmedCosts} onChange={(e) => setConfirmedCosts(e.target.checked)} />{t('Confermo i costi di attivazione della caratteristica')}</label>
      <label>{t('Eccezione GM al limite di attivazione · motivazione')}<input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder={t('Lascia vuoto per applicare il limite normale')} /></label>
      </div></details>
      <div className="row tight">
        <button className={adv === -1 ? 'active' : ''} onClick={() => setAdv(-1)}>
          {t('Svantaggio')}
        </button>
        <button className={adv === 0 ? 'active' : ''} onClick={() => setAdv(0)}>
          {t('Normale')}
        </button>
        <button className={adv === 1 ? 'active' : ''} onClick={() => setAdv(1)}>
          {t('Vantaggio')}
        </button>
        {darkHearted && (
          <button
            className="fear"
            disabled={fear < 1 || darkHeartSelected}
            title={t('Tracciato della Rovina: spendi 1 Paura per dare vantaggio al prossimo tiro dell\'avversario')}
            onClick={() => {
              setDarkHeartSelected(true)
              setAdv(1)
            }}
          >
            {t('Cuore Oscuro (−1 Paura)')}
          </button>
        )}
        {autoAdv !== 0 && adv !== autoAdv && (
          <small className="muted">
            {target?.name} è {autoAdv > 0 ? t('Vulnerabile (vantaggio)') : t('Nascosto (svantaggio)')}
          </small>
        )}
      </div>
      <small className="muted">
        {attackLabel(tpl)} · {tpl.attackName} ({rangeWithGrid(rangeLabel(tpl.range), tpl.range, grid)}) · {damage}
      </small>
      <label className="row"><input type="checkbox" checked={tableMode} onChange={(e) => setTableMode(e.target.checked)} />{t('Dado attacco tirato al tavolo')}</label>
      {tableMode && <div className="row"><label>{t('Dado attacco')}<input type="number" min={1} max={drained ? 12 : 20} value={tableDie} onChange={(e) => setTableDie(e.target.value ? +e.target.value : '')} /></label>{effectiveAdvantage !== 0 && <label>{t('Secondo dado attacco')}<input type="number" min={1} max={drained ? 12 : 20} value={secondDie} onChange={(e) => setSecondDie(e.target.value ? +e.target.value : '')} /></label>}</div>}
      {problem && <p role="alert">{problem}</p>}
      {(drained || poisoned || chained || !!harrowed) && (
        <small className="tag warn">
          {[drained && t('Prosciugato: tira un d12'), poisoned && t('Viticcio della Mezzanotte: svantaggio'), chained && t('Incatenato: il bersaglio segna 1 PF in meno'), harrowed && t('Invocazione Straziante: svantaggio, 1 Stress se fallisce')].filter(Boolean).join(' · ')}
        </small>
      )}
      <button className="primary" onClick={attack} disabled={inline && (!targetId || !!roll)}>
        {t('Tira attacco (d')}{drained ? 12 : 20})
      </button>
      {inline && <p role="status">{activationPreview?.problem ?? activationPreview?.note}</p>}
      {inline && isSlow(inst) && !inst.slowReady && <button onClick={() => {
        const result = commitAdversaryAction(inst.id, { mode: 'spotlight' })
        if (result.problem) setProblem(result.problem)
      }}>{t('Riflettori')}</button>}
      </fieldset>
      {roll && <D20View r={roll} />}
      {dissolvedSummons.map((s) => <p role="status" key={s.id}>{t('{name}: dissolto al bersagliamento, anche senza danni.', { name: s.name })}</p>)}
      {resolvedTargets.length > 0 && <ul>{resolvedTargets.map((p) => <li key={p.id}>{p.name}: {p.hit ? t('colpito') : t('mancato')}{' '}{t('· Evasione {evasion}', { evasion: p.evasion })}{defenseContext?.attackPenalties?.[p.id] ? t(' · Velo: {total} − {attackPenalties} = {n}', { total: defenseContext.roll.total, attackPenalties: defenseContext.attackPenalties[p.id], n: defenseContext.roll.total - defenseContext.attackPenalties[p.id] }) : ''}</li>)}</ul>}
      {defenseContext && availableAttackDefenses(pcs, defenseContext).some((c) => !combat?.resolvedEventIds?.includes(`defense:${defenseContext.id}:${c.ownerId}:${c.kind}`)) && <button onClick={() => setDefending(true)}>{t('Reazioni al tiro · difese e rilanci…')}</button>}
      {defending && defenseContext && <AttackDefenseDialog context={defenseContext} onUse={defend} onClose={() => setDefending(false)} />}
      {roll && hitLine && <p className="generated">{hitLine}</p>}
      {inline && !!roll && resolvedTargets.some((target) => target.hit) && !dmgRoll && <label>{t('Danno totale già tirato al tavolo')}<input aria-label={t('Danno totale già tirato al tavolo')} type="number" min={0} value={manualEnemyDamage} onChange={(event) => setManualEnemyDamage(event.target.value === '' ? '' : Number(event.target.value))} /><small>{t('Inserisci il totale completo, inclusi critico e bonus confermati. Nessun dado aggiuntivo viene lanciato.')}</small></label>}
      {(inline ? resolvedTargets.some((target) => target.hit) : roll?.success) && (
        <button onClick={rollDmg} disabled={appliedTargets.length > 0 || inline && !!dmgRoll}>
          {manualEnemyDamage === '' ? t('Tira danni {resolvedDamage}', { resolvedDamage }) : t('Registra danni {amount}', { amount: manualEnemyDamage })}
          {roll?.crit ? t(' (critico: massimo + tiro)') : ''}
        </button>
      )}
      {dmgRoll && (
        <div className="dice-result">
          <div className="total">{dmgRoll.total}</div>
          <small className="muted">
            {dmgRoll.rolls.join(' + ')}
            {dmgRoll.bonusFromCrit ? t(' + {bonusFromCrit} (crit)', { bonusFromCrit: dmgRoll.bonusFromCrit }) : ''}
            {dmgRoll.modifier ? ` ${dmgRoll.modifier > 0 ? '+' : ''}${dmgRoll.modifier}` : ''}
            {dmgNotes.length ? t(' · {join}', { join: dmgNotes.join(', ') }) : ''}
          </small>
        </div>
      )}
      {dmgRoll && resolvedTargets.filter((p) => p.hit).map((p) => <button className="primary" key={p.id} disabled={appliedTargets.includes(p.id)} onClick={() => pcs.some((pc) => pc.id === p.id) ? setApplyTo(pcs.find((pc) => pc.id === p.id)!) : damageSummon(p.id)}>{appliedTargets.includes(p.id) ? t('Applicato a {name}', { name: p.name }) : t('Applica a {name}', { name: p.name })}</button>)}
      {applyTo && (
        <PcDamageModal
          inline={inline}
          attackEventId={inline && defenseContext ? `${defenseContext.id}:${applyTo.id}` : undefined}
          pc={pcs.find((p) => p.id === applyTo.id) ?? applyTo}
          initialAmount={defenseContext?.damageByTarget?.[applyTo.id]?.total ?? dmgRoll?.total}
          initialDamageType={resolvedType}
          attackHit
            attackEnemyId={inst.id}
            attackMelee={!!defenseContext?.meleeTargets.includes(applyTo.id)}
            attackDreadWithering={defenseContext ? dreadWitheringReceipt(defenseContext) : undefined}
          onApplied={() => { setAppliedTargets([...appliedTargets, applyTo.id]); setDefenseContext((c) => c ? { ...c, appliedIds: [...c.appliedIds, applyTo.id] } : c) }}
          source={inst.label}
          onClose={() => {
            setApplyTo(null)
          }}
        />
      )}
    </ResolutionSurface>
  )
}
