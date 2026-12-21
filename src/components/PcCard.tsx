import { useEffect, useState } from 'react'
import { clearNauseaOnHp } from '../rules/terranamancer.ts'
import { domainLabel } from '../rules/constants.ts'
import { resolveDamage, SEVERITY_LABEL, type Resistance } from '../rules/damage.ts'
import { pcStats, weaponAttack } from '../rules/equipment.ts'
import { armorAllowsReduction } from '../rules/armorProperties.ts'
import { hasBeastFeature } from '../rules/beastformFeatures.ts'
import { recordHfIncomingDamage } from '../rules/witchWarlock.ts'
import { endEyeOfStorm, fireproof } from '../rules/hfHeritage.ts'
import { hfOf, pcTrackerValue } from '../rules/hopeFear.ts'
import { hopeMax, PERSIST_KEY, useStore } from '../store/useStore.ts'
import { readPersistedFields } from '../store/layeredStorage.ts'
import type { PC, PcDomainCard, Weapon } from '../types.ts'
import { rangeLabel, signed } from '../utils.ts'
import { rangeWithGrid } from '../rules/variants.ts'
import { ConditionTags, Modal, Track } from './common.tsx'
import { ExpansionQuick } from './pc/ExpansionPanel.tsx'
import { ClassQuick } from './pc/ClassQuick.tsx'
import { EffectsPanel } from './pc/EffectsPanel.tsx'
import { conditionsOf } from '../rules/effects.ts'
import { isUnstoppable, selectedPrayerValue, type PrayerSelection } from '../rules/classState.ts'
import { PrayerPicker } from './pc/CoreClassQuick.tsx'
import { notifyUndoable } from './ui/undoActions.ts'
import { rollCommandProblem, rollCommandStamp } from '../store/rollCommandGuard.ts'
import { SUBCLASS_STAGE_LABEL, subclassStage } from '../rules/leveling.ts'
import { classInfo } from '../rules/classes.ts'
import { atmosphereDeathMove } from '../audio/director.ts'
import { planIncomingDamage, resolveIncomingDamage, type DamageProtection, type IncomingDamageRequest } from '../rules/incomingDamage.ts'
import { DamageProtectionControls } from './DamageProtectionControls.tsx'
import { uid } from '../store/core.ts'
import { resolveWitheringDamage, type WitheringRequest } from '../rules/withering.ts'
import { resolveWitheringBody } from '../rules/witheringBody.ts'
import { WitheringControls } from './pc/WitheringControls.tsx'
import { withTrackerUndo } from '../store/undo.ts'
import { umbraCorruptionOutcome } from '../rules/umbraCorruption.ts'
import { coreCardEvent } from '../rules/coreCardActions.ts'
import { expireTemporaryConsumables } from '../rules/temporaryConsumables.ts'
import { applyHfArmor, hfArmorProperty } from '../rules/hfEquipment.ts'
import { runDomainAction } from '../store/domainActions.ts'
import { Icon } from './ui/Icon.tsx'
import { isGameIconName, domainIconName } from './ui/gameGlyphs.ts'
import { cardTypeLabel, classLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'
import { ResolutionSurface } from '../features/table/components/ResolutionSurface.tsx'

export function PcQuickCard({ pc, compact, onDeathMove, onAttack, onAbilities }: { pc: PC; compact?: boolean; onDeathMove?: (pc: PC) => void; onAttack?: (weaponSlot: 'primary' | 'secondary' | 'beastform') => void; onAbilities?: (cardId?: string) => void }) {
  const { markPc, togglePcCondition, updatePc } = useStore.getState()
  const [damageOpen, setDamageOpen] = useState(false)
  const [deathOpen, setDeathOpen] = useState(false)
  const [cardOpen, setCardOpen] = useState<string | null>(null)
  const stats = pcStats(pc)
  const th = { major: stats.major, severe: stats.severe }
  const dying = pc.hpMarked >= pc.hpMax && !pc.dead
  const weapons = [pc.primaryWeapon, pc.secondaryWeapon].filter((w): w is Weapon => !!w)
  const grid = useStore((s) => !!s.settings.gridRanges)
  const hopeForFear = useStore((s) => !!s.settings.hopeForFear)
  const corruption = useStore((s) => umbraCorruptionOutcome(pc, s.campaign))
  const loadout = pc.domainCards.filter((d) => d.inLoadout)
  const classIcon = `class-${pc.classId}`
  const openCard = loadout.find((d) => d.id === cardOpen)
  const pcTrackers = useStore((s) => s.campaign.trackers).filter((tracker) => tracker.perPc)
  const setCampaign = useStore((s) => s.setCampaign)
  const setToken = (id: string, value: number) => {
    const trackers = useStore.getState().campaign.trackers
    setCampaign({
      trackers: trackers.map((tracker) => (tracker.id === id ? { ...tracker, pcValues: { ...tracker.pcValues, [pc.id]: Math.max(tracker.min, tracker.max === null ? value : Math.min(tracker.max, value)) } } : tracker)),
    })
  }

  return (
    <div className={`card pc-quick-card ${pc.dead ? 'defeated' : ''}`}>
      {onAttack && <div className="row tight">{pc.beastform ? <button onClick={() => onAttack('beastform')}>{t('Attacca')} · {pc.beastform.name}</button> : <>{pc.primaryWeapon && <button onClick={() => onAttack('primary')}>{t('Attacca')} · {pc.primaryWeapon.name}</button>}{pc.secondaryWeapon && <button onClick={() => onAttack('secondary')}>{t('Attacca')} · {pc.secondaryWeapon.name}</button>}</>}</div>}
      <div className="card-title">
        <span className="pc-class-seal"><Icon name={isGameIconName(classIcon) ? classIcon : 'flag'} /></span>
        <div className="pc-quick-identity">
          <h3>{pc.name}</h3>
          <small className="muted">
            {t('{name} · Livello {level}', { name: classLabel(pc.classId, classInfo(pc.classId).name), level: pc.level })}
            {subclassStage(pc) !== 'foundation' ? t(' · {SUBCLASS_STAGE_LABEL}', { SUBCLASS_STAGE_LABEL: SUBCLASS_STAGE_LABEL[subclassStage(pc)] }) : ''}{pc.player && t(' · {player}', { player: pc.player })}
          </small>
        </div>
        <span className="right row tight" title={t('Quante volte è stato sotto i riflettori in questa scena')}>
          <span className="tag"><Icon name="session-spotlight" label={t('Riflettori')} /> {pc.spotlight}</span>
          <button className="small ghost" onClick={() => updatePc(pc.id, { spotlight: pc.spotlight + 1 })} aria-label={t('Riflettori +1')}>
            +
          </button>
        </span>
      </div>
      <div className="row tight">
        <span className="stat">
          <b>{stats.evasion}</b>
          <span>{t('Evasione')}</span>
        </span>
        <span className="stat">
          <b>
            {th.major}/{th.severe}
          </b>
          <span>{t('Soglie')}</span>
        </span>
        <span className="stat">
          <b>{stats.proficiency}</b>
          <span>{t('Compet.')}</span>
        </span>
        {!compact && (
          <span className="stat">
            <b>{stats.armorScore}</b>
            <span>{t('Armatura')}</span>
          </span>
        )}
      </div>
      <div className="pc-resource-tracks stack tight">
        <Track label={t('PF')} kind="hp" max={pc.hpMax} filled={pc.hpMarked} onChange={(d) => markPc(pc.id, 'hp', d, 'manuale')} />
        <Track label={t('Stress')} kind="stress" max={pc.stressMax} filled={pc.stressMarked} onChange={(d) => markPc(pc.id, 'stress', d, 'manuale')} />
        <Track label={t('Armatura')} kind="armor" max={stats.armorScore} filled={Math.min(pc.armorMarked, stats.armorScore)} onChange={(d) => markPc(pc.id, 'armor', d, 'manuale')} />
        <Track label={t('Speranza')} kind="hope" round max={Math.max(6, hopeMax(pc))} disabledFrom={hopeMax(pc)} filled={pc.hope} onChange={(d) => markPc(pc.id, 'hope', d, 'manuale')} />
      </div>
      {hopeForFear && pc.hope === 0 && hopeMax(pc) > 0 && !pc.dead && (
        <button
          className="small ghost"
          title={t('Variante della casa: il PG ottiene 1 Speranza e il GM 1 Paura')}
          onClick={() => {
            useStore.getState().changeFear(1, t('{name} prende Speranza in prestito', { name: pc.name }))
            markPc(pc.id, 'hope', 1, t('in prestito dal GM'))
          }}
        >
          {t('Speranza in prestito (+1 Paura al GM)')}
        </button>
      )}
      {pc.unconscious && <span className="tag warn">{t('Privo di sensi')}</span>}
      {pc.dead && <span className="tag danger">{t('Oltre il velo')}</span>}
      {corruption && <p className="callout fear" role="status">{corruption}</p>}
      <div className="row tight pc-damage-actions">
        <button className="small" onClick={() => setDamageOpen(true)} disabled={pc.dead}>
          <Icon name="resource-hp" />{' '}{t('Subisce danni')}
        </button>
        {dying && (
          <button className="small danger" onClick={() => onDeathMove ? onDeathMove(pc) : setDeathOpen(true)}>
            {t('Mossa di morte!')}
          </button>
        )}
      </div>
      <ConditionTags active={conditionsOf(pc)} onToggle={(c) => togglePcCondition(pc.id, c)} />
      {weapons.length > 0 && (
        <div className="stack tight">
          {weapons.map((w) => {
            const a = weaponAttack(pc, w, stats)
            return (
              <small key={w.id} title={w.feature}>
                <Icon name="dice-physical" /> <b>{w.name}</b> {signed(a.modifier)} · {rangeWithGrid(rangeLabel(w.range), w.range, grid)} · {a.damage}
              </small>
            )
          })}
        </div>
      )}
      {loadout.length > 0 && (
        <div className="row tight">
          {loadout.map((d) => (
            <button key={d.id} className={`small ${d.exhausted ? 'ghost' : ''}`} style={d.exhausted ? { textDecoration: 'line-through' } : undefined} onClick={() => onAbilities ? onAbilities(d.id) : setCardOpen(d.id)}>
              <Icon name={domainIconName(d.card.domain)} /> {d.card.name}
              {d.tokens ? t(' ({tokens})', { tokens: d.tokens }) : ''}
            </button>
          ))}
        </div>
      )}
      {onAbilities ? <button onClick={() => onAbilities()}>{t('Abilità')}</button> : <><ExpansionQuick pc={pc} /><ClassQuick pc={pc} /></>}
      <EffectsPanel pc={pc} compact />
      {pcTrackers.length > 0 && (
        <div className="row tight">
          {pcTrackers.map((tracker) => {
            const v = pcTrackerValue(tracker, pc.id)
            return (
              <span key={tracker.id} className="tag fear" title={tracker.note}>
                {tracker.name}
                <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => setToken(tracker.id, v - 1)} aria-label={t('{name} meno', { name: tracker.name })}>
                  −
                </button>
                <b>{v}</b>
                {tracker.max !== null && t('/{max}', { max: tracker.max })}
                <button className="small ghost" style={{ padding: '0 0.3rem' }} onClick={() => setToken(tracker.id, v + 1)} aria-label={t('{name} più', { name: tracker.name })}>
                  +
                </button>
              </span>
            )
          })}
        </div>
      )}
      {damageOpen && <PcDamageModal pc={pc} onClose={() => setDamageOpen(false)} />}
      {deathOpen && <DeathMoveModal pc={pc} onClose={() => setDeathOpen(false)} />}
      {openCard && <CardModal pc={pc} d={openCard} onClose={() => setCardOpen(null)} />}
    </div>
  )
}

function CardModal({ pc, d, onClose }: { pc: PC; d: PcDomainCard; onClose: () => void }) {
  const updatePc = useStore((s) => s.updatePc)
  const patch = (p: Partial<PcDomainCard>) => updatePc(pc.id, { domainCards: pc.domainCards.map((x) => (x.id === d.id ? { ...x, ...p } : x)) })
  return (
    <Modal title={d.card.name} onClose={onClose}>
      <div className="row tight">
        <span className="tag">{domainLabel(d.card.domain)}</span>
        <span className="tag">{t('liv. {level}', { level: d.card.level })}</span>
        <span className="tag">{cardTypeLabel(d.card.type)}</span>
        <span className="tag">{t('richiamo {recallCost}', { recallCost: d.card.recallCost })}</span>
      </div>
      <p style={{ whiteSpace: 'pre-line' }}>{d.card.text || <i className="muted">{t('Nessun testo.')}</i>}</p>
      <div className="row">
        <label>
          <input type="checkbox" checked={d.exhausted} onChange={(e) => patch({ exhausted: e.target.checked })} />{' '}{t('Usata')}
        </label>
        <span className="muted">{t('Segnalini')}</span>
        <button className="small" onClick={() => patch({ tokens: Math.max(0, d.tokens - 1) })} aria-label={t('Togli un segnalino')}>
          −
        </button>
        <b>{d.tokens}</b>
        <button className="small" onClick={() => patch({ tokens: d.tokens + 1 })} aria-label={t('Aggiungi un segnalino')}>
          +
        </button>
      </div>
    </Modal>
  )
}

export function PcDamageModal({
  pc,
  onClose,
  initialAmount,
  source,
  hpReduction = 0,
  reductionNote,
  initialDamageType = 'phy',
  attackHit = false,
  attackEnemyId,
  attackMelee = false,
  attackDreadWithering,
  onApplied,
  inline = false,
  attackEventId,
}: {
  pc: PC
  onClose: () => void
  initialAmount?: number
  source?: string
  /** PF in meno da segnare (es. attaccante Incatenato di Hope & Fear) */
  hpReduction?: number
  reductionNote?: string
  initialDamageType?: 'phy' | 'mag'
  /** Colpo confermato dopo eventuali reazioni: termina Schivata anche con 0 PF. */
  attackHit?: boolean
  attackEnemyId?: string
  attackMelee?: boolean
  attackDreadWithering?: IncomingDamageRequest['dreadWithering']
  onApplied?: () => void
  inline?: boolean
  attackEventId?: string
}) {
  const settings = useStore((s) => s.settings)
  const pcs = useStore((s) => s.pcs)
  const combat = useStore((s) => s.combat)
  const campaign = useStore((s) => s.campaign)
  const [eventId] = useState(() => attackEventId ?? uid('incoming'))
  const [signature] = useState(() => JSON.stringify({ pcs, combat }))
  const [commandStamp] = useState(rollCommandStamp)
  const [protection, setProtection] = useState<DamageProtection>({})
  const [withering, setWithering] = useState<WitheringRequest | null>(null)
  const [enemyId, setEnemyId] = useState(attackEnemyId ?? '')
  const [melee, setMelee] = useState(attackMelee)
  const [isAttack, setIsAttack] = useState(attackHit)
  const [input, setInput] = useState<number | ''>(initialAmount ?? '')
  const recipient = pcs.find((p) => p.id === protection.redirectId) ?? pc
  const hf = hfOf(recipient)
  const ghost = hf.transformation === 'ghost'
  // Fantasma: resistente ai danni fisici, doppio dai magici
  const [damageType, setDamageType] = useState<'phy' | 'mag'>(initialDamageType)
  const [prayer, setPrayer] = useState<PrayerSelection | null>(null)
  const [paymentProblem, setPaymentProblem] = useState('')
  // Foderata (armatura Hope & Fear): 1 Stress annulla un danno Minore
  const [linedCancel, setLinedCancel] = useState(false)
  const prayerValue = selectedPrayerValue(pcs, prayer)
  const typed = input === '' ? 0 : input
  const amount = Math.max(0, (ghost && damageType === 'mag' ? typed * 2 : typed) - prayerValue)
  const stats = pcStats(recipient)
  const armorScore = stats.armorScore
  const armorCompatible = armorAllowsReduction(recipient.armor, damageType)
  const [useArmor, setUseArmor] = useState(!inline && pc.armorMarked < armorScore)
  const [direct, setDirect] = useState(false)
  const [resistance, setResistance] = useState<Resistance>(ghost && initialDamageType === 'phy' ? 'resistant' : 'none')
  const canWolf = recipient.id === pc.id && hf.transformation === 'werewolf' && !hf.wolfForm
  const [wolf, setWolf] = useState(false)
  const [flame, setFlame] = useState(false)
  const th = { major: stats.major, severe: stats.severe }
  const resolved = resolveDamage({
    amount,
    major: th.major,
    severe: th.severe,
    resistance,
    useArmor: useArmor && armorCompatible && recipient.armorMarked < armorScore,
    direct,
    massiveRule: settings.massiveDamage,
    severityReduction: damageType === 'phy' && isUnstoppable(recipient) ? 1 : 0,
  })
  const request: IncomingDamageRequest = { id: eventId, pcId: pc.id, amount: typed, damageType, resistance, useArmor, direct, massiveRule: settings.massiveDamage, hpReduction, attackHit: isAttack, enemyId, melee, prayer, wolf, protection, dreadWithering: attackDreadWithering, ...(flame ? { flame: true } : {}) }
  const evaluated = planIncomingDamage(pcs, combat, request)
  const preview = evaluated.plan
  const r = preview ? { ...preview.result, hp: preview.hp } : hpReduction > 0 ? { ...resolved, hp: Math.max(0, resolved.hp - hpReduction) } : resolved

  const linedOffered = !direct && r.severityBeforeArmor === 'minor' && hfArmorProperty(recipient.armor) === 'lined'
  function apply() {
    const fresh = useStore.getState()
    if (inline) {
      const changed = rollCommandProblem(commandStamp)
      if (changed) return setPaymentProblem(changed)
    }
    if (linedOffered && linedCancel) {
      const error = runDomainAction((s) => {
        const target = s.pcs.find((p) => p.id === recipient.id)
        if (!target) return { problem: t('Personaggio non più disponibile.') }
        const lined = applyHfArmor(target, { kind: 'lined', damageSeverity: 'minor', eventId, confirmed: true })
        if (!lined.pc) return { problem: lined.problem ?? t('Foderata non disponibile.') }
        return { pcs: s.pcs.map((p) => p.id === target.id ? lined.pc! : p), note: `${lined.note}${source ? t(' · fonte: {source}', { source }) : ''}` }
      })
      if (error) return setPaymentProblem(error)
      onApplied?.()
      return onClose()
    }
    if (protection.eyeForEye || protection.notOverYet || protection.fire || withering || wolf || pcs.some((p) => p.hf?.wolfForm)) {
      const changed = rollCommandProblem(commandStamp)
      if (changed) return setPaymentProblem(changed)
    }
    if (JSON.stringify({ pcs: fresh.pcs, combat: fresh.combat }) !== signature) return setPaymentProblem(t('Le schede o lo scontro sono cambiati: chiudi e riapri il danno per verificarne i costi.'))
    const result: ReturnType<typeof resolveWitheringDamage> = withering ? resolveWitheringDamage(fresh.pcs, fresh.combat, fresh.campaign, request, withering, () => uid('last-hp')) : resolveIncomingDamage(fresh.pcs, fresh.combat, request, () => uid('last-hp'), undefined, fresh.campaign)
    if (!result.pcs) return setPaymentProblem(result.problem ?? t('Danno non applicabile.'))
    const commit = () => {
      // Strega Lunare e Warlock: il danno realmente subito abilita Vendetta, Ira e l'interruzione dell'Incanto
      const hurtId = preview?.target.id ?? pc.id, recorded = recordHfIncomingDamage(result.pcs!, hurtId, eventId, isAttack ? enemyId : undefined, result.hp ?? 0, typed)
      // Occhio del Ciclone termina quando la fonte subisce un danno Grave
      const cleared = clearNauseaOnHp((result.hp ?? 0) >= 3 ? endEyeOfStorm(recorded, hurtId) : recorded, hurtId, result.hp ?? 0)
      // Sigillo del Castigo ed evocazioni seguono il danno inflitto; Pozione di Circospezione finisce con il primo PF segnato
      const evented = isAttack && enemyId && typed > 0 ? coreCardEvent(cleared, { kind: 'damage', ownerId: hurtId, targetId: hurtId, enemyId, amount: typed, eventId }) : cleared
      const pcsAfter = (result.hp ?? 0) > 0 ? evented.map((p) => p.id === hurtId ? expireTemporaryConsumables(p, { kind: 'hpMarked', amount: result.hp! }) : p) : evented
      useStore.setState({ pcs: pcsAfter, ...(result.combat ? { combat: result.combat } : {}), ...(result.campaign ? { campaign: result.campaign } : {}) })
      fresh.addLog('damage', `${result.note}${source ? t(' · fonte: {source}', { source }) : ''}${reductionNote && hpReduction ? ` · ${reductionNote}` : ''}`)
    }
    if (result.campaign) withTrackerUndo(commit)
    else commit()
    notifyUndoable(`${preview?.target.name ?? pc.name}: ${result.hp ? t('{hp} PF segnati', { hp: result.hp }) : t('nessun PF segnato')}.`)
    onApplied?.()
    onClose()
  }

  return (
    <ResolutionSurface inline={inline} title={t('Danni a {name}', { name: pc.name })} onClose={onClose}>
      <div className="row">
        <label>
          {t('Danno')}
          <input type="number" autoFocus value={input} onChange={(e) => setInput(e.target.value === '' ? '' : inline ? Number(e.target.value) : parseInt(e.target.value, 10) || 0)} onKeyDown={(e) => !inline && e.key === 'Enter' && apply()} />
        </label>
        <span className="muted">
          {t('Soglie {major}', { major: th.major })} / {th.severe}
          {settings.massiveDamage ? t(' / massiccio {n}', { n: th.severe * 2 }) : ''}
        </span>
      </div>
      {!ghost && <label className="field">{t('Tipo di danno')}<select value={damageType} onChange={(e) => setDamageType(e.target.value as 'phy' | 'mag')}><option value="phy">{t('Fisico')}</option><option value="mag">{t('Magico')}</option></select></label>}
      {isUnstoppable(recipient) && damageType === 'phy' && <small>{t('Inarrestabile: una gravità di danno fisico in meno, prima dell’armatura.')}</small>}
      <PrayerPicker selection={prayer} onChange={setPrayer} />
      {prayerValue > 0 && <small>{t('Preghiera: −{prayerValue} al danno in arrivo. I dadi si spendono solo con «Applica».', { prayerValue })}</small>}
      {paymentProblem && <small role="alert">{paymentProblem}</small>}
      <div className="row">
        <label>
          <input type="checkbox" checked={useArmor && (armorCompatible || !!protection.hfArmor)} disabled={(!protection.hfArmor && (!armorCompatible || recipient.armorMarked >= armorScore)) || direct} onChange={(e) => { setUseArmor(e.target.checked); if (!e.target.checked && protection.hfArmor) setProtection({ ...protection, hfArmor: undefined }) }} />
          {protection.hfArmor ? t('Prima riduzione Armatura pagata con Speranza/Focus') : t('Segna una Casella Armatura ({max} liberi)', { max: Math.max(0, armorScore - recipient.armorMarked) })}
        </label>
        <label>
          <input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} />{' '}{t('Danno diretto')}
        </label>
        <select value={resistance} onChange={(e) => setResistance(e.target.value as Resistance)}>
          <option value="none">{t('Nessuna resistenza')}</option>
          <option value="resistant">{t('Resistenza (dimezza)')}</option>
          <option value="immune">{t('Immunità')}</option>
        </select>
      </div>
      {!armorCompatible && !protection.hfArmor && <small>{t('Questa armatura non permette di usare le proprie caselle per ridurre i danni')}{' '}{damageType === 'mag' ? 'magici' : 'fisici'}.</small>}
      {ghost && (
        <div className="row">
          <small className="muted">{t('Fantasma:')}</small>
          <button
            className={`small ${damageType === 'phy' ? 'active' : ''}`}
            onClick={() => {
              setDamageType('phy')
              setResistance('resistant')
            }}
          >
            {t('Fisici (dimezzati)')}
          </button>
          <button
            className={`small ${damageType === 'mag' ? 'active' : ''}`}
            onClick={() => {
              setDamageType('mag')
              setResistance('none')
            }}
          >
            {t('Magici (doppi)')}
          </button>
        </div>
      )}
      {canWolf && (
        <label>
          <input type="checkbox" checked={wolf} onChange={(e) => setWolf(e.target.checked)} />{' '}{t('Entra in Forma di Lupo (1 Stress)')}
        </label>
      )}
      {fireproof(recipient) && <label><input type="checkbox" checked={flame} onChange={(e) => setFlame(e.target.checked)} />{t('Danno da fiamme naturali o magiche · Ignifugo: immune')}</label>}
      {hasBeastFeature(recipient, 'unyielding') && useArmor && !direct && <div className="stack tight"><label>{t('Inflessibile · d6 per Casella Armatura (facoltativo)')}<input value={protection.unyieldingDice?.join(' ') ?? ''} onChange={(e) => setProtection({ ...protection, unyieldingDice: e.target.value.trim() ? e.target.value.trim().split(/[\s,;]+/).map(Number) : undefined })} /></label><small>{t('Con 5–6 riduci la gravità senza segnare quella casella. Inserisci un dado per ogni casella effettiva e conferma i presupposti nelle protezioni.')}</small><button className="small" onClick={() => { const count = planIncomingDamage(pcs, combat, { ...request, protection: { ...protection, unyieldingDice: undefined } }).plan?.armor ?? 1; setProtection({ ...protection, unyieldingDice: Array.from({ length: count }, () => Math.floor(Math.random() * 6) + 1) }) }}>{t('Tira i d6 di Inflessibile')}</button></div>}
      <DamageProtectionControls pcs={pcs} combat={combat} campaign={campaign} request={request} preview={preview} beforeFireRoll={() => {
        const changed = rollCommandProblem(commandStamp)
        if (changed) { setPaymentProblem(changed); return false }
        return true
      }} onChange={(next) => {
        if (next.protection?.redirectId !== protection.redirectId || next.enemyId !== enemyId) setWithering(null)
        if (next.protection?.redirectId !== protection.redirectId) {
          const target = pcs.find((p) => p.id === next.protection?.redirectId) ?? pc
          setPrayer(null); setWolf(false); setUseArmor(target.armorMarked < pcStats(target).armorScore)
          setResistance(hfOf(target).transformation === 'ghost' && damageType === 'phy' ? 'resistant' : 'none')
        }
        else if (next.useArmor !== useArmor) setUseArmor(next.useArmor)
        setProtection(next.protection ?? {}); setEnemyId(next.enemyId ?? ''); setMelee(!!next.melee); setIsAttack(!!next.attackHit)
      }} />
      {evaluated.problem && <small role="status">{evaluated.problem}</small>}
      <WitheringControls campaign={campaign} preview={preview} value={withering} onChange={setWithering} />
      {recipient.armor?.feature && (
        <small className="muted">
          {recipient.armor.name}: {recipient.armor.feature}
        </small>
      )}
      {linedOffered && <label><input type="checkbox" checked={linedCancel} onChange={(e) => setLinedCancel(e.target.checked)} />{t('Foderata: segna 1 Stress di {name} e annulla questo danno Minore', { name: recipient.name })}</label>}
      <div className="callout">
        {r.effectiveDamage !== typed && <p>{t('Danno effettivo: {effectiveDamage}', { effectiveDamage: r.effectiveDamage })}</p>}
        {hpReduction > 0 && resolved.hp > 0 && <p>{reductionNote ?? t('{hpReduction} PF in meno', { hpReduction })}</p>}
        <p>
          {t('Gravità:')}{' '}<b>{SEVERITY_LABEL[r.severityBeforeArmor]}</b>
          {r.armorUsed && (
            <>
              {' '}
              {t('→ con armatura')}{' '}<b>{SEVERITY_LABEL[r.severity]}</b>
            </>
          )}
        </p>
        <p>
          {preview && preview.target.id !== pc.id ? t('{name}: ', { name: preview.target.name }) : ''}{t('Segna')}{' '}<b>{t('{hp} PF', { hp: r.hp })}</b> ({Math.min((preview?.target ?? pc).hpMax, (preview?.target ?? pc).hpMarked + r.hp)}/{(preview?.target ?? pc).hpMax})
          {recipient.hpMarked + r.hp >= recipient.hpMax && r.hp > 0 ? t(' — ultimo PF: mossa di morte!') : ''}
        </p>
        {preview?.notes.map((note, i) => <small key={i}>{note}</small>)}
      </div>
      <div className="row">
        <button className="primary" onClick={apply}>
          {t('Applica')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </ResolutionSurface>
  )
}

export function DeathMoveModal({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const { updatePc, addLog } = useStore()
  const nonLethal = useStore((s) => !!s.settings.nonLethal)
  const [report, setReport] = useState('')
  const [problem, setProblem] = useState('')
  const [commandStamp] = useState(rollCommandStamp)
  /** Morte del PG, o fuori gioco nelle campagne meno letali (Castle High) */
  const fallen = nonLethal ? t('resta fuori gioco per un po\' (infermeria, a casa…) invece di morire') : t('attraversa il velo della morte')
  const fall = () => updatePc(pc.id, nonLethal ? { unconscious: true } : { dead: true })
  // Rianimato (Hope & Fear): valore del Dado Speranza se fallisce Rischiare tutto
  const [pendingHope, setPendingHope] = useState<number | null>(null)
  const [pendingStamp, setPendingStamp] = useState<string | null>(null)
  const [deathNonLethal] = useState(nonLethal)
  const deathStateProblem = (expected: string) => {
    const stale = rollCommandProblem(expected)
    if (stale) return stale
    try {
      const saved = readPersistedFields(PERSIST_KEY, ['settings'])
      if (!saved) return t('Salvataggio non leggibile: nessuna mossa di morte applicata.')
      const settings = saved.settings as { nonLethal?: boolean } | undefined
      if (!!useStore.getState().settings.nonLethal !== deathNonLethal || !!settings?.nonLethal !== deathNonLethal) return t('Le regole della campagna sono cambiate. Riapri la mossa di morte.')
    } catch { return t('Salvataggio non leggibile: nessuna mossa di morte applicata.') }
    if (useStore.getState().pcs.find((p) => p.id === pc.id)?.permanentDeparture !== undefined) return t('Questo PG ha già lasciato definitivamente il gruppo.')
    return null
  }
  const deathProblem = (expected = commandStamp) => {
    const stale = deathStateProblem(expected)
    if (stale) return stale
    const state = useStore.getState(), source = state.pcs.find((p) => p.id === pc.id)
    if (!source || source.dead || !Number.isSafeInteger(source.hpMax) || source.hpMax < 1 || !Number.isSafeInteger(source.hpMarked) || source.hpMarked < source.hpMax) return t('Il PG non può più risolvere questa mossa di morte. Riapri la scheda.')
    return nonLethal ? null : resolveWitheringBody({ ...source, dead: true }, state.campaign, source.witheringBody).problem ?? null
  }
  // effetto sonoro dell'Atmosfera, se il GM l'ha scelto
  useEffect(() => atmosphereDeathMove(), [])
  // schermo giocatori: la scelta in sospeso, poi l'esito; sparisce quando il GM chiude
  useEffect(() => {
    const { playerScreen, setPlayerScreen } = useStore.getState()
    if (!playerScreen.showDeathMoves) return
    setPlayerScreen({ deathMove: { pcName: pc.name, stage: 'choosing', ts: Date.now() } })
    return () => useStore.getState().setPlayerScreen({ deathMove: null })
  }, [pc.name])
  const announce = (choice: string, outcome: string) => {
    // Intruglio del Berserker: l'effetto finisce con la scelta di una mossa finale
    const current = useStore.getState().pcs.find((p) => p.id === pc.id)
    const expired = current && expireTemporaryConsumables(current, { kind: 'deathMove' })
    if (current && expired !== current) useStore.getState().updatePc(pc.id, { effects: expired!.effects })
    const { playerScreen, setPlayerScreen } = useStore.getState()
    if (playerScreen.showDeathMoves) setPlayerScreen({ deathMove: { pcName: pc.name, stage: 'result', choice, outcome, ts: Date.now() } })
  }

  function avoid() {
    const changed = deathStateProblem(commandStamp)
    if (changed) return setProblem(changed)
    const current = useStore.getState(), source = current.pcs.find((p) => p.id === pc.id)
    if (!source || source.dead || !Number.isSafeInteger(source.hpMax) || source.hpMax < 1 || !Number.isSafeInteger(source.hpMarked) || source.hpMarked < source.hpMax || !Number.isSafeInteger(source.level) || source.level < 1 || source.level > 10 || !Number.isSafeInteger(source.scars) || source.scars < 0 || source.scars > 6 || !Number.isSafeInteger(source.hope) || source.hope < 0) return setProblem(t('Verifica PF, livello, Cicatrici e Speranza del PG prima di evitare la morte.'))
    if (source.scars === 6) return setProblem(t('Il tracciato Cicatrici è completo: concorda l’esito al tavolo prima di un’altra mossa di morte.'))
    const hopeDie = Math.floor(Math.random() * 12) + 1
    const scar = hopeDie <= source.level
    const scars = source.scars + (scar ? 1 : 0), next = { ...source, scars }
    const ending = scar && hopeMax(source) > 0 && hopeMax(next) === 0 ? umbraCorruptionOutcome(next, current.campaign) ?? t('Ha perso l’ultimo spazio Speranza: il suo viaggio finisce.') : ''
    const problem = updatePc(source.id, { unconscious: true, scars, hope: Math.min(source.hope, hopeMax(next)) })
    if (problem) return setProblem(problem)
    const text = t('{name} evita la morte e perde i sensi. Dado Speranza {hopeDie} {scar}.{ending}', { name: source.name, hopeDie, scar: scar ? t('≤ livello {level}: guadagna una cicatrice', { level: source.level }) : t('> livello {level}: nessuna cicatrice', { level: source.level }), ending: ending ? ` ${ending}` : '' })
    const departed = !!useStore.getState().pcs.find((p) => p.id === source.id)?.permanentDeparture
    addLog('damage', ending && departed ? text.slice(0, -ending.length).trim() : text)
    if (ending && departed) notifyUndoable(ending)
    setReport(text)
    announce(t('Evitare la morte'), t('Perde i sensi{scar}.{ending}', { scar: scar ? t(' e guadagna una cicatrice') : t(', senza cicatrici'), ending: ending ? ` ${ending}` : '' }))
  }

  function riskItAll() {
    const preflight = deathProblem()
    if (preflight) return setProblem(preflight)
    const hope = Math.floor(Math.random() * 12) + 1
    const fear = Math.floor(Math.random() * 12) + 1
    let text: string
    if (hope === fear) {
      updatePc(pc.id, { hpMarked: 0, stressMarked: 0 })
      text = t('{name} rischia tutto: {hope}/{fear} critico! Resta in piedi e libera tutti i PF e lo Stress.', { name: pc.name, hope, fear })
    } else if (hope > fear) {
      const hp = Math.min(hope, pc.hpMarked)
      const stress = Math.min(hope - hp, pc.stressMarked)
      updatePc(pc.id, { hpMarked: pc.hpMarked - hp, stressMarked: pc.stressMarked - stress })
      text = t('{name} rischia tutto: Speranza {hope} > Paura {fear}. Resta in piedi e libera {hope2} tra PF e Stress (applicati: {hp} PF, {stress} Stress — ridistribuisci se serve).', { name: pc.name, hope, fear, hope2: hope, hp, stress })
    } else if (hfOf(pc).transformation === 'reanimated') {
      text = t('{name} rischia tutto: Paura {fear} > Speranza {hope}. Da Rianimato può segnare un PF per sempre e riuscire comunque.', { name: pc.name, fear, hope })
      setPendingHope(hope)
    } else {
      const error = fall()
      if (error) return setProblem(error)
      text = t('{name} rischia tutto: Paura {fear} > Speranza {hope}. {toUpperCase}{slice}.', { name: pc.name, fear, hope, toUpperCase: fallen[0].toUpperCase(), slice: fallen.slice(1) })
    }
    addLog('damage', text)
    setReport(text)
    announce(t('Rischiare tutto'), t('Speranza {hope}, Paura {fear}: {hope2}', { hope, fear, hope2: hope === fear ? t('critico! Resta in piedi, guarito.') : hope > fear ? t('resta in piedi!') : t('la Paura vince.') }))
    setPendingStamp(rollCommandStamp())
  }

  function wontStayDead(accept: boolean) {
    const preflight = deathProblem(pendingStamp ?? commandStamp)
    if (preflight) return setProblem(preflight)
    const hope = pendingHope ?? 0
    setPendingHope(null)
    let text: string
    if (!accept || pc.hpMax <= 1) {
      const error = fall()
      if (error) return setProblem(error)
      text = accept ? t('{name} segna per sempre l\'ultimo PF e {fallen}.', { name: pc.name, fallen }) : `${pc.name} ${fallen}.`
    } else {
      const hpMax = pc.hpMax - 1
      const marked = Math.min(pc.hpMarked, hpMax)
      const hp = Math.min(hope, marked)
      const stress = Math.min(hope - hp, pc.stressMarked)
      updatePc(pc.id, { hpMax, hpMarked: marked - hp, stressMarked: pc.stressMarked - stress })
      text = t('{name} non resta morto: segna un PF per sempre (PF massimi {hpMax}) e libera {hope} tra PF e Stress (applicati: {hp} PF, {stress} Stress).', { name: pc.name, hpMax, hope, hp, stress })
    }
    addLog('damage', text)
    setReport(text)
    announce(t('Rischiare tutto'), accept && pc.hpMax > 1 ? t('Non resta morto: si rialza, segnato per sempre.') : nonLethal ? t('Resta fuori gioco per un po’.') : t('Attraversa il velo della morte.'))
  }

  function blaze() {
    const preflight = deathProblem()
    if (preflight) return setProblem(preflight)
    const error = fall()
    if (error) return setProblem(error)
    const text = t('{name} sceglie la Fiammata di gloria: un\'ultima azione che riesce con un critico, poi {fallen}.', { name: pc.name, fallen })
    addLog('damage', text)
    setReport(text)
    announce(t('Fiammata di gloria'), t('Un’ultima azione, con un successo critico.'))
  }

  return (
    <Modal title={t('Mossa di morte — {name}', { name: pc.name })} onClose={onClose}>
      {problem && <p role="alert">{problem}</p>}
      {report ? (
        <>
          <div className="callout fear">{report}</div>
          {pendingHope !== null ? (
            <div className="row">
              <button className="primary" onClick={() => wontStayDead(true)}>
                {t('Non resta morto (PF massimi −1)')}
              </button>
              <button className="danger" onClick={() => wontStayDead(false)}>
                {t('Accetta la morte')}
              </button>
            </div>
          ) : (
            <button onClick={onClose}>{t('Chiudi')}</button>
          )}
        </>
      ) : (
        <div className="stack">
          <button onClick={blaze} className="danger">
            <b>{t('Fiammata di gloria')}</b>{' '}{t('— un\'ultima azione (critico automatico), poi muore')}
          </button>
          <button onClick={avoid}>
            <b>{t('Evitare la morte')}</b>{' '}{t('— sviene; tira il dado Speranza: se ≤ livello, cicatrice')}
          </button>
          <button onClick={riskItAll} className="fear">
            <b>{t('Rischiare tutto')}</b>{' '}{t('— Dualità: Speranza più alta resta in piedi, Paura più alta muore')}
          </button>
        </div>
      )}
    </Modal>
  )
}
