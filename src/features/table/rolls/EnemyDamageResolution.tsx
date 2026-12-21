import { useState } from 'react'
import type { Resistance } from '../../../rules/damage.ts'
import { resolveEnemyDamage } from '../../../rules/enemyDamage.ts'
import { useStore } from '../../../store/useStore.ts'
import { runDomainAction } from '../../../store/domainActions.ts'
import { useSaveStatus } from '../../../store/safeStorage.ts'
import { t } from '../../../i18n/i18n.ts'
import type { PcDamageContext } from '../actions/types.ts'

export function EnemyDamageResolution({ context, blocked }: { context: PcDamageContext; blocked?: boolean }) {
  const pcs = useStore((s) => s.pcs)
  const combat = useStore((s) => s.combat)
  const campaignId = useStore((s) => s.activeCampaignId)
  const failed = useSaveStatus((s) => s.failed)
  const massiveRule = useStore((s) => s.settings.massiveDamage)
  const [resistance, setResistance] = useState<Resistance>('none')
  const [problem, setProblem] = useState('')
  const [receipt, setReceipt] = useState('')
  const target = combat?.adversaries.find((a) => a.id === context.targetId)
  const valid = campaignId === context.campaignId && combat?.id === context.combatId && pcs.some((pc) => pc.id === context.actorId && !pc.dead)
  const applied = combat?.resolvedEventIds?.includes(`damage:${context.eventId}:${context.targetId}`)
  const request = { ...context, resistance, source: context.melee ? 'melee' as const : 'ranged' as const, massiveRule }
  const preview = valid && combat ? resolveEnemyDamage(pcs, combat, request) : undefined
  return <section className="callout stack tight" aria-label={t('Conseguenze del danno')}>
    <strong>{target?.label ?? t('Bersaglio non più disponibile.')} · {context.amount} · {context.damageType}</strong>
    <label>{t('Resistenza')}<select value={resistance} disabled={applied || blocked} onChange={(event) => setResistance(event.target.value as Resistance)}>
      <option value="none">{t('Nessuna resistenza')}</option><option value="resistant">{t('Resistenza (dimezza)')}</option><option value="immune">{t('Immunità')}</option>
    </select></label>
    {preview?.note && <p role="status">{preview.note}</p>}
    {preview?.extraMinions ? <small>{t('Altri gregari entro portata da risolvere al tavolo: {count}', { count: preview.extraMinions })}</small> : null}
    {blocked && <p role="status">{t('Conseguenza speciale già applicata o in corso. Risolvi tramite la capacità selezionata.')}</p>}
    {(!valid || problem || preview?.problem && !applied) && <p role="alert">{problem || preview?.problem || t('Campagna o scontro cambiati. Conserva il risultato e avvia una nuova azione nel contesto attuale.')}</p>}
    {failed && <p role="alert">{t('Salvataggio fallito. Esporta un backup prima di proseguire.')}</p>}
    {receipt && !failed && <p role="status">{receipt}</p>}
    <button className="primary" disabled={!valid || !!preview?.problem || applied || blocked || failed} onClick={() => {
      let note = ''
      const error = runDomainAction((state) => {
        if (state.activeCampaignId !== context.campaignId || state.combat?.id !== context.combatId) return { problem: t('Bersaglio non più disponibile.') }
        const result = resolveEnemyDamage(state.pcs, state.combat, request)
        note = result.note ?? ''
        return result
      })
      if (error) setProblem(error)
      else { setProblem(''); setReceipt(note) }
    }}>{applied ? t('Applicato a {name}', { name: target?.label }) : t('Applica a {name}', { name: target?.label })}</button>
  </section>
}
