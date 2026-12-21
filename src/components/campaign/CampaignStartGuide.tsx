import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { CAMPAIGN_TEMPLATE_MD } from '../../data/campaignTemplate.ts'
import { formatRoute } from '../../router.ts'
import { downloadText } from '../../utils.ts'
import { SceneLegend } from '../SceneSymbols.tsx'
import { t } from '../../i18n/i18n.ts'

/** Percorso breve per preparare la prima sessione, sempre consultabile. */
export function CampaignStartGuide() {
  return (
    <details className="panel campaign-start-guide">
      <summary><b>{t('Come avviare una campagna')}</b> <small className="muted">{t('· dalla sessione zero alla prima scena')}</small></summary>
      <div className="stack" style={{ marginTop: '0.75rem' }}>
        <p>{t('Parti da ciò che serve al tavolo. Puoi usare un modello di campagna oppure costruire il tuo mondo: il modello è facoltativo e non blocca gli altri passi.')}</p>
        <ol className="campaign-start-steps">
          <li><a href={formatRoute({ view: 'campaign', tab: 'modello' })}>{t('Scegli il tono')}</a>{' '}{t('— adotta un modello o lascia la campagna senza modello e scrivi un’idea iniziale.')}</li>
          <li><a href={formatRoute({ view: 'campaign', tab: 'sessione-zero' })}>{t('Fai la sessione zero')}</a>{' '}{t('— concordate protagonisti, obiettivi, temi, linee e veli prima di preparare pericoli. Se volete un cattivo costruito insieme, usate la')}{' '}<a href={formatRoute({ view: 'campaign', tab: 'strumenti' })}>{t('creazione del nemico')}</a>.</li>
          <li><a href={formatRoute({ view: 'party' })}>{t('Prepara i PG')}</a>{' '}{t('— creali qui o importa le schede; verifica chi giocherà la prima sessione.')}</li>
          <li><a href={formatRoute({ view: 'campaign', tab: 'avventura' })}>{t('Prepara la prima avventura')}</a>{' '}{t('— bastano un’apertura, una scelta interessante e qualche PNG. Importa un file Markdown se vuoi scene navigabili.')}</li>
          <li><a href={formatRoute({ view: 'encounters' })}>{t('Prepara uno scontro possibile')}</a>{' '}{t('— non è obbligatorio giocarlo: tieni a portata avversari, ambiente e obiettivi.')}</li>
          <li><a href={formatRoute({ view: 'session' })}>{t('Vai alla Sessione')}</a>{' '}{t('— scegli la scena corrente, tieni pronti Paura e appunti, poi salva un backup al termine.')}</li>
        </ol>
        <div className="callout stack tight">
          <b>{t('Un esempio Markdown per tutti')}</b>
          <small>{t('Un file')}{' '}<code>.md</code>{' '}{t('è testo semplice. Usa')}{' '}<code>#</code>{' '}{t('per il titolo,')}{' '}<code>{t('## Parte')}</code>{' '}{t('per le parti e')}{' '}<code>{t('### Scena')}</code>{' '}{t('per le scene. Il testo preceduto da')}{' '}<code>&gt;</code>{' '}{t('è da leggere ai giocatori. Le intestazioni delle note (per esempio')}{' '}<code>{t('GM:')}</code>, <code>{t('Chiedi ai giocatori:')}</code> e <code>{t('Porte aperte:')}</code>{t(') hanno gli stessi simboli in campagna e in avventura; ometti le sezioni vuote.')}</small>
          <small>{t('L’avventura inventata «Il Faro Spento» mostra inoltre PNG, luoghi, avversari e ambiente nel formato riconosciuto dall’importatore. Scaricala, modificala e reimportala; non contiene testo del manuale.')}</small>
          <div className="row tight">
            <button className="small" onClick={() => downloadText('esempio-avventura-daggerheart.md', ADVENTURE_TEMPLATE_MD, 'text/markdown;charset=utf-8')}>{t('Scarica l’esempio di avventura (.md)')}</button>
            <button className="small ghost" onClick={() => downloadText('esempio-campagna-daggerheart.md', CAMPAIGN_TEMPLATE_MD, 'text/markdown;charset=utf-8')}>{t('Scarica l’esempio di campagna (.md)')}</button>
          </div>
        </div>
        <details className="scene-symbol-guide">
          <summary>{t('Legenda condivisa per campagne e avventure')}</summary>
          <p className="muted">{t('Usa questi titoli per le note di scena: simboli e significati non cambiano tra un’avventura importata da sola e una inclusa nella campagna.')}</p>
          <SceneLegend />
        </details>
      </div>
    </details>
  )
}
