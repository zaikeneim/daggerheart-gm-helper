import { Component, type ErrorInfo, type ReactNode } from 'react'
import { downloadEmergencyBackup } from '../store/backupActions.ts'
import { copyText } from '../utils.ts'
import { t } from '../i18n/i18n.ts'

interface Props {
  children: ReactNode
  /** «app»: tutta la finestra; «section»: una sola vista, il resto dell'app continua a funzionare */
  scope?: 'app' | 'section'
}

interface State {
  error: Error | null
  copied: boolean | null
}

/** Un errore di render mostra cosa fare invece di lasciare la pagina vuota */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, copied: null }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, copied: null }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Errore nell’interfaccia', error, info.componentStack)
  }

  render(): ReactNode {
    const { error, copied } = this.state
    if (!error) return this.props.children
    const app = this.props.scope === 'app'
    const details = `${error.name}: ${error.message}\n${error.stack ?? ''}`
    return (
      <section className="panel stack" role="alert" style={app ? { margin: '1rem' } : undefined}>
        <h2>{app ? t('L’app si è interrotta per un errore') : t('Questa sezione si è interrotta per un errore')}</h2>
        <p>{t('I dati salvati non sono stati toccati. Puoi riprovare, scaricare un backup d’emergenza o copiare i dettagli per segnalare il problema.')}</p>
        <div className="row">
          <button className="primary" onClick={() => (app ? window.location.reload() : this.setState({ error: null, copied: null }))}>
            {app ? t('Ricarica') : t('Riprova')}
          </button>
          <button onClick={downloadEmergencyBackup}>{t('Scarica un backup d’emergenza')}</button>
          <button className="ghost" onClick={() => void copyText(details).then((ok) => this.setState({ copied: ok }))}>
            {t('Copia i dettagli')}
          </button>
          {copied !== null && <small className="muted">{copied ? t('Dettagli copiati.') : t('Copia non riuscita: selezionali qui sotto.')}</small>}
        </div>
        <details>
          <summary>{t('Dettagli tecnici')}</summary>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{details}</pre>
        </details>
      </section>
    )
  }
}
