import { useMemo, useState } from 'react'
import { adversaryFromProposal, proposeAdversary, type ProposedValue } from '../rules/adversaryBuilder.ts'
import { ADVERSARY_TYPES } from '../rules/constants.ts'
import { blankAdversary } from '../store/factories.ts'
import { useStore } from '../store/useStore.ts'
import type { AdversaryTemplate, AdversaryType, Tier } from '../types.ts'
import { AdversaryEditor } from './AdversaryEditor.tsx'
import { Field, Modal } from './common.tsx'
import { adversaryTypeHint, adversaryTypeLabel, rangeLabel } from '../i18n/labels.ts'
import { t, tn } from '../i18n/i18n.ts'

const DAMAGE_TYPE: Record<string, string> = { phy: t('fisico'), mag: t('magico'), 'phy/mag': t('fisico/magico') }

/**
 * «Nuovo avversario dalle regole»: rango e tipo, poi i valori proposti con la loro origine; si continua nell'editor,
 * dove tutto si corregge e i controlli restano visibili. Il risultato è un avversario homebrew.
 */
export function AdversaryBuilder({ seed, onClose, onSaved }: { seed?: Partial<AdversaryTemplate>; onClose: () => void; onSaved?: (saved: AdversaryTemplate) => void }) {
  const library = useStore((s) => s.adversaries)
  const [tier, setTier] = useState<Tier>(seed?.tier ?? 1)
  const [type, setType] = useState<AdversaryType>(seed?.type ?? 'Standard')
  const [draft, setDraft] = useState<AdversaryTemplate | null>(null)
  const p = useMemo(() => proposeAdversary(tier, type, library), [tier, type, library])

  if (draft) return <AdversaryEditor initial={draft} onClose={onClose} onSaved={onSaved} />

  const show = <T,>(label: string, v: ProposedValue<T> | undefined, format: (value: T) => string = String) =>
    v && (
      <tr key={label}>
        <th scope="row">{label}</th>
        <td>{v.value === undefined || v.value === null ? '—' : format(v.value)}</td>
        <td className="muted">{v.origin}</td>
      </tr>
    )

  return (
    <Modal title={t('Nuovo avversario dalle regole')} onClose={onClose} wide>
      <div className="stack">
        <p className="muted">
          {t('Scegli rango e tipo. I valori vengono dai blocchi ufficiali che hai importato (la mediana di quelli dello stesso rango e tipo) e, se mancano, dalla tabella dei valori improvvisati. Nell’editor tutto si corregge e i controlli segnalano gli scostamenti senza bloccare.')}
        </p>
        <div className="fields">
          <Field label={t('Rango')}>
            <select value={tier} onChange={(e) => setTier(parseInt(e.target.value, 10) as Tier)}>
              {[1, 2, 3, 4].map((item) => (
                <option key={item} value={item}>
                  {t('Rango {t}', { t: item })}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Tipo')}>
            <select value={type} onChange={(e) => setType(e.target.value as AdversaryType)}>
              {ADVERSARY_TYPES.map((item) => (
                <option key={item.type} value={item.type}>
                  {t('{name} ({cost} PB)', { name: adversaryTypeLabel(item.type), cost: item.cost })}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <small className="muted">
          {adversaryTypeLabel(type)}: {adversaryTypeHint(type)}.
        </small>
        <table aria-label={t('Valori proposti')}>
          <caption className="muted" style={{ textAlign: 'left' }}>
            {p.samples ? tn(p.samples, 'Basati su {n} blocco ufficiale di rango {tier}.', 'Basati su {n} blocchi ufficiali di rango {tier}.', { tier }) : t('Nessun blocco ufficiale di questo rango e tipo nel compendio: valori dalla tabella e di partenza.')}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t('Valore')}</th>
              <th scope="col">{t('Proposta')}</th>
              <th scope="col">{t('Fonte')}</th>
            </tr>
          </thead>
          <tbody>
            {show(t('Difficoltà'), p.difficulty)}
            {show(t('Soglia Maggiore'), p.major)}
            {show(t('Soglia Grave'), p.severe)}
            {show(t('PF'), p.hp)}
            {show(t('Stress'), p.stress)}
            {show(t('Attacco'), p.atk, (n) => `${n >= 0 ? '+' : ''}${n}`)}
            {show(t('Danno'), p.damage)}
            {show(t('Tipo di danno'), p.damageType, (item) => DAMAGE_TYPE[item] ?? item)}
            {show(t('Portata'), p.range, (r) => rangeLabel(r))}
            {show(t('Seguace (X)'), p.minionThreshold)}
            {show(t('Orda (X/PF)'), p.hordePerHp)}
            {show(t('Danno a metà PF'), p.hordeDamage)}
          </tbody>
        </table>
        {type === 'Minion' && <small className="muted">{t('Nell’editor trovi anche la caratteristica «Attacco di gruppo», da scrivere con le tue parole.')}</small>}
        <div className="row">
          <button className="primary" onClick={() => setDraft(adversaryFromProposal({ ...blankAdversary(tier, type), ...seed, tier, type }, p))}>
            {t('Continua nell’editor')}
          </button>
          <button onClick={onClose}>{t('Annulla')}</button>
        </div>
      </div>
    </Modal>
  )
}
