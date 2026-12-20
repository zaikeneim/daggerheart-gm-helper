import { useState } from 'react'
import { Icon, type IconState, type IconVariant } from './Icon.tsx'
import { ICON_FAMILIES, iconCatalog } from './gameGlyphs.ts'
import { t } from '../../i18n/i18n.ts'

const states: Record<IconState, string> = {
  active: 'Attiva', inactive: 'Inattiva', disabled: 'Disabilitata', warning: 'Avviso', selected: 'Selezionata',
}

export function IconCatalog() {
  const [query, setQuery] = useState('')
  const [family, setFamily] = useState('')
  const [size, setSize] = useState(24)
  const [variant, setVariant] = useState<IconVariant>('outline')
  const [state, setState] = useState<IconState>('active')
  const needle = query.trim().toLocaleLowerCase('it')
  const filtered = iconCatalog.filter((icon) =>
    (!family || family === icon.family) &&
    [icon.name, icon.label, icon.english].some((value) => value.toLocaleLowerCase('it').includes(needle)),
  )

  return (
    <section className="icon-catalog stack" aria-labelledby="icon-catalog-title">
      <header>
        <h2 id="icon-catalog-title">{t('Catalogo delle icone')}</h2>
        <p className="muted">{t('Tavola di sviluppo. Confronta i simboli nel tema corrente per dimensione, variante e stato.')}</p>
      </header>
      <div className="icon-catalog-controls">
        <label>{t('Cerca simbolo')}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Nome italiano, inglese o ID')} />
        </label>
        <label>{t('Famiglia')}
          <select value={family} onChange={(e) => setFamily(e.target.value)}>
            <option value="">{t('Tutte le famiglie')}</option>
            {Object.entries(ICON_FAMILIES).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label>{t('Dimensione')}
          <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {[16, 20, 24, 32].map((n) => <option key={n} value={n}>{t('{n} px', { n })}</option>)}
          </select>
        </label>
        <label>{t('Variante')}
          <select value={variant} onChange={(e) => setVariant(e.target.value as IconVariant)}>
            <option value="outline">{t('Contorno')}</option><option value="filled">{t('Piena, se disponibile')}</option>
          </select>
        </label>
        <label>{t('Stato')}
          <select value={state} onChange={(e) => setState(e.target.value as IconState)}>
            {Object.entries(states).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <p role="status">{filtered.length ? `${filtered.length} ${filtered.length === 1 ? 'simbolo' : 'simboli'}` : t('Nessun simbolo corrispondente.')}</p>
      {Object.entries(ICON_FAMILIES).map(([key, title]) => {
        const icons = filtered.filter((icon) => icon.family === key)
        if (!icons.length) return null
        return (
          <section key={key} aria-label={title}>
            <h3>{title}</h3>
            <ul className="icon-catalog-grid">
              {icons.map((icon) => (
                <li key={icon.name} title={icon.description}>
                  <span className="icon-specimen" style={{ fontSize: size }}><Icon name={icon.name} state={state} variant={variant} /></span>
                  <div>
                    <strong>{icon.label}</strong><small lang="en">{icon.english}</small><code>{icon.name}</code>
                    <details>
                      <summary aria-label={t('Dettagli di {label}', { label: icon.label })}>{t('Dettagli')}</summary>
                      <small>{icon.description} {icon.filled ? t('Contorno e piena.') : t('Contorno.')}</small>
                    </details>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <p className="muted">{t('I simboli di gioco sono disegni originali del progetto. Le icone generiche estendono il set già incluso. I termini del codice originale sono indicati in RIGHTS.md.')}</p>
    </section>
  )
}
