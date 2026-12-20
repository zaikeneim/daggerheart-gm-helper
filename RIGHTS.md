# Diritti e stato della pubblicazione

Verifica delle fonti sulle condizioni dei contenuti di gioco al 16 novembre 2026.

## Codice originale

Il codice originale è pubblicato con tutti i diritti riservati. Per le condizioni applicabili al codice originale, vedi [LICENSE](LICENSE). Le dipendenze e i contenuti di gioco seguono i termini dei rispettivi titolari.

## Contenuti di gioco e formato dell'app

Daggerheart e Daggerheart: Hope & Fear sono opere e marchi dei rispettivi titolari. L'app contiene implementazioni delle meccaniche, nomi, promemoria e adattamenti; non basta distribuire il codice senza i PDF per risolvere tutti i diritti.

Fonti ufficiali consultate:

- [Darrington Press Community Gaming License e FAQ](https://darringtonpress.com/license/).
- [DPCGL 2.0, PDF ufficiale](https://darringtonpress.com/wp-content/uploads/2026/08/DPCGL_2.0_AUG_26_2026.pdf).
- [Daggerheart SRD 2.0](https://www.daggerheart.com/srd/).

Le sezioni 1.9 e 2.1 della DPCGL limitano i formati autorizzati. La sezione 1.9.1 richiede autorizzazione scritta per VTT fuori dalla lista approvata; non è presente un'autorizzazione generale per applicazioni autonome. Occorre chiarire con Darrington Press il formato di **Cuore della Tavola**, senza presumere che una licenza per documenti stampabili autorizzi un'app, e senza classificare automaticamente questo strumento come VTT.

La sezione 1.9.3 impone ulteriori limiti alla redistribuzione dei modelli di campagna. La sezione 1.5 esclude, tra l'altro, testo esatto dei manuali, illustrazioni e mappe. Le sezioni 2.5 e 4 disciplinano marchi e attribuzione. Le traduzioni editoriali italiane non diventano liberamente redistribuibili perché l'SRD inglese è disponibile.

Per la ridistribuzione di sorgenti o pacchetti, valgono le condizioni dei rispettivi titolari per il formato software, gli adattamenti, la terminologia italiana e gli avvisi di attribuzione. La riserva dei diritti sul codice originale riguarda i contributi di Alessandro Pasi.

## File importati e dati personali

Manuali, carte, campagne, registrazioni e immagini importate dall'utente restano sul suo dispositivo. Il diritto di usarli privatamente non equivale al diritto di pubblicarli. Non aggiungere questi file al repository, alle issue, ai test o ai pacchetti.

Per preparare una copia dei sorgenti senza `.git`, configurazioni degli agenti, piani interni e dati locali, usare `npm run publication:export`. Esaminare comunque la copia risultante. **Non sostituire questa operazione con un push della cronologia del repository di lavoro.** L'esportazione non dichiara risolti i diritti: conserva questo avviso.

## Dipendenze e risorse

React, React DOM e Zustand usano MIT; pdf.js usa Apache-2.0. I pacchetti dell'app includono i testi delle licenze delle dipendenze di produzione e la licenza della versione di Node.js effettivamente incorporata. I testi originali delle licenze restano autorevoli.

La ricerca nelle scansioni usa Tesseract.js e Tesseract.js Core 7.0.0 con i modelli `eng` e `ita` da tessdata_fast 4.1.0, sotto Apache-2.0. I modelli sono compressi per la distribuzione locale. Licenze, avvisi e revisione delle fonti accompagnano il pacchetto. [Avvisi OCR](public/ocr-LICENSE.txt)

Le icone nel repository sono geometriche e non sono state identificate come loghi ufficiali; la verifica automatica non dimostra da sola la loro provenienza. I caratteri tipografici sono quelli del sistema operativo. Non aggiungere loghi, font o illustrazioni ufficiali senza verificarne i termini.

## Installazione e pubblicazione sono verifiche distinte

I pacchetti locali possono essere preparati e provati per uso privato. La matrice CI prova build e runtime sui sistemi disponibili nei runner; configurare la matrice non significa averla già eseguita. Nessuno script di questo repository pubblica automaticamente su GitHub o concede permessi sui contenuti di gioco.
