import { useState } from 'react'
import { parseDice, rollDamage, type DamageRoll } from '../../rules/dice.ts'
import { hasClass } from '../../rules/classAccess.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { umbraHatredAvailable } from '../../rules/umbraHatred.ts'
import { prepareUmbraScarDamage } from '../../rules/umbraScars.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useStore } from '../../store/useStore.ts'
import { signed } from '../../utils.ts'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { t } from '../../i18n/i18n.ts'
import type { SavedResolution } from '../../features/table/actions/types.ts'
import { useFreeRollReceipt } from '../../features/table/rolls/useFreeRollReceipt.ts'
import { useTableDice } from './tableDice.ts'

export function DamageRoller({ inline = false, onReceipt }: { inline?: boolean; onReceipt?: (receipt: SavedResolution) => void } = {}) {
  const addLog = useStore((s) => s.addLog)
  const pcs = usePcsInPlay()
  const umbra = useStore((s) => umbraHatredAvailable(s.campaign))
  const [umbraPcId, setUmbraPcId] = useState(''), [addScars, setAddScars] = useState(false), [scarReport, setScarReport] = useState('')
  const [casterId, setCasterId] = useState('')
  const [rawCardId, setRawCardId] = useState('')
  const [spell, setSpell] = useState(false)
  const [expr, setExpr] = useState('2d8+3')
  const [crit, setCrit] = useState(false)
  const [result, setResult] = useState<DamageRoll | null>(null)
  const [error, setError] = useState('')
  const [physical, setPhysical] = useTableDice()
  const [amount, setAmount] = useState<number | ''>('')
  const { record, validate } = useFreeRollReceipt(onReceipt)

  function roll() {
    const changed = inline && validate()
    if (changed) return setError(changed)
    if (inline && physical && (!Number.isSafeInteger(amount) || Number(amount) < 0)) return setError(t('Danno non valido.'))
    if (!parseDice(expr)) {
      setError(t('Espressione non valida (es. 2d8+3, d20, 1d4+2d6)'))
      return
    }
    let actual = expr
    const s = useStore.getState()
    let scarBonus = 0
    if (addScars) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setError(changed)
      const source = pcsInPlay(s.pcs, s.campaign).find((p) => p.id === umbraPcId)
      if (!umbraHatredAvailable(s.campaign) || !source) return setError(t('Scegli il PG che infligge il danno nel modello L’Era di Umbra attivo.'))
      if (spell && rawCardId && casterId !== source.id) return setError(t('Il PG del bonus Cicatrici deve essere lo Stregone che usa Potere Grezzo.'))
      const planned = prepareUmbraScarDamage(source, s.campaign, actual)
      if (!planned.expression) return setError(planned.problem ?? t('Bonus Cicatrici non disponibile.'))
      actual = planned.expression; scarBonus = planned.bonus!
    }
    if (spell && rawCardId) {
      const spent = useStore.getState().actPcClass(casterId, { kind: 'rawPower', cardId: rawCardId, benefit: 'damage' })
      if (spent.problem) return setError(spent.problem)
      actual = `${actual}+${spent.value ?? 0}`
      setRawCardId('')
    }
    const r = inline && physical ? { expr: actual, total: Number(amount), rolls: [], modifier: Number(amount), bonusFromCrit: 0 } : rollDamage(actual, crit)!
    setError('')
    setResult(r)
    setScarReport(addScars ? t('La Forza dell’Odio: +{scarBonus} dalle Cicatrici già incluso nel totale.', { scarBonus }) : '')
    addLog('roll', t('Danni {actual}{crit} = {total}{addScars}', { actual, crit: crit ? ' (critico)' : '', total: r.total, addScars: addScars ? t(' · La Forza dell’Odio: +{scarBonus} dalle Cicatrici già incluso', { scarBonus }) : '' }))
    record(r.total, t('Danni'), r.expr)
    setAmount('')
  }

  return (
    <div className="stack">
      {inline && <><label><input type="checkbox" checked={physical} onChange={(event) => setPhysical(event.target.checked)} />{t('Dadi tirati al tavolo')}</label>{physical && <label>{t('Danno totale già tirato al tavolo')}<input type="number" min={0} value={amount} onChange={(event) => setAmount(event.target.value === '' ? '' : Number(event.target.value))} /><small>{t('Inserisci il totale completo, inclusi critico e bonus confermati. Nessun dado aggiuntivo viene lanciato.')}</small></label>}</>}
      {umbra && <div className="stack tight"><label><input type="checkbox" checked={addScars} onChange={(e) => setAddScars(e.target.checked)} />{t('Aggiungi le Cicatrici del PG, non incluse nell’espressione')}</label>{addScars && <label className="field">{t('PG che infligge i danni')}<select value={umbraPcId} onChange={(e) => setUmbraPcId(e.target.value)}><option value="">{t('Scegli il PG…')}</option>{pcs.map((p) => <option key={p.id} value={p.id}>{p.name} · {t('{scars} Cicatrici', { scars: p.scars })}</option>)}</select></label>}<small>{t('Per danni del PG, anche senza attacco. Inserisci la base senza questo bonus; i danni già calcolati dal tiro attacco lo includono. Non usare le Cicatrici del Ranger per il danno del suo compagno.')}</small></div>}
      <label><input type="checkbox" checked={spell} onChange={(e) => setSpell(e.target.checked)} />{t('Incantesimo con Potere Grezzo')}</label>
      {spell && <div className="stack tight"><label className="field">{t('Stregone del danno')}<select value={casterId} onChange={(e) => { setCasterId(e.target.value); setRawCardId('') }}><option value="">{t('Scegli il PG…')}</option>{pcs.filter((p) => hasClass(p, 'sorcerer')).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">{t('Carta per il Potere Grezzo')}<select value={rawCardId} onChange={(e) => setRawCardId(e.target.value)}><option value="">{t('Nessuna')}</option>{pcs.find((p) => p.id === casterId)?.domainCards.filter((d) => d.inLoadout && !d.permanentVault).map((d) => <option key={d.id} value={d.id}>{d.card.name}: +{t('{n} danni, poi in riserva', { n: 2 * d.card.level })}</option>)}</select></label><small>{t('Solo per un incantesimo che infligge danni, non per un’arma magica. Il bonus è fisso e non raddoppia con il critico.')}</small></div>}
      <div className="row">
        <input aria-label={t('Espressione danni')} value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => !inline && e.key === 'Enter' && roll()} />
        <label>
          <input type="checkbox" checked={crit} onChange={(e) => setCrit(e.target.checked)} />{' '}{t('Critico (massimo + tiro)')}
        </label>
      </div>
      <div className="row tight">
        {['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '2d6', '1d4+3'].map((d) => (
          <button key={d} className="small" onClick={() => setExpr(d)}>
            {d}
          </button>
        ))}
      </div>
      <button className="primary" onClick={roll}>
        {t('Tira danni')}
      </button>
      {error && <small role="alert" style={{ color: 'var(--danger)' }}>{error}</small>}
      {result && (
        <div className="dice-result" role="status">
          <div>
            {result.rolls.map((d, i) => (
              <span key={i} className="die">
                {d}
              </span>
            ))}
            {result.bonusFromCrit ? <span className="die hope">+{result.bonusFromCrit}</span> : null}
            {result.modifier ? <span className="muted"> {signed(result.modifier)}</span> : null}
          </div>
          <div className="total">{result.total}</div>
          {scarReport && <small>{scarReport}</small>}
        </div>
      )}
    </div>
  )
}
