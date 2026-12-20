import type { Combat, PC } from '../../types.ts'
import { hasClass, subclassOf } from '../../rules/classAccess.ts'
import { classStage } from '../../rules/classState.ts'
import { focusTarget, isSlayer, slayerCapacity, slayerPool } from '../../rules/coreTactics.ts'
import type { TacticOptions } from '../../rules/tacticRoll.ts'
import { t } from '../../i18n/i18n.ts'

export function CoreTacticsOptions({ pc, combat, value, onChange, table, hopeSides = 12, fearSides = 12 }: { pc: PC; combat: Combat | null; value: TacticOptions; onChange: (value: TacticOptions) => void; table: boolean; hopeSides?: number; fearSides?: number }) {
  const patch = (v: Partial<TacticOptions>) => onChange({ ...value, ...v })
  const focus = focusTarget(pc, combat)
  return <details className="stack tight"><summary>{t('Tattiche di classe · bersaglio e dadi')}</summary>
    <label className="field">{t('Bersaglio dell’attacco')}<select aria-label={t('Bersaglio dell’attacco')} value={value.targetId} onChange={(e) => patch({ targetId: e.target.value, focusNew: false, focusRetry: false, dominant: false })}><option value="">{t('Non assegnato')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}{focus?.id === a.id ? t(' · Focus') : ''}</option>)}</select></label>
    {hasClass(pc, 'ranger') && <>
      <small>{t('Focus attuale: {n}. La fine temporanea resta una decisione del GM, non un cambio scena automatico.', { n: pc.classState?.rangerFocus?.label ?? 'nessuno' })}</small>
      <label><input type="checkbox" checked={value.focusNew} onChange={(e) => patch({ focusNew: e.target.checked, focusRetry: false })} />{t('1 Speranza prima del tiro: nuovo Focus solo se colpisce')}</label>
      {focus?.id === value.targetId && <label><input type="checkbox" checked={value.focusRetry} onChange={(e) => patch({ focusRetry: e.target.checked, focusNew: false })} />{t('Se fallisce, termina Focus e rilancia solo i Dualità')}</label>}
      {table && value.focusRetry && <label className="field">{t('Possibile rilancio Focus · Speranza d{hopeSides}, Paura d{fearSides}', { hopeSides, fearSides })}<input aria-label={t('Dadi rilancio Focus')} placeholder={t('Es. 10 4')} value={value.retryValues?.join(' ') ?? ''} onChange={(e) => patch({ retryValues: e.target.value.split(/[,;\s]+/).map(Number) as [number, number] })} /></label>}
      {subclassOf(pc, 'ranger') === 'Apripista' && classStage(pc, 'ranger') === 'mastery' && <label><input type="checkbox" checked={value.dominant} onChange={(e) => patch({ dominant: e.target.checked })} />{t('Predatore Dominante: 1 Speranza; se colpisce il Focus, −1 Paura')}</label>}
    </>}
    {isSlayer(pc) && <label><input type="checkbox" checked={value.storeSlayer} onChange={(e) => patch({ storeSlayer: e.target.checked })} />{t('Con Speranza, conserva un d6 invece della Speranza (limite {slayerCapacity}', { slayerCapacity: slayerCapacity(pc) })})</label>}
    {slayerPool(pc) > 0 && <><label className="field">{t('Dadi Sterminatore per l’attacco ({slayerPool} disponibili)', { slayerPool: slayerPool(pc) })}<input aria-label={t('Dadi Sterminatore per attacco')} type="number" min={0} max={slayerPool(pc)} value={value.slayerAttack} onChange={(e) => patch({ slayerAttack: Number(e.target.value) })} /></label>
      {table && value.slayerAttack > 0 && <label className="field">{t('Valori d6 Sterminatore')}<input aria-label={t('Valori d6 Sterminatore')} placeholder={t('Uno per dado')} value={value.slayerValues?.join(' ') ?? ''} onChange={(e) => patch({ slayerValues: e.target.value.split(/[,;\s]+/).map(Number) })} /></label>}
      {isSlayer(pc) && classStage(pc, 'warrior') !== 'foundation' && <label><input type="checkbox" checked={value.rerollOnes} onChange={(e) => patch({ rerollOnes: e.target.checked })} />{t('Rilancia gli 1 dello Sterminatore (1/riposo lungo)')}</label>}
    </>}
  </details>
}
