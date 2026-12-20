import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { CAMPAIGN_TEMPLATE_MD } from '../../data/campaignTemplate.ts'
import { formatRoute } from '../../router.ts'
import { downloadText } from '../../utils.ts'
import { SceneLegend } from '../SceneSymbols.tsx'

/** Percorso breve per preparare la prima sessione, sempre consultabile. */
export function CampaignStartGuide() {
  return (
    <details className="panel campaign-start-guide">
      <summary><b>Come avviare una campagna</b> <small className="muted">· dalla sessione zero alla prima scena</small></summary>
      <div className="stack" style={{ marginTop: '0.75rem' }}>
        <p>Parti da ciò che serve al tavolo. Puoi usare un modello di campagna oppure costruire il tuo mondo: il modello è facoltativo e non blocca gli altri passi.</p>
        <ol className="campaign-start-steps">
          <li><a href={formatRoute({ view: 'campaign', tab: 'modello' })}>Scegli il tono</a> — adotta un modello o lascia la campagna senza modello e scrivi un’idea iniziale.</li>
          <li><a href={formatRoute({ view: 'campaign', tab: 'sessione-zero' })}>Fai la sessione zero</a> — concordate protagonisti, obiettivi, temi, linee e veli prima di preparare pericoli. Se volete un cattivo costruito insieme, usate la <a href={formatRoute({ view: 'campaign', tab: 'strumenti' })}>creazione del nemico</a>.</li>
          <li><a href={formatRoute({ view: 'party' })}>Prepara i PG</a> — creali qui o importa le schede; verifica chi giocherà la prima sessione.</li>
          <li><a href={formatRoute({ view: 'campaign', tab: 'avventura' })}>Prepara la prima avventura</a> — bastano un’apertura, una scelta interessante e qualche PNG. Importa un file Markdown se vuoi scene navigabili.</li>
          <li><a href={formatRoute({ view: 'encounters' })}>Prepara uno scontro possibile</a> — non è obbligatorio giocarlo: tieni a portata avversari, ambiente e obiettivi.</li>
          <li><a href={formatRoute({ view: 'session' })}>Vai alla Sessione</a> — scegli la scena corrente, tieni pronti Paura e appunti, poi salva un backup al termine.</li>
        </ol>
        <div className="callout stack tight">
          <b>Un esempio Markdown per tutti</b>
          <small>Un file <code>.md</code> è testo semplice. Usa <code>#</code> per il titolo, <code>## Parte</code> per le parti e <code>### Scena</code> per le scene. Il testo preceduto da <code>&gt;</code> è da leggere ai giocatori. Le intestazioni delle note (per esempio <code>GM:</code>, <code>Chiedi ai giocatori:</code> e <code>Porte aperte:</code>) hanno gli stessi simboli in campagna e in avventura; ometti le sezioni vuote.</small>
          <small>L’avventura inventata «Il Faro Spento» mostra inoltre PNG, luoghi, avversari e ambiente nel formato riconosciuto dall’importatore. Scaricala, modificala e reimportala; non contiene testo del manuale.</small>
          <div className="row tight">
            <button className="small" onClick={() => downloadText('esempio-avventura-daggerheart.md', ADVENTURE_TEMPLATE_MD, 'text/markdown;charset=utf-8')}>Scarica l’esempio di avventura (.md)</button>
            <button className="small ghost" onClick={() => downloadText('esempio-campagna-daggerheart.md', CAMPAIGN_TEMPLATE_MD, 'text/markdown;charset=utf-8')}>Scarica l’esempio di campagna (.md)</button>
          </div>
        </div>
        <details className="scene-symbol-guide">
          <summary>Legenda condivisa per campagne e avventure</summary>
          <p className="muted">Usa questi titoli per le note di scena: simboli e significati non cambiano tra un’avventura importata da sola e una inclusa nella campagna.</p>
          <SceneLegend />
        </details>
      </div>
    </details>
  )
}
