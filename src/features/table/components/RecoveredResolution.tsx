import { useState } from 'react'
import type { SavedResolution } from '../actions/types.ts'
import { EnemyDamageResolution } from '../rolls/EnemyDamageResolution.tsx'
import { recordTableResolution, useTableUi } from '../actions/tableUi.ts'
import { t } from '../../../i18n/i18n.ts'
import { useStore } from '../../../store/useStore.ts'
import { PcDamageModal } from '../../../components/PcCard.tsx'
import { ManualConsequences } from './ManualConsequences.tsx'
import { EnvironmentReceipt } from './EnvironmentReceipt.tsx'

export function RecoveredResolution({ receipt, actionId }: { receipt: SavedResolution; actionId: string }) {
  const [amount, setAmount] = useState<number | ''>('')
  const [applyingTo, setApplyingTo] = useState('')
  const pcs = useStore((state) => state.pcs)
  const combat = useStore((state) => state.combat)
  const targetPc = pcs.find((pc) => pc.id === applyingTo)
  return <section className="stack" aria-label={t('Risultato recuperato')}>
    {receipt.resolutionKind === 'effect' ? <ManualConsequences /> : receipt.resolutionKind === 'environment-effect' ? <EnvironmentReceipt receipt={receipt} /> : <p role="status">{receipt.outcome} · {receipt.total}</p>}
    {receipt.formula && <p>{t('Danni')} {receipt.formula}</p>}
    {receipt.damage === undefined && receipt.hit && receipt.formula && <label>{t('Danno totale già tirato al tavolo')}<input type="number" min={0} value={amount} onChange={(event) => setAmount(event.target.value === '' ? '' : Number(event.target.value))} /><button disabled={amount === '' || !Number.isSafeInteger(amount) || amount < 0} onClick={() => amount !== '' && recordTableResolution(actionId, { ...receipt, damage: amount })}>{t('Registra')}</button></label>}
    {receipt.special && <p>{t('Conseguenza speciale già applicata o in corso. Risolvi tramite la capacità selezionata.')}</p>}
    {receipt.damage !== undefined && receipt.hit && !receipt.enemyTargets && receipt.actorId && receipt.targetId && receipt.combatId && <EnemyDamageResolution context={{ eventId: receipt.eventId, actorId: receipt.actorId, targetId: receipt.targetId, amount: receipt.damage, damageType: receipt.damageType ?? 'phy', melee: receipt.melee, campaignId: receipt.campaignId, combatId: receipt.combatId }} blocked={receipt.special} />}
    {receipt.damage !== undefined && receipt.enemyTargets?.filter((target) => target.hit).map((target) => {
      const applied = combat?.resolvedEventIds?.includes(`incoming:${receipt.eventId}:${target.id}`)
      return <button key={target.id} disabled={applied || receipt.special || !pcs.some((pc) => pc.id === target.id && !pc.dead)} onClick={() => setApplyingTo(target.id)}>{applied ? t('Applicato a {name}', { name: target.name }) : t('Applica a {name}', { name: target.name })}</button>
    })}
    {targetPc && receipt.damage !== undefined && <PcDamageModal inline pc={targetPc} initialAmount={receipt.damage} initialDamageType={receipt.damageType === 'mag' ? 'mag' : 'phy'} attackHit attackEnemyId={receipt.actorId} attackMelee={receipt.melee} attackEventId={`${receipt.eventId}:${targetPc.id}`} onClose={() => setApplyingTo('')} />}
    <small>{t('Ricevuta recuperata dopo il riavvio. Costi e tiri già registrati restano nel diario.')}</small>
    <button className="small" onClick={() => useTableUi.setState({ suspended: true })}>{t('Sospendi azione')}</button>
  </section>
}
