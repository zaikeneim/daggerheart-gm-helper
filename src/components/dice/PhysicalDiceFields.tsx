import { useTableDice } from './tableDice.ts'
import { t } from '../../i18n/i18n.ts'

export function PhysicalDiceFields({ physical, first, second, onFirst, onSecond, sides = 20 }: { physical: boolean; first: number | ''; second?: number | ''; onFirst: (value: number | '') => void; onSecond?: (value: number | '') => void; sides?: number }) {
  const [, setPhysical] = useTableDice()
  return <div className="stack tight">
    <label><input type="checkbox" checked={physical} onChange={(event) => setPhysical(event.target.checked)} />{t('Dadi tirati al tavolo')}</label>
    {physical && <div className="row"><label>{t('Risultato fisico')}<input type="number" min={1} max={sides} value={first} onChange={(event) => onFirst(event.target.value === '' ? '' : Number(event.target.value))} /></label>{second !== undefined && onSecond && <label>{t('Secondo risultato fisico')}<input type="number" min={1} max={sides} value={second} onChange={(event) => onSecond(event.target.value === '' ? '' : Number(event.target.value))} /></label>}</div>}
  </div>
}
