import { useState } from 'react'
import type { PC } from '../../types.ts'
import { goldLabel } from '../../rules/equipment.ts'
import { goldStorageNeedsDeposit, goldStorageProblem, type GoldTransferRequest } from '../../rules/goldStorage.ts'
import { applyGoldTransfer } from '../../store/goldStorageActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { t } from '../../i18n/i18n.ts'

export function GoldStoragePanel({ pc, coins }: { pc: PC; coins: boolean }) {
  const [direction, setDirection] = useState<GoldTransferRequest['direction']>('deposit'), [amount, setAmount] = useState(1)
  const [unit, setUnit] = useState<GoldTransferRequest['unit']>('handfuls'), [confirmed, setConfirmed] = useState(false)
  const [problem, setProblem] = useState(''), [stamp, setStamp] = useState(rollCommandStamp)
  const invalid = goldStorageProblem(pc)
  return <details><summary>{t('Oro custodito:')}{' '}{pc.storedGold ? goldLabel(pc.storedGold) : t('nessuno')}</summary><div className="stack tight">
    <small>{t('Il deposito resta fuori dal carico. Conferma al tavolo dove si trova e se puoi raggiungerlo. I trasferimenti conservano tutto l’oro posseduto.')}</small>
    {invalid ? <p role="alert">{invalid}</p> : goldStorageNeedsDeposit(pc) && <p role="status">{t('Trasporti più di un forziere: custodisci parte dell’oro prima di caricarne altro.')}</p>}
    <div className="fields"><label>{t('Trasferimento')}<select aria-label={t('Trasferimento oro')} value={direction} onChange={(e) => { setDirection(e.target.value as GoldTransferRequest['direction']); setConfirmed(false) }}><option value="deposit">{t('Deposita dal carico')}</option><option value="withdraw">{t('Preleva nel carico')}</option></select></label>
      <label>{t('Quantità')}<input aria-label={t('Quantità oro da trasferire')} type="number" min={1} value={amount} onChange={(e) => { setAmount(Number(e.target.value)); setConfirmed(false) }} /></label>
      <label>{t('Unità')}<select aria-label={t('Unità oro da trasferire')} value={unit} onChange={(e) => { setUnit(e.target.value as GoldTransferRequest['unit']); setConfirmed(false) }}>{coins && <option value="coins">{t('Monete')}</option>}<option value="handfuls">{t('Manciate')}</option><option value="bags">{t('Sacchi')}</option><option value="chests">{t('Forzieri')}</option></select></label></div>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo custodia e accesso al deposito per questo trasferimento')}</label>
    <button disabled={!confirmed || !!invalid} onClick={() => { const issue = applyGoldTransfer(stamp, pc.id, { direction, amount, unit, confirmed }); setProblem(issue ?? ''); if (!issue) { setStamp(rollCommandStamp()); setConfirmed(false) } }}>{t('Trasferisci oro')}</button>
    {problem && <p role="alert">{problem}</p>}
  </div></details>
}
