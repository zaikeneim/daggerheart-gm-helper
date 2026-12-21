import { useStore } from '../../../store/useStore.ts'
import { PcQuickCard } from '../../../components/PcCard.tsx'
import { AdversaryCombatCard } from '../../../components/AdversaryCombatCard.tsx'
import { usePcsInPlay } from '../../../components/usePcsInPlay.ts'
import { beginTableAction, useTableUi } from '../actions/tableUi.ts'
import { t } from '../../../i18n/i18n.ts'

export function ActorInspector() {
  const actor = useTableUi((s) => s.actor)
  const pc = useStore((s) => actor?.kind === 'pc' ? s.pcs.find((p) => p.id === actor.id) : undefined)
  const enemy = useStore((s) => actor?.kind === 'enemy' ? s.combat?.adversaries.find((a) => a.id === actor.id) : undefined)
  const pcs = usePcsInPlay()
  if (!pc && !enemy) return null
  return <section className="table-inspector" aria-label={t('Dettagli attore')}>
    <button className="small ghost" onClick={() => useTableUi.setState({ inspecting: false })}>{t('Chiudi dettagli')}</button>
    {pc && <button className="small" onClick={() => beginTableAction({ kind: 'player-request', pcId: pc.id })}>{t('Chiedi un tiro')}</button>}
    {pc && <><div className="row tight table-actor-actions">{(['action', 'spell', 'reaction'] as const).map((kind) => <button key={kind} onClick={() => beginTableAction({ kind: 'pc-roll', preset: { pcId: pc.id, kind } })}>{kind === 'action' ? t('Tiro di azione') : kind === 'spell' ? t('Incantesimo') : t('Reazione')}</button>)}</div><PcQuickCard pc={pc} compact onAttack={(weaponSlot) => beginTableAction({ kind: 'pc-roll', preset: { pcId: pc.id, kind: 'attack', weaponSlot } })} onAbilities={(cardId) => beginTableAction({ kind: 'pc-abilities', actorId: pc.id, cardId })} /></>}
    {enemy && <AdversaryCombatCard inst={enemy} pcs={pcs} onAttack={(featureIndex) => beginTableAction({ kind: 'enemy-attack', actorId: enemy.id, featureIndex })} onFeature={(featureIndex) => beginTableAction({ kind: 'enemy-feature', actorId: enemy.id, featureIndex })} />}
  </section>
}
