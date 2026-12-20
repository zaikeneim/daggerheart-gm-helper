import { useState } from 'react'
import type { PC, PcDomainCard } from '../../types.ts'
import { CORE_CARD_MANUAL, isCoreCard, PROFESSION_SECRETS_RECEIPT } from '../../rules/coreCardRules.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

/** Scelte esplicite per i benefici permanenti e per le schede già corrette a mano. */
export function CoreCardControls({ pc, card }: { pc: PC; card: PcDomainCard }) {
  const [open, setOpen] = useState(false)
  const [two, setTwo] = useState(false)
  const [first, setFirst] = useState(0)
  const [second, setSecond] = useState(1)
  const [alreadyApplied, setAlreadyApplied] = useState(false)
  const [problem, setProblem] = useState('')
  const passive = (['untouchable', 'bareBones', 'armorer', 'standTall'] as const).some((key) => isCoreCard(card.card, key))
  const id = `${CORE_CARD_MANUAL}${card.id}`
  const manual = !!pc.resources?.some((r) => r.id === id && r.current > 0)
  const secrets = isCoreCard(card.card, 'professionSecrets') && !card.permanentVault
  if (!passive && !secrets) return null
  return <div className="stack tight">
    {passive && <><small className="muted">{t('Bonus della carta:')}{' '}{pc.coreRules === 'automatic' ? t('ricalcolato con le statistiche effettive quando applicabile') : t('modalità manuale della scheda')}.</small>
      <label><input type="checkbox" checked={manual} onChange={(e) => {
        const resources = (pc.resources ?? []).filter((r) => r.id !== id)
        if (e.target.checked && resources.length >= 100) return setProblem(t('Serve spazio nelle risorse per conservare questa scelta.'))
        const error = useStore.getState().updatePc(pc.id, { resources: [...resources, ...(e.target.checked ? [{ id, name: t('{name} · bonus già incluso', { name: card.card.name }), source: 'Carta dominio', current: 1, max: 1, refresh: 'manual' as const }] : [])] })
        setProblem(error ?? '')
      }} />{t('Bonus già compreso nei valori manuali')}</label></>}
    {secrets && <button className="small" disabled={pc.resources?.some((r) => r.id === PROFESSION_SECRETS_RECEIPT)} onClick={() => setOpen(true)}>{t('Segreti del Mestiere · scegli benefici permanenti…')}</button>}
    {problem && <p role="alert">{problem}</p>}
    {open && <Modal title={t('Segreti del Mestiere')} onClose={() => setOpen(false)}>
      <p>{t('Scegli gli incrementi permanenti alle Esperienze. Benefici e ritiro della carta vengono conservati insieme.')}</p>
      <label><input type="checkbox" checked={two} onChange={(e) => setTwo(e.target.checked)} />{t('+2 a due Esperienze (altrimenti +3 a una)')}</label>
      <label>{t('Prima Esperienza')}<select value={first} onChange={(e) => setFirst(Number(e.target.value))}>{pc.experiences.map((x, i) => <option key={i} value={i}>{x.name} ({x.bonus})</option>)}</select></label>
      {two && <label>{t('Seconda Esperienza')}<select value={second} onChange={(e) => setSecond(Number(e.target.value))}>{pc.experiences.map((x, i) => <option key={i} value={i}>{x.name} ({x.bonus})</option>)}</select></label>}
      <label><input type="checkbox" checked={alreadyApplied} onChange={(e) => setAlreadyApplied(e.target.checked)} />{t('Incrementi già applicati manualmente: registra soltanto il beneficio e il ritiro')}</label>
      <button className="primary" onClick={() => {
        const error = useStore.getState().actPcCard(pc.id, { kind: 'professionSecrets', cardId: card.id, selections: two ? [{ experienceIndex: first, bonus: 2 }, { experienceIndex: second, bonus: 2 }] : [{ experienceIndex: first, bonus: 3 }], confirmed: true, alreadyApplied })
        if (error) setProblem(error)
        else { setProblem(''); setOpen(false) }
      }}>{t('Conferma acquisizione e ritiro')}</button>
    </Modal>}
  </div>
}
