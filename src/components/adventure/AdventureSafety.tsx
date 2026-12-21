import { activeAdventure } from '../../rules/adventure.ts'
import { useStore } from '../../store/useStore.ts'
import { useAdventureDoc } from './adventureHooks.ts'
import { AdventureText } from './AdventureText.tsx'
import { t } from '../../i18n/i18n.ts'

/**
 * Sessione zero: temi sensibili e domande dell'avventura attiva. Le risposte vanno
 * nelle stesse risposte della sessione zero (chiave = testo della domanda).
 */
export function AdventureSafety() {
  const link = useStore((s) => activeAdventure(s.campaign))
  const sz = useStore((s) => s.campaign.sessionZero)
  const setCampaign = useStore((s) => s.setCampaign)
  const doc = useAdventureDoc(link?.adventureId)
  if (!link || !doc || (!doc.safety.contentNotes && doc.safety.questions.length === 0)) return null
  const setAnswer = (q: string, text: string) => setCampaign({ sessionZero: { ...sz, answers: { ...sz.answers, [q]: text } } })

  return (
    <section className="panel stack">
      <h3>{t('Dall’avventura «{title}', { title: doc.title })}»</h3>
      {doc.safety.contentNotes && (
        <div className="callout fear">
          <b>{t('Temi sensibili e accordi consigliati')}</b>
          <AdventureText text={doc.safety.contentNotes} />
          <small className="muted">{t('Usali per decidere linee e veli qui sotto.')}</small>
        </div>
      )}
      {doc.safety.questions.map((q) => (
        <label key={q} className="field">
          <span style={{ textTransform: 'none', fontSize: '0.92rem', color: 'var(--text)' }}>{q}</span>
          <textarea rows={2} value={sz.answers[q] ?? ''} onChange={(e) => setAnswer(q, e.target.value)} placeholder={t('Risposte e decisioni del tavolo…')} />
        </label>
      ))}
    </section>
  )
}
