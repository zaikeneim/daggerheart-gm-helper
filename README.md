# Cuore della Tavola

Strumento desktop indipendente per il GM, con personaggi, campagne, calendario, scontri e schermo giocatori.

Il codice originale è pubblicato con tutti i diritti riservati. I contenuti di gioco e le dipendenze seguono i termini dei rispettivi titolari. [Licenza](LICENSE) · [Diritti](RIGHTS.md) · [Attribuzioni](NOTICE.md)

Installazione Windows, macOS e Linux: [guida](docs/installazione.md). Da sorgenti: Node.js 24 LTS+, `npm ci`, `npm run app:installa`; completare l’installazione PWA dal browser.

Verifiche: `npm test`, `npm run lint`, `npm run build`, `npm run e2e`. I test browser usano Chromium sui runner; su Windows il valore predefinito locale è Edge.

I pacchetti con runtime si preparano con `npm run app:pacchetto`. I dati delle campagne restano nel browser; non aggiungere manuali, backup o contenuti importati al repository.
