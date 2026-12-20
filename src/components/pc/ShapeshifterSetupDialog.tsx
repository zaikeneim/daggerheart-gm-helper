import { useState } from 'react'
import type { LogEntry } from '../../types.ts'
import { ancestryFeatureIndex, resolvedHeritage, shapeshifterMask } from '../../rules/heritage.ts'
import { configureShapeshifter, type ShapeshifterBaseline } from '../../rules/shapeshifter.ts'
import type { CoreTrackBase } from '../../rules/coreBonuses.ts'
import { usePrintedCards } from '../../storage/printedCards.ts'
import { LOG_LIMIT } from '../../store/core.ts'
import { pcCommandProblem, pcCommandStamp } from '../../store/pcCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { notifyUndoable } from '../ui/undoActions.ts'
import { t } from '../../i18n/i18n.ts'

export default function ShapeshifterSetupDialog({ pcId, onClose }: { pcId: string; onClose: () => void }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === pcId)), { cards } = usePrintedCards()
  const mask = pc?.hf?.transformation === 'shapeshifter' ? shapeshifterMask(pc) : undefined
  const [stamp] = useState(pcCommandStamp), [feature, setFeature] = useState<0 | 1 | ''>(() => mask?.feature ?? '')
  const [baseline, setBaseline] = useState<ShapeshifterBaseline | ''>(''), [problem, setProblem] = useState(''), [done, setDone] = useState('')
  const [numericDraft, setNumericDraft] = useState({ hp: '', stress: '' })
  const pending = pc?.hf?.transformation === 'shapeshifter' && !mask
  const needsBaseline = pending && pc?.coreRules === 'automatic'
  const h = pc ? resolvedHeritage(pc, cards) : null
  const requested = pc && feature !== '' && (!needsBaseline || baseline !== '') ? configureShapeshifter(pc, feature, baseline || undefined) : undefined
  const numericBase: Partial<CoreTrackBase> = {}
  for (const track of requested?.requiredNumericBase ?? []) if (numericDraft[track].trim()) numericBase[track] = Number(numericDraft[track])
  const preview = pc && feature !== '' && requested ? configureShapeshifter(pc, feature, baseline || undefined, numericBase) : undefined
  return <Modal title={t('Mutaforma · prima Maschera')} onClose={onClose}>
    {done ? <div className="stack"><p role="status">{done}</p><p>{t('Per cambiare origine o privilegio durante il gioco, scegli una mossa durante un riposo.')}</p><button onClick={onClose}>{t('Chiudi')}</button></div> : !pc ? <p role="alert">{t('Personaggio non più disponibile.')}</p> : <div className="stack">
      <p>{t('Origine attuale:')}{' '}<b>{pc.ancestry || t('da scegliere')}</b>{t('. Solo una Maschera concede uno solo dei suoi due privilegi.')}</p>
      <p>{pending ? t('Questa scheda non registra la scelta precedente. Registra il privilegio già scelto al tavolo; la configurazione iniziale non consuma una mossa.') : mask ? t('Il privilegio è già registrato. Completa i massimi storici per conservare i valori corretti quando cambi Maschera.') : t('La trasformazione e il suo privilegio iniziale vengono registrati insieme.')}</p>
      <label className="field">{t('Privilegio della Maschera')}<select aria-label={t('Privilegio della Maschera')} disabled={!!mask} value={feature} onChange={(e) => { setFeature(e.target.value === '0' ? 0 : e.target.value === '1' ? 1 : ''); setProblem('') }}><option value="">{t('Scegli…')}</option>{([0, 1] as const).map((i) => <option key={i} value={i}>{t('{n}° privilegio (', { n: i + 1 })}{(h ? ancestryFeatureIndex(h.ancestry, i) : i) === 0 ? t('superiore') : t('inferiore')}){h?.ancestry.features[i].name ? t(' · {name}', { name: h.ancestry.features[i].name }) : ''}</option>)}</select></label>
      {needsBaseline && <>
        <p>{t('Indica se i massimi PF e Stress includono ancora entrambi i privilegi dell’origine oppure sono già stati adeguati al privilegio scelto.')}</p>
        <label className="field">{t('Situazione dei massimi PF e Stress')}<select aria-label={t('Situazione dei massimi PF e Stress')} value={baseline} onChange={(e) => { setBaseline(e.target.value as ShapeshifterBaseline | ''); setProblem('') }}><option value="">{t('Scegli…')}</option><option value="legacy">{t('Includono entrambi i privilegi dell’origine')}</option><option value="alreadyAdjusted">{t('Sono già adeguati al privilegio scelto')}</option></select></label>
      </>}
      {!!requested?.requiredNumericBase?.length && <>
        <p>{t('Il limite di 12 nasconde il massimo precedente. Indica il massimo senza bonus automatici di origine e sottoclasse: escludi Gigante, Umano, Scuola della Guerra e Vendicatore.')}</p>
        {requested.requiredNumericBase.map((track) => <label className="field" key={track}>{t('Massimo')}{' '}{track === 'hp' ? t('PF') : t('Stress')}{' '}{t('senza bonus automatici di origine e sottoclasse')}<input type="number" step={1} value={numericDraft[track]} onChange={(e) => { setNumericDraft({ ...numericDraft, [track]: e.target.value }); setProblem('') }} /></label>)}
      </>}
      {preview?.pc && <p>{t('Massimi dopo la scelta:')}{' '}<b>{t('{hpMax} PF', { hpMax: preview.pc.hpMax })}</b> e <b>{t('{stressMax} Stress', { stressMax: preview.pc.stressMax })}</b>{t('. PF segnati: {hpMarked}; Stress segnato: {stressMarked}', { hpMarked: preview.pc.hpMarked, stressMarked: preview.pc.stressMarked })}.</p>}
      {pc.coreRules !== 'automatic' && <small>{t('I valori gestiti manualmente restano quelli della scheda.')}</small>}
      {(problem || preview?.problem) && <p role="alert">{problem || preview?.problem}</p>}
      <div className="row"><button className="primary" disabled={!preview?.pc} onClick={() => {
        if (done || feature === '') return
        const changed = pcCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const state = useStore.getState(), fresh = state.pcs.find((p) => p.id === pcId)
        if (!fresh) return setProblem(t('Personaggio non più disponibile.'))
        const out = configureShapeshifter(fresh, feature, baseline || undefined, numericBase)
        if (!out.pc) return setProblem(out.problem ?? t('Configurazione non disponibile.'))
        const label = h?.ancestry.features[feature].name || ((h ? ancestryFeatureIndex(h.ancestry, feature) : feature) === 0 ? t('privilegio superiore') : t('privilegio inferiore'))
        const text = t('{name}: Solo una Maschera, {label} di {ancestry}; {mask}, senza consumare una mossa di riposo.', { name: fresh.name, label, ancestry: fresh.ancestry, mask: mask ? t('massimi storici registrati') : t('scelta iniziale registrata') })
        if (out.pc !== fresh) {
          const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'note', text }
          useStore.setState({ pcs: state.pcs.map((p) => p.id === pcId ? out.pc! : p), log: [entry, ...state.log].slice(0, LOG_LIMIT) })
          notifyUndoable(text)
        }
        setDone(t('Maschera registrata: {label}. Massimi: {hpMax} PF, {stressMax} Stress.', { label, hpMax: out.pc.hpMax, stressMax: out.pc.stressMax }))
      }}>{t('Registra Maschera iniziale')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
