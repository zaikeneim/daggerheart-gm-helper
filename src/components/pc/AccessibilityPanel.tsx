import { useState } from 'react'
import { ACCESS_NEEDS, cardAdaptations, DISABILITY_GUIDE, emptyAccessibility, mobilityWeapons } from '../../rules/accessibility.ts'
import { useStore } from '../../store/useStore.ts'
import type { PC, PcAccessibility } from '../../types.ts'
import { Field } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function AccessibilityPanel({ pc }: { pc: PC }) {
  const weapons = useStore((s) => s.weapons)
  const { updatePc } = useStore.getState()
  const access = pc.accessibility ?? emptyAccessibility()
  const [open, setOpen] = useState(!!pc.accessibility)
  const [guide, setGuide] = useState(false)
  const set = (patch: Partial<PcAccessibility>) => updatePc(pc.id, { accessibility: { ...access, ...patch } })
  const chairs = mobilityWeapons(weapons)
  const cards = pc.domainCards
    .filter((d) => d.inLoadout)
    .map((d) => ({ d, tips: cardAdaptations(d.card.text, access) }))
    .filter((x) => x.tips.length > 0)

  return (
    <div className="panel stack">
      <div className="row between">
        <h3>{t('Accessibilità e adattamenti')}</h3>
        <span className="row tight">
          <button className="small ghost" onClick={() => setGuide(!guide)} aria-expanded={guide}>
            {guide ? t('Nascondi guida') : t('Guida')}
          </button>
          <button className="small ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? t('Chiudi') : t('Apri')}
          </button>
        </span>
      </div>
      {guide && (
        <ul className="muted" style={{ margin: 0 }}>
          {DISABILITY_GUIDE.map((g) => (
            <li key={g}>{g}</li>
          ))}
          <li>{t('Approfondimento: Manuale Base, «Guida aggiuntiva per i giocatori», pp. 82–86.')}</li>
        </ul>
      )}
      {open && (
        <>
          <div className="row tight">
            <small>{t('Capacità diverse:')}</small>
            {ACCESS_NEEDS.map((n) => (
              <label key={n.id} title={n.hint}>
                <input
                  type="checkbox"
                  checked={access.needs.includes(n.id)}
                  onChange={(e) => set({ needs: e.target.checked ? [...access.needs, n.id] : access.needs.filter((x) => x !== n.id) })}
                />{' '}
                {n.label}
              </label>
            ))}
          </div>
          <div className="fields">
            <Field label={t('Come percepisce il mondo')}>
              <input value={access.perceive} placeholder={t('udito, tatto ed ecolocazione')} onChange={(e) => set({ perceive: e.target.value })} />
            </Field>
            <Field label={t('Ausili e strumenti')}>
              <input value={access.aids} placeholder={t('la sedia fluttuante, il bastone runico, il famiglio guida')} onChange={(e) => set({ aids: e.target.value })} />
            </Field>
          </div>
          <Field label={t('Adattamenti di regole concordati')}>
            <textarea rows={2} value={access.adaptations} placeholder={t('«Che puoi vedere» diventa «che puoi sentire entro distanza Ravvicinata»')} onChange={(e) => set({ adaptations: e.target.value })} />
          </Field>
          <Field label={t('Aspetto degli effetti (linee e veli del tavolo)')}>
            <textarea rows={2} value={access.visuals} placeholder={t('Evocare Sciame: petali di fiori invece di insetti')} onChange={(e) => set({ visuals: e.target.value })} />
          </Field>
          {access.needs.includes('mobility') && chairs.length > 0 && (
            <small className="muted">
              {t('Nel compendio ci sono ausili come armi: {join}. Si scelgono dal pannello Equipaggiamento.', { join: chairs.map((w) => w.name).join(', ') })}
            </small>
          )}
          {cards.length > 0 && (
            <div className="stack tight">
              <b>{t('Carte in dotazione da adattare')}</b>
              {cards.map(({ d, tips }) => (
                <details key={d.id}>
                  <summary>
                    {d.card.name} <small className="muted">({tips.map((tip) => ACCESS_NEEDS.find((n) => n.id === tip.need)?.label).join(', ')})</small>
                  </summary>
                  <ul style={{ margin: '0.25rem 0' }}>
                    {tips.flatMap((tip) => tip.suggestions).map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
