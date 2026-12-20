import { lazy, Suspense, useState } from 'react'
import type { PC } from '../../types.ts'
import { hasClass, subclassOf } from '../../rules/classAccess.ts'
import { classUses, CORE_COUNTER } from '../../rules/classActions.ts'
import type { DualityResult } from '../../rules/dice.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { slayerPool } from '../../rules/coreTactics.ts'
import { availableCorePowers } from '../../rules/corePowers.ts'
import { CorePowerDialog } from './CorePowerDialog.tsx'
import { applyPcEvent } from '../../rules/effects.ts'
import { shadowCloudAvailable } from '../../rules/shadowCloud.ts'
import { changeShadowCloud } from '../../store/shadowCloudActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { t } from '../../i18n/i18n.ts'

const ShadowCloudDialog = lazy(() => import('./ShadowCloudDialog.tsx'))

export function ClassIdentityTools({ pc }: { pc: PC }) {
  const [number, setNumber] = useState(pc.classState?.mysterySign ?? 1)
  const [rawOpen, setRawOpen] = useState(false)
  const [powerOpen, setPowerOpen] = useState(false)
  const [problem, setProblem] = useState('')
  const [cloudMode, setCloudMode] = useState<'create' | 'scope' | null>(null)
  const cloudRoll = useStore((s) => s.lastRoll)
  const combat = useStore((s) => s.combat)
  const act = (action: Parameters<ReturnType<typeof useStore.getState>['actPcClass']>[1]) => setProblem(useStore.getState().actPcClass(pc.id, action).problem ?? '')
  return <div className="stack tight">
    {availableCorePowers(pc).length > 0 && <button className="small" onClick={() => setPowerOpen(true)}>{t('Privilegi e capacità…')}</button>}
    {pc.effects?.some((e) => e.expires === 'hit') && <button className="small ghost" onClick={() => { const fresh = useStore.getState().pcs.find((p) => p.id === pc.id); if (fresh) useStore.getState().updatePc(pc.id, applyPcEvent(fresh, 'hit')) }}>{t('Conferma attacco subito: termina Schivata')}</button>}
    {pc.classState?.channel && <small>{t('Incanala {v}', { v: ({ fire: 'Fuoco', earth: 'Terra', water: 'Acqua', air: 'Aria' })[pc.classState.channel.element] })}{pc.classState.channel.aura ? t(' · aura attiva') : ''}</small>}
    {pc.classState?.flying && <small className="tag">{t('In volo')}</small>}
    {pc.classState?.infused && <small className="tag">{t('Infuso · fino alla spesa o al riposo lungo')}</small>}
    {hasClass(pc, 'wizard') && <details><summary>{t('Segni Misteriosi · {n}', { n: pc.classState?.mysterySign ?? 'da scegliere' })}</summary>
      <div className="row tight"><label>{t('Numero dei Segni Misteriosi')}<select aria-label={t('Numero dei Segni Misteriosi')} value={number} disabled={!!pc.classState?.mysterySign && !pc.classState.mysterySignChange} onChange={(e) => setNumber(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label><button className="small" disabled={!!pc.classState?.mysterySign && !pc.classState.mysterySignChange} onClick={() => act({ kind: 'mysterySign', number })}>{t('Imposta il segno')}</button></div>
      <small>{t('Premio scelto dopo il tiro nel pannello dadi. Il numero si cambia dopo un riposo lungo, non dopo una nuova sessione.')}</small>
    </details>}
    {hasClass(pc, 'rogue') && <div className="stack tight"><button className="small" disabled={pc.dead} onClick={() => act({ kind: 'cloak', active: !pc.classState?.cloaked })}>{pc.classState?.cloaked ? t('Termina Ammantato') : t('Diventa Ammantato (conferma GM)')}</button>
      {subclassOf(pc, 'rogue') === 'Ombra Notturna' && <button className="small ghost" disabled={pc.stressMarked >= pc.stressMax || pc.dead} onClick={() => act({ kind: 'cloak', active: true, shadowStep: true })}>{t('Passo d’Ombra · 1 Stress')}</button>}
      {pc.classState?.cloaked && <small className="tag">{t('Ammantato · benefici di Nascosto; termina attaccando o entrando nella linea di vista, non se il nemico si avvicina mentre resti fermo.')}</small>}
    </div>}
    {shadowCloudAvailable(pc) && <div className="stack tight">
      <small>{t('Nube di Tenebra: nel pannello dadi dichiara la nube prima del tiro Incantesimo 15. Dopo il successo, conferma area e visuale con il GM.')}</small>
      <button className="small" disabled={cloudRoll?.declaration?.feature !== 'shadow-cloud' || cloudRoll.declaration.pcId !== pc.id || cloudRoll.declaration.id === pc.shadowCloud?.rollId} onClick={() => setCloudMode('create')}>{t('Conferma Nube di Tenebra dal tiro…')}</button>
    </div>}
    {pc.shadowCloud?.active && <div className="callout stack tight">
      <b>{t('Nube di Tenebra attiva · area Ravvicinata')}</b>
      <small>{t('Ammantato verso:')}{' '}{pc.shadowCloud.combatId === combat?.id && pc.shadowCloud.blockedEnemyIds.length ? pc.shadowCloud.blockedEnemyIds.map((id) => combat?.adversaries.find((a) => a.id === id)?.label ?? t('Avversario non più presente')).join(', ') : t('visuali da confermare con il GM')}.</small>
      <div className="row tight"><button className="small" onClick={() => setCloudMode('scope')}>{t('Aggiorna visuali della nube…')}</button><button className="small ghost" onClick={() => setProblem(changeShadowCloud(pc.id, 'end', rollCommandStamp()) ?? '')}>{t('Termina Nube di Tenebra (GM)')}</button></div>
    </div>}
    {hasClass(pc, 'sorcerer') && <><button className="small" disabled={pc.dead || classUses(pc, CORE_COUNTER.rawPower) < 1 || !pc.domainCards.some((d) => d.inLoadout && !d.permanentVault)} onClick={() => setRawOpen(true)}>{t('Potere Grezzo → Speranza…')}</button><small>{t('Per potenziare un incantesimo: pannello dadi → Danni → Incantesimo con Potere Grezzo.')}</small></>}
    {hasClass(pc, 'ranger') && <details><summary>{t('Focus · {n}', { n: pc.classState?.rangerFocus?.label ?? 'nessuno' })}</summary><small>{t('Nuovo Focus e rilancio: pannello dadi → attacco → Tattiche di classe. La direzione del Focus è nota al personaggio; il GM conferma quando l’effetto temporaneo termina.')}</small>{pc.classState?.rangerFocus && <button className="small ghost" onClick={() => act({ kind: 'focusEnd' })}>{t('Termina Focus')}</button>}</details>}
    {(slayerPool(pc) > 0 || subclassOf(pc, 'warrior') === 'Chiamata dello Sterminatore') && <details><summary>{t('Sterminatore · {slayerPool}', { slayerPool: slayerPool(pc) })} d6</summary><small>{t('Spesa nei tiri attacco/danni; a fine sessione i dadi inutilizzati diventano Speranza.')}</small></details>}
    {problem && <small role="alert">{problem}</small>}
    {rawOpen && <RawHopeDialog pc={pc} onClose={() => setRawOpen(false)} />}
    {powerOpen && <CorePowerDialog pc={pc} onClose={() => setPowerOpen(false)} />}
    {cloudMode && <Suspense fallback={<p role="status">{t('Apertura nube…')}</p>}><ShadowCloudDialog pcId={pc.id} mode={cloudMode} onClose={() => setCloudMode(null)} /></Suspense>}
  </div>
}

function RawHopeDialog({ pc, onClose }: { pc: PC; onClose: () => void }) {
  const active = pc.domainCards.filter((d) => d.inLoadout && !d.permanentVault)
  const [cardId, setCardId] = useState(active[0]?.id ?? '')
  const [problem, setProblem] = useState('')
  return <Modal title={t('Incanalare il Potere Grezzo')} onClose={onClose}>
    <label className="field">{t('Carta da spostare in riserva')}<select value={cardId} onChange={(e) => setCardId(e.target.value)}>{active.map((d) => <option value={d.id} key={d.id}>{d.card.name} · +{t('{level} Speranza', { level: d.card.level })}</option>)}</select></label>
    <p>{t('Una volta per riposo lungo. Lo spostamento non elimina segnalini, esaurimento o effetti già attivi.')}</p>
    {problem && <p role="alert">{problem}</p>}
    <button className="primary" onClick={() => { const r = useStore.getState().actPcClass(pc.id, { kind: 'rawPower', cardId, benefit: 'hope' }); if (r.problem) setProblem(r.problem); else onClose() }}>{t('Sposta la carta e guadagna Speranza')}</button>
  </Modal>
}

export function MysteryReward({ pc, roll, rollId, stamp }: { pc: PC; roll: DualityResult; rollId: string; stamp: number | null }) {
  const [problem, setProblem] = useState('')
  if (!hasClass(pc, 'wizard') || !rollId || pc.classState?.mysteryRewardId === rollId || !pc.classState?.mysterySign || ![roll.hope, roll.fear].includes(pc.classState.mysterySign)) return null
  return <div className="callout stack tight"><b>{t('Segni Misteriosi: scegli un premio')}</b><div className="row tight">{(['hope', 'stress'] as const).map((benefit) => <button className="small" key={benefit} onClick={() => {
    if (useStore.getState().lastRoll?.ts !== stamp) return setProblem(t('Questo non è più l’ultimo tiro mostrato: verifica al tavolo.'))
    setProblem(useStore.getState().actPcClass(pc.id, { kind: 'mysteryReward', rollId, hope: roll.hope, fear: roll.fear, benefit }).problem ?? '')
  }}>{benefit === 'hope' ? t('Segni: +1 Speranza') : t('Segni: libera 1 Stress')}</button>)}</div>{problem && <small role="alert">{problem}</small>}</div>
}
