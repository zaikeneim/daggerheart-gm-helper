import { memo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useStore } from '../../../store/useStore.ts'
import { usePcsInPlay } from '../../../components/usePcsInPlay.ts'
import { pcStats } from '../../../rules/equipment.ts'
import { effectiveDifficulty, effectiveThresholds } from '../../../rules/hopeFear.ts'
import { activationCount, activationLimit, isSlow } from '../../../rules/adversaryActions.ts'
import { beginTableAction, useTableUi } from '../actions/tableUi.ts'
import { t } from '../../../i18n/i18n.ts'
import { conditionsOf } from '../../../rules/effects.ts'
import { adversaryConditions } from '../../../rules/adversaryEffects.ts'
import { conditionLabel } from '../../../i18n/labels.ts'
import { TableProfiler } from '../TableProfiler.tsx'

const PcRow = memo(function PcRow({ id }: { id: string }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === id))
  const selected = useTableUi((s) => s.actor?.kind === 'pc' && s.actor.id === id)
  if (!pc) return null
  const stats = pcStats(pc)
  return <TableProfiler id="pc-row"><li className={selected ? 'selected' : ''}>
    <button className="actor-select" aria-pressed={selected} onClick={() => useTableUi.setState({ actor: { kind: 'pc', id }, inspecting: true })}>
      <strong>{pc.name}</strong>
      <span>{t('PF')} {pc.hpMarked}/{pc.hpMax} · {t('Stress')} {pc.stressMarked}/{pc.stressMax} · {t('Speranza')} {pc.hope} · {t('Armatura')} {pc.armorMarked}/{stats.armorScore}</span>
      <span>{t('Evasione')} {stats.evasion} · {t('Soglie')} {stats.major}/{stats.severe}</span>
      {!!conditionsOf(pc).length && <span>{conditionsOf(pc).map(conditionLabel).join(' · ')}</span>}
    </button>
    <button className="small" disabled={pc.dead} onClick={() => {
      useTableUi.setState({ actor: { kind: 'pc', id }, inspecting: false })
      beginTableAction({ kind: 'pc-roll', preset: { pcId: id, kind: 'attack', weaponSlot: pc.beastform ? 'beastform' : pc.primaryWeapon ? 'primary' : undefined } })
    }}>{t('Attacca')}</button>
  </li></TableProfiler>
})

const EnemyRow = memo(function EnemyRow({ id }: { id: string }) {
  const enemy = useStore((s) => s.combat?.adversaries.find((a) => a.id === id))
  const selected = useTableUi((s) => s.actor?.kind === 'enemy' && s.actor.id === id)
  const spotlight = useStore((s) => s.combat?.spotlightOwnerId === id)
  if (!enemy) return null
  const thresholds = effectiveThresholds(enemy)
  return <TableProfiler id="enemy-row"><li className={`${selected ? 'selected' : ''} ${enemy.defeated ? 'defeated' : ''}`}>
    <button className="actor-select" aria-pressed={selected} onClick={() => useTableUi.setState({ actor: { kind: 'enemy', id }, inspecting: true })}>
      <strong>{enemy.label}</strong>
      <span>{t('PF')} {enemy.hpMarked}/{enemy.template.hp} · {t('Stress')} {enemy.stressMarked}/{enemy.template.stress} · {t('Diff.')} {effectiveDifficulty(enemy)} · {t('Soglie')} {thresholds.major}/{thresholds.severe}</span>
      <span>{t('Attivazioni')} {activationCount(enemy)}/{activationLimit(enemy)}{isSlow(enemy) ? ` · ${t('Lento:')} ${enemy.slowReady ? t('preparato') : t('da preparare')}` : ''}{enemy.defeated ? ` · ${t('sconfitto')}` : ''}</span>
      {(spotlight || !!adversaryConditions(enemy).length) && <span>{[spotlight ? t('Riflettori') : '', ...adversaryConditions(enemy).map(conditionLabel)].filter(Boolean).join(' · ')}</span>}
    </button>
    <button className="small" disabled={enemy.defeated} onClick={() => { useTableUi.setState({ actor: { kind: 'enemy', id }, inspecting: false }); beginTableAction({ kind: 'enemy-attack', actorId: id }) }}>{t('Attacca')}</button>
  </li></TableProfiler>
})

export function ActorRoster() {
  const pcs = usePcsInPlay()
  const enemyIds = useStore(useShallow((s) => s.combat?.adversaries.map((a) => a.id) ?? []))
  return <section className="panel table-roster" aria-label={t('Attori al tavolo')}>
    <h3>{t('Personaggi')}</h3>
    <ul>{pcs.map((pc) => <PcRow key={pc.id} id={pc.id} />)}</ul>
    {!!enemyIds.length && <><h3>{t('Avversari')}</h3><ul>{enemyIds.map((id) => <EnemyRow key={id} id={id} />)}</ul></>}
  </section>
}
