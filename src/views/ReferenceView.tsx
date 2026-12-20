import { GmTables } from '../components/rules/GmTables.tsx'
import { RulesBrowser } from '../components/rules/RulesBrowser.tsx'
import { navigate, useRoute } from '../router.ts'

/** Riferimento alle regole a pagina intera; la stessa ricerca è nel pannello rapido (tasto "?"). */
export function ReferenceView() {
  const openId = useRoute().id
  return (
    <div className="stack">
      <small className="muted">
        Riassunti delle regole più consultate al tavolo, con i termini dell'edizione italiana. Da qualunque schermata premi <kbd>?</kbd> o «Regole» per aprirli in un pannello laterale, <kbd>t</kbd> o «Tabelle» per le tabelle del GM.
      </small>
      <a href="#/academy/tavolo">Consulta l’Academy al tavolo</a>
      <details className="rules-category" open={!openId}>
        <summary>
          <b>Tabelle del GM</b> <span className="muted">(esiti, Difficoltà, mosse, Paura, conti alla rovescia, scontri)</span>
        </summary>
        <GmTables />
      </details>
      <RulesBrowser openId={openId} onOpenChange={(id) => navigate(id ? { view: 'reference', id } : { view: 'reference' }, { replace: true })} />
    </div>
  )
}
