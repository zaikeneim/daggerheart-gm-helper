import { APP_LANG_NAMES, appLang, switchAppLang, t, type AppLang } from '../i18n/i18n.ts'

/**
 * Lingua dell'interfaccia di questo dispositivo. L'etichetta è nelle due lingue, così si trova anche senza leggere
 * quella attuale; il cambio ricarica la pagina (i dati sono già salvati).
 */
export function LanguagePicker() {
  return (
    <label className="field">
      <span>Lingua · Language</span>
      <select value={appLang()} onChange={(e) => switchAppLang(e.target.value as AppLang)}>
        {Object.entries(APP_LANG_NAMES).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <small className="muted">{t('Vale per questo dispositivo. I testi letti dai PDF restano nella lingua del file.')}</small>
    </label>
  )
}
