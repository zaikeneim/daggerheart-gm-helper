import { lazy, Suspense, useState } from 'react'
import { Icon } from '../ui/Icon.tsx'
import { beastformAttack, beastformSummary, isDruid } from '../../rules/beastform.ts'
import { companionAttack, companionDamage, companionEvasion, companionStressMax, isBeastbound, upgradeCount } from '../../rules/companion.ts'
import { pcStats } from '../../rules/equipment.ts'
import { useStore } from '../../store/useStore.ts'
import type { PC } from '../../types.ts'
import { Pips } from '../common.tsx'
import { CoreClassQuick } from './CoreClassQuick.tsx'
import { classUses, CORE_COUNTER } from '../../rules/classActions.ts'
import { CompanionBondDialog } from './CompanionBondDialog.tsx'
import { loyalFriendAvailable, protectCompanion } from '../../rules/incomingDamage.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { ClassBenefitQuick } from './ClassBenefitQuick.tsx'
import { HomebrewPowers } from './HomebrewPowers.tsx'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { rangeLabel, traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

// la finestra con l'elenco delle forme si carica quando il Druido si trasforma
const BeastformModal = lazy(() => import('./BeastformModal.tsx').then((m) => ({ default: m.BeastformModal })))
const BeastformFeatureDialog = lazy(() => import('./BeastformFeatureDialog.tsx').then((m) => ({ default: m.BeastformFeatureDialog })))

/** Druido: forma in corso, attacco della forma, uscita; o il pulsante per trasformarsi */
function BeastformQuick({ pc }: { pc: PC }) {
  const [open, setOpen] = useState(false)
  const [featuresOpen, setFeaturesOpen] = useState(false)
  const { updatePc, addLog } = useStore.getState()
  const form = pc.beastform
  if (!form)
    return (
      <>
        <div className="row tight">
          <button className="small" onClick={() => setOpen(true)} disabled={pc.dead} title={t('Segna 1 Stress (o Evoluzione: 3 Speranza) e scegli una forma del tuo rango o inferiore')}>
            <Icon name="class-druid" />{' '}{t('Forma Bestiale…')}
          </button>
        </div>
        {open && (
          <Suspense fallback={null}>
            <BeastformModal pc={pc} onClose={() => setOpen(false)} />
          </Suspense>
        )}
      </>
    )
  const stats = pcStats(pc)
  const attack = beastformAttack(pc, form, stats.traits, stats.proficiency)
  return (
    <details className="beastform-active">
      <summary>
        <span className="tag hope wrap"><Icon name="class-druid" /> {form.name}</span> <small>{beastformSummary(form)}</small>
      </summary>
      <div className="stack tight">
        {attack && (
          <small>
            <b>{t('Attacco:')}</b> {rangeLabel(attack.range)}, {traitLabel(attack.trait)} {attack.modifier >= 0 ? '+' : ''}
            {attack.modifier}, {attack.damage} {attack.damageType === 'mag' ? t('magico') : t('fisico')}
          </small>
        )}
        <small className="muted">{t('Niente armi né incantesimi dalle carte dominio; l’armatura resta e funziona come sempre.')}</small>
        {form.advantages.length > 0 && (
          <small>
            <b>{t('Vantaggio:')}</b> {form.advantages.join(', ')}
          </small>
        )}
        <button className="small" onClick={() => setFeaturesOpen(true)}>{t('Privilegi della Forma Bestiale…')}</button>
        {featuresOpen && <Suspense fallback={null}><BeastformFeatureDialog pcId={pc.id} onClose={() => setFeaturesOpen(false)} /></Suspense>}
        {form.features.map((f) => (
          <small key={f.name}>
            <b>{f.name}:</b> {f.text}
          </small>
        ))}
        <div className="row tight">
          <button
            className="small"
            onClick={() => {
              updatePc(pc.id, { beastform: null })
              addLog('note', t('{name} abbandona la Forma Bestiale ({name2})', { name: pc.name, name2: form.name }))
            }}
          >
            {t('Abbandona la forma')}
          </button>
        </div>
      </div>
    </details>
  )
}

/** Ranger Ferale: Stress del compagno, Evasione, attacco; colpito o fuori scena */
function CompanionQuick({ pc }: { pc: PC }) {
  const { updatePc, actPcClass } = useStore.getState()
  const [problem, setProblem] = useState('')
  const [bondOpen, setBondOpen] = useState(false)
  const c = pc.companion
  if (!c) return <small className="muted"><Icon name="class-ranger" />{' '}{t('Compagno da creare nella scheda del PG (sezione «Compagno»).')}</small>
  const max = companionStressMax(c)
  const atk = companionAttack(c)
  const set = (patch: Partial<typeof c>) => updatePc(pc.id, { companion: { ...c, ...patch } })
  const hit = () => {
    setProblem(actPcClass(pc.id, { kind: 'companionHit' }).problem ?? '')
  }
  const armored = upgradeCount(c, 'armored') > 0 && pc.armorMarked < pcStats(pc).armorScore
  return (
    <div className="stack tight companion-quick">
      <div className="row tight">
        <b><Icon name="class-ranger" /> {c.name || t('Compagno')}</b>
        {c.species && <small className="muted">{c.species}</small>}
        <small>{t('Evasione {companionEvasion}', { companionEvasion: companionEvasion(c) })}</small>
        <small>
          {rangeLabel(atk.range)}, {companionDamage(c, pcStats(pc).proficiency)}
          {c.damageType === 'mag' ? t(' magico') : ''}
        </small>
        {c.away && <span className="tag warn">{t('fuori scena fino al riposo')}</span>}
      </div>
      <div className="row tight">
        {/* il tipo del tracciato si legge a parole, non solo dal colore delle caselle */}
        <span className="track-label">{t('Stress {stressMarked}', { stressMarked: c.stressMarked })}/{max}</span>
        <Pips max={max} filled={c.stressMarked} kind="stress" title={t('Stress di {name}', { name: c.name || 'compagno' })} onSet={(v) => set({ stressMarked: v, away: v >= max })} />
        <button className="small" disabled={c.away} onClick={hit} title={t('Il compagno subisce un danno qualsiasi: segna 1 Stress')}>
          {t('Colpito')}
        </button>
        {loyalFriendAvailable(pc) && c.stressMarked + 1 >= max && <button className="small" onClick={async () => {
          const stamp = rollCommandStamp()
          const confirmed = await confirmDialog({ title: t('Amico Fedele · proteggi il compagno'), message: t('Confermi un attacco che segnerebbe l’ultimo Stress del compagno, entrambi entro distanza Prossima? Il Ranger segna quello Stress al suo posto; un uso per riposo lungo.'), confirmLabel: t('Segna Stress al Ranger') })
          if (!confirmed) return
          const changed = rollCommandProblem(stamp)
          if (changed) return setProblem(changed)
          const fresh = useStore.getState(), current = fresh.pcs.find((p) => p.id === pc.id)
          if (!current) return setProblem(t('Personaggio non più disponibile.'))
          const result = protectCompanion(current, true, undefined, fresh.campaign)
          if (!result.pc) return setProblem(result.problem ?? t('Protezione non disponibile.'))
          useStore.setState({ pcs: fresh.pcs.map((p) => p.id === pc.id ? result.pc! : p) })
          fresh.addLog('damage', `${current.name}: ${result.note}`)
        }}>{t('Amico Fedele · prendi lo Stress…')}</button>}
        {armored && !c.away && (
          <button className="small ghost" onClick={() => setProblem(actPcClass(pc.id, { kind: 'companionHit', armored: true }).problem ?? '')} title={t('Corazzato: il PG segna una sua Casella Armatura invece dello Stress del compagno')}>
            {t('Usa una Casella Armatura')}
          </button>
        )}
      </div>
      {upgradeCount(c, 'comfort') > 0 && <details>
        <summary>{t('Conforto ·')}{' '}{classUses(pc, CORE_COUNTER.comfort) > 0 ? t('disponibile') : t('usato fino al riposo')}</summary>
        <small>{t('Un momento di tranquillità con il compagno presente; scegli un beneficio.')}</small>
        <div className="row tight">{(['hope', 'stress'] as const).map((benefit) => <button className="small" key={benefit} disabled={c.away || pc.dead || pc.hpMarked >= pc.hpMax || classUses(pc, CORE_COUNTER.comfort) < 1} onClick={() => setProblem(actPcClass(pc.id, { kind: 'companionComfort', benefit }).problem ?? '')}>{benefit === 'hope' ? t('Conforto: +1 Speranza') : t('Conforto: entrambi −1 Stress')}</button>)}</div>
      </details>}
      {pc.classState?.companionFollowUp && <small className="tag">{t('Successo del compagno: la prossima azione ha vantaggio solo se ne sfrutta il risultato. Conferma nel pannello dadi.')}</small>}
      {pc.classState?.companionBond && !pc.classState.companionBond.used && pc.hpMarked >= pc.hpMax && !pc.dead && !c.away && <button className="small" onClick={() => setBondOpen(true)}>{t('Legame prima della mossa di morte…')}</button>}
      {!!pc.classState?.companionBond?.rolls?.length && <small>{t('Legame: {join}', { join: pc.classState.companionBond.rolls.join(' · ') })} · {pc.classState.companionBond.rolls.includes(6) ? t('ultimo PF recuperato') : t('nessun 6')}</small>}
      {problem && <small role="alert">{problem}</small>}
      {bondOpen && <CompanionBondDialog pc={pc} onClose={() => setBondOpen(false)} />}
    </div>
  )
}

/** Strumenti di classe sulla scheda rapida: Forma Bestiale del Druido, compagno del Ranger Ferale */
export function ClassQuick({ pc }: { pc: PC }) {
  return <><CoreClassQuick pc={pc} /><ClassBenefitQuick pc={pc} /><HomebrewPowers pc={pc} compact />{isDruid(pc) && <BeastformQuick pc={pc} />}{isBeastbound(pc) && <CompanionQuick pc={pc} />}</>
}
