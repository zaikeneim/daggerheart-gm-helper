# Installazione desktop: Windows, macOS e Linux

## Da un pacchetto locale

Ogni archivio `cuore-della-tavola-<sistema>-<architettura>.tar.gz` contiene l'app compilata, il server locale e il runtime Node.js della macchina di build. Non richiede npm o Node installati separatamente. Usare il pacchetto del proprio sistema e della propria architettura; non rinominare un archivio Windows per usarlo su macOS o Linux.

1. Estrarre tutta la cartella in un percorso stabile e scrivibile dall'utente.
2. Windows: doppio clic su `Avvia Cuore della Tavola.cmd`.
3. macOS: aprire `Avvia Cuore della Tavola.command`. Se il file non ha il permesso di esecuzione, eseguire `chmod +x "Avvia Cuore della Tavola.command"`. Non disabilitare Gatekeeper o altre protezioni: i pacchetti locali non sono dichiarati firmati o notarizzati.
4. Linux: `sh "Avvia Cuore della Tavola.sh"`. Serve un ambiente desktop con browser; il runtime Linux ufficiale richiede una distribuzione compatibile con la versione di Node incorporata, non Alpine/musl.
5. L'app apre `http://localhost:47821/`. Usare un profilo normale, non anonimo. In Chrome o Edge scegliere **Installa app** dal menu del browser. Su **macOS 14 Sonoma o successivo, Safari 17+**, scegliere **File > Aggiungi al Dock**. Firefox permette di usare l'app ma non offre l'installazione PWA desktop.

La PWA installata compare nelle applicazioni del sistema e si avvia dal proprio collegamento. Attendere che il service worker abbia scaricato la cache iniziale prima dell'uso offline. Il server locale resta nella finestra di avvio; `Ctrl+C` lo chiude. Si chiude anche dopo dieci minuti senza richieste. L'app non è un servizio di rete per gli altri computer: il server accetta soltanto loopback.

Per aggiornare, chiudere il vecchio server, estrarre il nuovo pacchetto e avviarlo. Nell'app accettare **Aggiorna** quando proposto. Non eliminare la cartella del pacchetto mentre il runtime è in esecuzione. La disinstallazione della PWA si esegue dal browser o dal sistema operativo; eliminare il pacchetto locale dopo aver chiuso il server non è un comando di cancellazione delle campagne.

## Dai sorgenti

Prerequisiti: **Node.js 24 LTS o successivo**, npm e browser desktop. Git serve solo per esportare la copia dei sorgenti o per l'installer Windows precedente.

```sh
npm ci
npm run app:installa
```

Questo percorso compila il worktree corrente, incluse le modifiche locali, avvia il server portabile e apre il browser per l'installazione PWA. Per gli avvii successivi senza ricompilare: `npm run app:avvia`.

L'installer Windows precedente `Installa Cuore della Tavola.cmd` resta distinto: usa PowerShell, compila solo `HEAD` e crea i collegamenti e la voce nelle applicazioni di Windows. Non comprende le modifiche non committate e non viene usato dai pacchetti portabili. Il nuovo aggiornamento copia e verifica la build in staging prima di sostituire la cartella dell'app; se la sostituzione fallisce ripristina la precedente.

## Campagne e backup

L'origine resta **`http://localhost:47821`**, per conservare l'archivio del browser. `127.0.0.1`, altre porte, browser o profili hanno archivi distinti anche se il server è lo stesso. Prima di cambiare browser o copiare l'app su un altro computer: **Dati e backup > Esporta backup completo**, poi **Ripristina backup** nella nuova copia. I materiali esclusi dal backup vanno reimportati.

Non inviare backup, manuali e campagne insieme all'app. La copia sorgenti ripulita non include i dati del browser e non autorizza la distribuzione dei contenuti di gioco.

**Academy** si apre dalla barra principale e usa l’archivio IndexedDB della stessa origine. Nella sezione **Progressi** puoi esportare e ripristinare lo studio separatamente. Conserva gli originali dei manuali per reimportarli quando cambi profilo. Il backup della campagna non comprende libreria, revisioni o house rules Academy.

## Creare e verificare un pacchetto

```sh
npm run app:pacchetto
```

Produce cartella e archivio sotto `release/`, con il runtime nativo della macchina corrente, le licenze e le istruzioni. Rifiuta una destinazione già presente e non la sovrascrive. Per un percorso nuovo dopo una build:

```sh
node --use-system-ca scripts/app/package.mjs --out release/prova-nuova
```

Il download del testo della licenza Node usa HTTPS e i certificati del sistema; un errore di rete o licenza interrompe la preparazione, senza omettere gli avvisi. Nei pacchetti prodotti dalla CI, Node proviene dalla distribuzione ufficiale installata da `actions/setup-node`.

La matrice CI comprende Windows, macOS e Linux: test, build, smoke test del runtime incluso e prova browser Chromium. Gli artefatti si caricano soltanto avviando manualmente il workflow, non vengono pubblicate GitHub Releases o siti. La matrice configurata deve ancora essere eseguita sul repository remoto prima di dichiarare verificati tutti i sistemi.

La build assume la radice dell'origine. Non è pronta per GitHub Pages sotto `/nome-repository/`; non usare `vite preview` come server di produzione. Il server locale dedicato evita entrambi i problemi.

Prima di pubblicare qualsiasi artefatto o repository, completare [RIGHTS.md](../RIGHTS.md).
