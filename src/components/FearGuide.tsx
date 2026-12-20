import { useState } from 'react'
import { FEAR_OUTCOMES } from '../data/fearOutcomes.ts'
import { FEAR_BY_SCENE } from '../rules/constants.ts'
import { useStore } from '../store/useStore.ts'
import { pick } from '../utils.ts'
import { t } from '../i18n/i18n.ts'

/** Promemoria operativo: la fascia è il budget della scena, non il costo della proposta. */
export function FearGuide() {
  const fear = useStore((s) => s.fear)
  const changeFear = useStore((s) => s.changeFear)
  const [intensity, setIntensity] = useState(2)
  const [idea, setIdea] = useState<string | null>(null)
  const scene = FEAR_BY_SCENE[intensity]

  return (
    <details className="panel fear-guide">
      <summary><b>{t('Guida alla Paura')}</b> <small className="muted">· {t('{fear} disponibili · quanto spendere e che cosa potrebbe succedere', { fear })}</small></summary>
      <div className="stack" style={{ marginTop: '0.75rem' }}>
        <p className="muted">{t('La fascia suggerisce quanta Paura usare nell’intera scena, non il costo di un singolo effetto. Decidi sempre in base alla storia e lascia ai PG spazio per reagire.')}</p>
        <label className="row tight">
          {t('Peso della scena')}
          <select value={intensity} onChange={(e) => { setIntensity(Number(e.target.value)); setIdea(null) }}>
            {FEAR_BY_SCENE.map((entry, index) => <option key={entry.scene} value={index}>{entry.scene}</option>)}
          </select>
        </label>
        <div className="callout fear">
          <b>{scene.scene}: {t('{range} Paura nell’intera scena', { range: scene.range })}</b>
          <small className="muted">{scene.examples}</small>
        </div>
        <div className="row tight">
          <button onClick={() => setIdea(pick(FEAR_OUTCOMES[intensity]))}>{t('Suggerisci una conseguenza')}</button>
          <button className="fear" disabled={!idea || fear < 1} onClick={() => {
            changeFear(-1, t('mossa narrativa · scena {scene}', { scene: scene.scene.toLowerCase() }))
            setIdea(null)
          }}>{t('Usa la proposta (−1 Paura)')}</button>
        </div>
        {idea && <p className="generated" role="status">{idea}</p>}
        <small className="muted">{t('È uno spunto, non un esito imposto. Interrompere i PG o aggiungere una mossa costa 1 Paura; le caratteristiche di avversari e ambienti usano il costo indicato sulla loro scheda.')}</small>
      </div>
    </details>
  )
}
