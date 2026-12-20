import type { Entry, Source, SourceRef } from './model.ts'

export const game = { id: 'daggerheart', title: 'Daggerheart', edition: 'Pubblicata', language: 'it' } as const

const srd = 'https://www.daggerheart.com/wp-content/uploads/2026/08/DH_SRD_2_2026_08_25.pdf'
const quickstart = 'https://www.daggerheart.com/wp-content/uploads/2025/05/Quickstart-Adventure-5-20-2025.pdf'
const errata = 'https://www.daggerheart.com/wp-content/uploads/2025/09/Daggerheart-Errata-September9th2025.pdf'

export const officialSources: Source[] = [
  { id: 'srd-2', title: 'Daggerheart System Reference Document 2.0', author: 'Rob Hebert (testo SRD)', publisher: 'Darrington Press', system: game.title, edition: game.edition, language: 'en', kind: 'srd', version: '2.0', published: '2026-08', hash: '55d8b92b7e58aa1da99a4a59aa77352483ef4fbda71baddb9af9bfc1f333bd2a', license: 'DPCGL 2.0 (vedi RIGHTS.md)', validated: true, url: srd },
  { id: 'quickstart', title: 'Daggerheart Quickstart Adventure', author: 'Darrington Press (credito della risorsa)', publisher: 'Darrington Press', system: game.title, edition: game.edition, language: 'en', kind: 'quickstart', version: '2025-05-20', published: '2025-05', hash: '4a24b98f4e18e64e6cab8a3a2a05fdfe5372d6239c374f9b99336d2519fd2737', validated: true, url: quickstart },
  { id: 'errata-2025', title: 'Daggerheart Errata Document', author: 'Darrington Press (credito della risorsa)', publisher: 'Darrington Press', system: game.title, edition: game.edition, language: 'en', kind: 'errata', version: '2025-09-09', published: '2025-09-09', hash: '91bfce0cf9ba8dcd362dd5b907891636080902309decfee7d3cba137277f5263', validated: true, url: errata },
]

export function ref(page: number, section: string): SourceRef {
  return { source: 'srd-2', locator: String(page), printed: String(page), section }
}

const rule = (entry: Omit<Entry, 'nature' | 'audience' | 'level'> & Partial<Pick<Entry, 'nature' | 'audience' | 'level'>>): Entry => ({
  nature: 'regola', audience: 'tutti', level: 'base', ...entry,
})

export const entries: Entry[] = [
  rule({
    id: 'conversazione', kind: 'inizio', title: 'La prima scena',
    summary: 'Daggerheart racconta avventure fantasy eroiche attraverso una conversazione tra giocatori e GM.',
    body: 'Ogni giocatore decide che cosa tenta il proprio personaggio. Il Game Master (GM) descrive il mondo, interpreta chi lo abita e rende chiare opportunità e conseguenze. Tutti contribuiscono con domande e idee. Quando un’azione rischiosa o difficile richiede incertezza, i dadi aiutano il gruppo a scoprire che cosa cambia.',
    steps: ['Descrivete luogo, persone e pericolo immediato.', 'Chiarite intenzione e approccio.', 'Risolvete l’azione e descrivete come cambia la scena.', 'Chiedete chi vuole agire ora.'],
    example: 'GM «La piena trascina via la barca. Cosa vuoi salvare?» Ada «I passeggeri. Cerco un anello a cui legare la cima.»',
    caution: 'Mostra abbastanza del mondo perché i giocatori possano fare scelte informate.',
    terms: ['fiction-first', 'spotlight', 'autorità narrativa', 'sessione zero'], related: ['tiro-azione', 'principi-giocatore', 'creazione'],
    refs: [ref(3, 'The Basics'), ref(46, 'Flow of the Game')],
  }),
  rule({
    id: 'regola-oro', kind: 'principio', nature: 'principio ufficiale', title: 'Adattate il gioco insieme',
    summary: 'Le regole servono il tavolo. Le modifiche richiedono l’accordo del gruppo.',
    body: 'Gli autori incoraggiano il gruppo a calibrare le regole sul gioco che desidera e a prendere decisioni ragionevoli quando la procedura lascia dubbi. Chi gioca può spiegare cosa gli serve per capire o sentirsi a proprio agio. Il GM può proporre una decisione provvisoria, spiegarne le conseguenze e riaprire la discussione dopo la scena.',
    example: 'Il gruppo concorda una variante per le cadute prima della prossima esplorazione e la registra nella campagna.',
    caution: 'Controesempio. Cambiare retroattivamente una condizione di successo perché il risultato sorprende il GM.',
    related: ['fato', 'preparare'], refs: [ref(3, 'The Golden Rule; Rulings Over Rules')],
  }),
  rule({
    id: 'principi-giocatore', kind: 'principio', nature: 'principio ufficiale', title: 'Fai spazio agli altri personaggi',
    summary: 'Sostieni il viaggio del tuo personaggio e invita gli altri a mettere in gioco il loro.',
    body: 'I principi del giocatore invitano a costruire il mondo insieme e a scoprire cosa accade durante il gioco. Un invito rivolto a un altro personaggio può trasformare un monologo in una scelta condivisa. Il GM può rivolgere domande a persone diverse e usare le risposte nella scena.',
    example: 'Ada «So annodare questa cima, ma tu conosci il fiume. Dove vuoi che la fissi?»',
    caution: 'Controesempio. Assegnare al personaggio altrui una scelta già presa per lui.',
    related: ['spotlight', 'interpretare'], refs: [ref(46, 'Player Principles & Best Practices')],
  }),
  rule({
    id: 'principi-gm', kind: 'principio', nature: 'principio ufficiale', title: 'Parti e torna alla fiction',
    summary: 'Ogni tiro nasce da una situazione immaginata e produce un cambiamento concreto.',
    body: 'Per il GM, dare peso al tiro significa rendere comprensibile il rischio e usare l’esito per cambiare la scena. Chi gioca può chiarire l’intenzione o cambiare approccio se il rischio proposto non corrisponde a ciò che aveva capito. Le risposte del gruppo possono cambiare il mondo preparato.',
    example: 'Un successo con Paura salva un viandante e lascia la via di ritorno sommersa.',
    caution: 'Controesempio. Dopo un fallimento ripetere lo stesso tiro senza cambiare la situazione.',
    related: ['tiro-azione', 'mosse-gm'], refs: [ref(85, 'GM Principles'), ref(47, 'Failing Forward')],
  }),
  rule({
    id: 'creazione', kind: 'fondamentale', title: 'Leggere e creare la scheda',
    summary: 'Classe, sottoclasse, ascendenza e comunità danno al personaggio capacità e legami con il mondo.',
    body: 'I tratti dicono come il personaggio affronta le azioni. Evasione, soglie, Punti Ferita, Caselle Armatura e Stress aiutano a risolvere i rischi. Le Esperienze portano il passato nelle decisioni presenti. La sottoclasse e le carte dominio forniscono capacità con condizioni e costi propri.',
    steps: ['Scegli classe, sottoclasse e origini.', 'Assegna i tratti e registra difese ed equipaggiamento.', 'Rispondi alle domande sul passato e scrivi le Esperienze.', 'Scegli le carte dominio iniziali e discuti i legami col gruppo.'],
    example: 'Una ex traghettatrice può conoscere gli approdi del fiume, anche quando il suo contributo in una battaglia sarebbe diverso.',
    terms: ['character creation', 'trait', 'scheda', 'ancestry', 'community', 'domain'], related: ['esperienze', 'danni'],
    refs: [ref(4, 'Character Creation'), ref(5, 'Steps 5–7'), ref(6, 'Step 8')],
  }),
  rule({
    id: 'tiro-azione', kind: 'fondamentale', title: 'Tiro azione e dadi Dualità',
    summary: 'Somma due d12 e modificatori. Confronta il totale con la Difficoltà e i due d12 tra loro.',
    body: 'Difficoltà raggiunta o superata significa successo. Il dado più alto indica Speranza o Paura. Con Speranza il personaggio guadagna una Speranza. Con Paura il GM guadagna una Paura. Un fallimento con Speranza ha una conseguenza minore e passa il centro della scena al GM. Il successo con Paura riesce con costo o complicazione e passa il centro della scena al GM. Il fallimento con Paura porta una conseguenza maggiore. I due dadi uguali danno invece successo critico: una Speranza, uno Stress cancellato e gli effetti del critico.',
    steps: ['Dichiara che cosa vuoi ottenere e come.', 'Concorda il tratto e stabilisci la Difficoltà.', 'Applica bonus e dadi aggiuntivi pertinenti.', 'Tira i due d12 e confronta totale, Difficoltà e valori dei dadi.', 'Descrivi come l’esito cambia la scena.'],
    when: 'L’azione è rischiosa, difficile o una capacità richiede un tiro.',
    avoid: 'Il successo è banale o il fallimento non cambierebbe la scena.',
    example: 'Difficoltà 13, Speranza 5, Paura 7 e tratto +1. Risultato 13 con Paura: l’azione riesce con una complicazione.',
    caution: 'Controesempio. Trattare un totale sufficiente con Paura come un fallimento.',
    terms: ['action roll', 'duality dice', 'difficolta', 'd12', 'critical success', 'successo parziale', 'success with fear'], related: ['speranza-paura', 'reazioni', 'spotlight'],
    refs: [ref(47, 'Action Rolls'), ref(48, 'Resolve the Outcome')],
  }),
  rule({
    id: 'speranza-paura', kind: 'fondamentale', title: 'Speranza e Paura',
    summary: 'La Speranza alimenta le capacità dei PG. La Paura alimenta mosse e capacità del GM.',
    body: 'La Speranza si conserva tra sessioni, con un massimo di 6 per PG. Si può spendere per aiutare, usare un’Esperienza, avviare un tiro di coppia o pagare una capacità. La riserva del GM arriva a 12 e si conserva anch’essa tra sessioni. Conta come viene generata e a cosa viene destinata.',
    example: 'Quando Ada corre lungo l’argine, un altro PG spende Speranza e spiega come l’aiuta a vedere dove cede il terreno.',
    caution: 'Un tiro di reazione ordinario non assegna queste risorse.',
    terms: ['hope', 'fear', 'help an ally', 'risorse', 'metavaluta'], related: ['esperienze', 'mosse-gm', 'reazioni'],
    refs: [ref(49, 'Hope & Fear'), ref(87, 'Using Fear')],
  }),
  rule({
    id: 'esperienze', kind: 'fondamentale', title: 'Usare un’Esperienza',
    summary: 'Spendi una Speranza per aggiungere il modificatore di un’Esperienza pertinente.',
    body: 'Un’Esperienza descrive una capacità concreta o un passato che entra in gioco in una situazione precisa. Prima del tiro, spiega il collegamento tra l’Esperienza e l’approccio del personaggio.',
    steps: ['Nomina l’Esperienza.', 'Spiega come cambia le possibilità del personaggio.', 'Se pertinente, spendi la Speranza e aggiungi il modificatore.'],
    example: '«Cresciuta sui traghetti» si applica al salvataggio dalla piena. Per convincere il pontefice serve una motivazione diversa.',
    terms: ['experience', 'esperienza'], related: ['creazione', 'speranza-paura'], refs: [ref(5, 'Create Your Experiences'), ref(49, 'Utilize an Experience')],
  }),
  rule({
    id: 'spotlight', kind: 'fondamentale', title: 'Centro della scena (spotlight)',
    summary: 'Il centro della scena segue la conversazione e può passare al GM dopo un tiro.',
    body: 'Dentro o fuori da uno scontro, fate agire chi è coinvolto e create occasioni per chi ha avuto meno spazio. Il GM può fare una mossa quando ottiene il centro della scena. Dopo le azioni del GM, le decisioni tornano ai personaggi.',
    example: 'Mentre la guardiana trattiene il portone, il GM chiede al cartografo che cosa vede oltre il recinto.',
    caution: 'Controesempio. Inserire una rotazione fissa di iniziativa come se fosse la procedura base.',
    terms: ['spotlight', 'iniziativa', 'turn order', 'turno'], related: ['mosse-gm', 'principi-giocatore', 'combattimento'], refs: [ref(46, 'Core Gameplay Loop'), ref(48, 'GM Moves and Adversary Actions')],
  }),
  rule({
    id: 'combattimento', kind: 'fondamentale', title: 'Attacco e scontro',
    summary: 'Un attacco riuscito apre la risoluzione del danno. La scena continua secondo ciò che accade.',
    body: 'Un PG risolve l’attacco con un tiro azione usando il tratto indicato dalla fonte dell’attacco. Un avversario usa un d20 con il suo modificatore contro l’Evasione del bersaglio. Un successo del PG può portare Paura anche quando infligge danni.',
    steps: ['Identifica bersagli e portata.', 'Risolvi il tiro contro la Difficoltà o l’Evasione pertinente.', 'Se colpisci, calcola il danno e applica soglie, difese ed effetti.'],
    example: 'La guardiana blocca il passaggio al ponte. Al suo successo con Paura il GM fa vedere un secondo avversario sulla riva opposta.',
    terms: ['combat', 'attack roll', 'evasion', 'evasione'], related: ['danni', 'spotlight', 'avversari'], refs: [ref(50, 'Combat; Attacking'), ref(86, 'Adversary Attack Rolls')],
  }),
  rule({
    id: 'danni', kind: 'fondamentale', title: 'Danni, soglie e Stress',
    summary: 'Confronta il danno con le soglie per stabilire i Punti Ferita da segnare.',
    body: 'Un danno positivo sotto la soglia maggiore vale 1 PF. Raggiunta la maggiore vale 2 PF; raggiunta la grave ne vale 3. Danno ridotto a zero o meno non segna PF. Segnare una Casella Armatura può abbassare la gravità di un grado, salvo eccezioni. Segnare l’ultimo Stress rende Vulnerabile finché non se ne cancella almeno uno.',
    example: 'Con soglie 7 e 14, un danno di 9 è maggiore. Una Casella Armatura lo abbassa a minore e si segna 1 PF.',
    caution: 'Controesempio. Sottrarre il numero delle Caselle Armatura dal totale del danno.',
    terms: ['damage thresholds', 'hit points', 'armor slots', 'pf', 'stress'], related: ['condizioni', 'riposo'], refs: [ref(50, 'Hit Points & Damage Thresholds'), ref(50, 'Stress'), ref(72, 'Armor')],
  }),
  rule({
    id: 'condizioni', kind: 'fondamentale', title: 'Condizioni e rimozione',
    summary: 'Nascosto, Trattenuto e Vulnerabile hanno effetti distinti. Leggi la fonte per durata e rimozione.',
    body: 'Nascosto rende svantaggiati i tiri contro il bersaglio. Trattenuto blocca il movimento e lascia agire dalla posizione attuale. Vulnerabile dà vantaggio ai tiri diretti contro il bersaglio. Una condizione temporanea può essere rimossa con una mossa appropriata secondo la procedura del personaggio o dell’avversario.',
    example: 'Ada è Trattenuta da corde incantate. Parla ancora con un alleato mentre decide come liberarsi.',
    terms: ['conditions', 'hidden', 'restrained', 'vulnerable', 'vulnerabile'], related: ['danni', 'vantaggio'], refs: [ref(52, 'Conditions')],
  }),
  rule({
    id: 'riposo', kind: 'fondamentale', title: 'Riposo e progressione',
    summary: 'I riposi danno opzioni di recupero. Il gruppo raggiunge nuovi livelli insieme.',
    body: 'Il riposo breve e quello lungo offrono due scelte di attività per personaggio, con recuperi differenti e conseguenze per la riserva del GM. Ottenere un livello dipende da una tappa narrativa decisa dal GM. Controlla successi di fascia, avanzamenti, soglie e carte dominio.',
    example: 'Dopo la piena i PG si fermano. Una persona aiuta a curare le ferite, un’altra prepara l’equipaggiamento. Il GM verifica le conseguenze del riposo.',
    terms: ['downtime', 'short rest', 'long rest', 'leveling up', 'avanzamento'], related: ['danni', 'speranza-paura'], refs: [ref(52, 'Downtime'), ref(53, 'Leveling Up'), ref(54, 'Advancements')],
  }),
  rule({
    id: 'reazioni', kind: 'avanzata', level: 'intermedio', title: 'Tiri di reazione',
    summary: 'Una reazione risponde a un effetto imminente e segue eccezioni ai normali tiri azione.',
    body: 'La reazione usa la procedura del tiro azione con eccezioni. Non genera Speranza o Paura, non innesca ulteriori mosse GM e non riceve Aiutare un Alleato. Un critico evita anche gli effetti che l’azione infligge in caso di successo della reazione, senza premio di Speranza o Stress.',
    when: 'La fonte dell’effetto richiede esplicitamente un tiro di reazione.',
    example: 'Un getto di vapore impone una reazione. Il dado Paura più alto non fa guadagnare Paura al GM.',
    terms: ['reaction roll', 'tiro reazione', 'salvezza'], prerequisites: ['tiro-azione'], related: ['speranza-paura'],
    refs: [ref(48, 'Reaction Rolls')],
  }),
  rule({
    id: 'vantaggio', kind: 'avanzata', level: 'intermedio', title: 'Vantaggio, svantaggio e aiuto',
    summary: 'Annulla le fonti una per una, poi applica al massimo un dado ordinario.',
    body: 'Il vantaggio aggiunge un d6, lo svantaggio lo sottrae. Dopo la compensazione delle fonti non si sommano più dadi ordinari. Quando più dadi di vantaggio sono applicabili tramite Aiutare un Alleato, il tiro usa il risultato più alto incluso l’eventuale dado di chi agisce.',
    example: 'Tre fonti di vantaggio e una di svantaggio lasciano un solo d6 da aggiungere.',
    terms: ['advantage', 'disadvantage', 'help an ally'], prerequisites: ['tiro-azione', 'speranza-paura'], refs: [ref(49, 'Advantage & Disadvantage')],
  }),
  rule({
    id: 'cooperazione', kind: 'avanzata', level: 'avanzato', title: 'Tiro di gruppo e tiro di coppia',
    summary: 'Nel tiro di gruppo un PG guida. Nel tiro di coppia due PG condividono un esito.',
    body: 'Nel Group Action Roll i partecipanti di supporto fanno reazioni: ciascun successo dà +1 al tiro azione di chi guida e ciascun fallimento dà −1. Nel Tag Team Roll chi lo avvia spende 3 Speranze e può iniziarne uno per sessione. Entrambi tirano; il gruppo sceglie quale tiro applicare alle due azioni. Per gli attacchi, consulta la procedura di danno specifica.',
    example: 'Un solo PG guida il gruppo oltre l’argine usando le indicazioni degli altri. Un tiro di coppia è adatto se due PG vogliono combinare azioni distinte in un unico momento.',
    terms: ['group action roll', 'tag team roll', 'tiro cooperativo'], prerequisites: ['reazioni', 'speranza-paura'], refs: [ref(48, 'Group Action Rolls'), ref(49, 'Tag Team Rolls')],
  }),
  rule({
    id: 'simultanei', kind: 'avanzata', level: 'avanzato', title: 'Effetti simultanei e risorse',
    summary: 'Chi controlla gli effetti sceglie l’ordine quando è incerto.',
    body: 'Condizioni e vantaggio o svantaggio hanno limiti propri. Per il resto, gli effetti possono cumularsi salvo indicazioni diverse. In un singolo tiro non si paga ripetutamente la stessa capacità per potenziarne l’effetto salvo permesso esplicito.',
    example: 'Due conseguenze controllate dal GM arrivano insieme. Il GM dichiara l’ordine prima di applicarle.',
    prerequisites: ['tiro-azione', 'vantaggio'], refs: [ref(53, 'Additional Rules')],
  }),
  rule({
    id: 'fato', kind: 'opzionale', audience: 'gm', level: 'intermedio', nature: 'opzionale ufficiale', title: 'Tiri del fato',
    summary: 'Affida al caso un esito che non dipende dalla capacità di un personaggio.',
    body: 'Il GM stabilisce la posta e come leggere il risultato prima che un giocatore lanci uno dei suoi dadi Dualità. Beneficio: si decide un’incertezza del mondo con una procedura trasparente. Compromesso: l’esito esce in parte dal controllo di tutti.',
    when: 'La decisione è interamente affidata al caso.', avoid: 'Un’azione di un PG dovrebbe usare la normale procedura di risoluzione.',
    example: 'Il GM propone un tiro per sapere se il battello postale è già partito quando i PG arrivano al molo.',
    terms: ['fate rolls', 'tiro fato'], related: ['tiro-azione'], refs: [ref(92, 'Optional GM Mechanics — Fate Rolls')],
  }),
  rule({
    id: 'cadute', kind: 'opzionale', audience: 'gm', level: 'intermedio', nature: 'opzionale ufficiale', title: 'Cadute e collisioni',
    summary: 'Usa una guida alla gravità basata sulla distanza e sulle circostanze.',
    body: 'L’SRD propone tabelle di danno per le cadute e una procedura per collisioni ad alta velocità. Beneficio: gravità coerente in ambienti verticali. Compromesso: alcune distanze possono produrre conseguenze drastiche, quindi rendi evidente il rischio prima della scelta.',
    when: 'Il tavolo adotta questa guida e si verifica una caduta o una collisione pericolosa.',
    example: 'Prima di saltare verso il balcone, i giocatori sanno quale altezza ha la caduta e vedono una via alternativa.',
    terms: ['falling', 'collision damage'], related: ['danni'], refs: [ref(92, 'Falling and Collision Damage')],
  }),
  rule({
    id: 'conflitto-pg', kind: 'opzionale', level: 'intermedio', nature: 'opzionale ufficiale', title: 'Conflitti tra PG',
    summary: 'Concordate insieme il modo di risolvere il conflitto prima di tirare.',
    body: 'I giocatori coinvolti decidono se una risoluzione narrativa basta. Se un tiro è desiderato, un attacco si confronta con l’Evasione del bersaglio. Per un’altra azione, chi agisce supera il risultato della reazione del bersaglio. Esplicitare l’accordo tutela la collaborazione; il tiro può comunque cambiare il rapporto tra i personaggi.',
    example: 'Due PG vogliono prendere decisioni opposte sulla consegna di un sigillo. I giocatori concordano di risolvere la disputa con un dialogo.',
    related: ['reazioni', 'regola-oro'], refs: [ref(92, 'Conflict Between PCs')],
  }),
  rule({
    id: 'interpretare', kind: 'giocatore', audience: 'giocatori', nature: 'suggerimento didattico', title: 'Intenzione, legami e posta',
    summary: 'Dichiara il risultato cercato e fai emergere che cosa conta per il tuo personaggio.',
    body: 'Usa un legame per scegliere come agire quando due obiettivi sono in tensione. Puoi prendere l’iniziativa dichiarando la tua scelta o fare spazio chiedendo a un compagno che cosa vuole tentare. Chiedi che cosa sa il personaggio se il giocatore possiede informazioni ottenute fuori scena.',
    steps: ['Scrivi una persona, un luogo e una promessa che contano.', 'Descrivi un gesto che rivela una priorità.', 'Chiedi a un altro PG come vuole contribuire.'],
    example: 'Ada «Lascio andare il carico per tirare a bordo il mio rivale.» GM «Chi vede il gesto?» Ada «Il suo apprendista. Voglio sapere come reagisce.»',
    caution: 'Un difetto può aprire una scena interessante. Concorda le conseguenze quando coinvolge direttamente un altro PG.',
    related: ['creazione', 'esperienze', 'principi-giocatore'], refs: [ref(46, 'Player Principles & Best Practices')],
  }),
  rule({
    id: 'preparare', kind: 'gm', audience: 'gm', gmOnly: true, nature: 'suggerimento didattico', title: 'Preparare la prima sessione',
    summary: 'Prepara un problema con posta e persone interessate. Lascia aperti soluzione ed esito.',
    body: 'Concorda tono, sensibilità, procedure di pausa e confini. Porta un luogo, due persone con obiettivi incompatibili e una situazione che cambia col tempo. Invita ogni PG a mettere un dettaglio nel mondo. Chiudi chiedendo cosa è piaciuto e quale domanda volete riprendere la prossima volta.',
    steps: ['Allinea aspettative e strumenti di consenso.', 'Prepara una scelta visibile e più vie d’azione.', 'Mostra rischi e opportunità.', 'Chiudi con un breve riscontro dal gruppo.'],
    example: 'GM «Il traghetto partirà a piena. Chi vi aspetta dall’altra parte?» Il legame nominato diventa parte del mondo.',
    caution: 'Abitudine da rivedere. Preparare una sequenza obbligata di azioni o una sola soluzione accettabile.',
    related: ['principi-gm', 'mosse-gm', 'sessione-zero'], refs: [ref(85, 'GM Principles & Practices'), ref(86, 'Pitfalls to Avoid')],
  }),
  rule({
    id: 'mosse-gm', kind: 'gm', audience: 'gm', level: 'intermedio', title: 'Mosse GM e uso della Paura',
    summary: 'Fai muovere il mondo quando l’esito o la situazione te ne dà occasione.',
    body: 'Un fallimento o un tiro con Paura apre spesso una mossa del GM. Anche un’occasione evidente o lo sguardo del tavolo in attesa può richiedere una mossa. Una mossa morbida annuncia una minaccia e lascia spazio alla risposta. Una mossa dura fa avvenire la conseguenza. Puoi spendere Paura per interrompere, fare una mossa aggiuntiva o attivare capacità che la richiedono.',
    example: 'Morbida: l’acqua incrina i sostegni del pontile. Dura: il sostegno cede e la folla rimane isolata.',
    caution: 'Distingui la mossa ottenuta dal normale flusso di gioco dalle capacità che chiedono un costo esplicito.',
    terms: ['gm moves', 'soft move', 'hard move', 'spend fear'], prerequisites: ['tiro-azione'], related: ['speranza-paura', 'avversari'],
    refs: [ref(48, 'GM Moves and Adversary Actions'), ref(86, 'Making Moves'), ref(87, 'Soft and Hard Moves; Using Fear')],
  }),
  rule({
    id: 'avversari', kind: 'gm', audience: 'gm', level: 'intermedio', title: 'Avversari e ambienti',
    summary: 'Usa motivi, tattiche e impulsi per far agire persone, creature e luoghi.',
    body: 'Il blocco dell’avversario fornisce Difficoltà, attacco, soglie, risorse e capacità. Il blocco dell’ambiente offre impulsi, difficoltà e azioni rilevanti per il luogo. Alcune capacità consumano Paura. Chiediti quale comportamento avrebbe senso nella scena prima di scegliere una capacità.',
    example: 'Un avversario che vuole salvare il suo carico può separare i PG dal molo. La corrente è una pressione del luogo, anche quando nessun avversario attacca.',
    terms: ['adversaries', 'environments', 'difficulty', 'stat block'], prerequisites: ['spotlight', 'combattimento'], related: ['mosse-gm'], refs: [ref(93, 'Adversary Stat Blocks'), ref(158, 'Using Environments')],
  }),
  rule({
    id: 'molo', kind: 'esempio', nature: 'esempio originale', title: 'Il molo cede',
    summary: 'Un salvataggio riuscito con Paura mantiene la promessa dell’azione e cambia il problema.',
    body: 'Ada decide di lanciare una cima a un passeggero. Il GM fissa Difficoltà 13 e chiarisce che il pontile è instabile. Ada ottiene 13 con Paura. Il passeggero è salvo. Il GM guadagna Paura e descrive il cedimento del pontile: gli altri passeggeri sono isolati. La scena cambia e il gruppo decide chi può raggiungerli.',
    example: 'Ada «Tiro verso la riva e gli dico di avvolgersi la cima al braccio.» GM «Lo porti in salvo. Il pontile si spezza sotto la corrente. Dove sei quando succede?»',
    caution: 'Alternativa. La barca resta raggiungibile, ma la cima finisce incastrata. La riuscita di Ada resta valida.',
    related: ['tiro-azione', 'mosse-gm'], refs: [ref(47, 'Success with Fear; Failing Forward')],
  }),
  rule({
    id: 'indizio', kind: 'esempio', nature: 'esempio originale', title: 'Una traccia al mercato',
    summary: 'Dai l’informazione evidente e riserva il tiro al rischio che conta.',
    body: 'Il gruppo trova impronte bagnate davanti a una bottega chiusa. La mercante ammette di aver visto qualcuno fuggire, senza tiro. Ada prova a convincerla a fare un nome davanti alle guardie. Il GM esplicita il timore della mercante e chiede il tiro. Un fallimento può farle chiedere un posto sicuro per parlare, lasciando ai PG una scelta.',
    example: 'Ada «Voglio che mi dica chi ha visto.» GM «Può farlo in privato. Se insisti qui, le guardie sentiranno la domanda.»',
    related: ['tiro-azione', 'interpretare'], refs: [ref(46, 'Ask and Answer Questions'), ref(47, 'Action Rolls')],
  }),
  rule({
    id: 'movimento', kind: 'avanzata', level: 'intermedio', title: 'Muoversi sotto pressione',
    summary: 'Una parte del movimento può essere inclusa nell’azione. Distanza e pericolo cambiano la procedura.',
    body: 'Sotto pressione, un PG che sta già effettuando un tiro azione può spostarsi entro distanza Ravvicinata durante l’azione. Per riposizionarsi in sicurezza senza un altro tiro azione, o per spostarsi oltre quella distanza, serve un tiro riuscito di Agilità. Un avversario usa la sua procedura di movimento, che può includere uno spostamento Ravvicinato parte dell’azione.',
    example: 'Ada può attraversare pochi passi di pontile mentre tenta di lanciare la corda. Per raggiungere da sola un rifugio più distante, il GM valuta il tiro di Agilità.',
    terms: ['movement under pressure', 'close range', 'portata'], prerequisites: ['tiro-azione', 'combattimento'], refs: [ref(51, 'Movement Under Pressure')],
  }),
  rule({
    id: 'mosse-morte', kind: 'avanzata', level: 'avanzato', title: 'Ultimo Punto Ferita e mosse di morte',
    summary: 'Quando un PG segna l’ultimo PF, il giocatore sceglie una mossa di morte.',
    body: 'Blaze of Glory concede un’ultima azione con successo critico, soggetta ad approvazione del GM, e conclude la vita del personaggio. Avoid Death lascia il PG privo di sensi e richiede il Dado Speranza per verificare un’eventuale cicatrice. Risk It All usa i dadi Dualità con esiti propri. Per il recupero, le cicatrici e i casi limite, consulta la procedura completa.',
    example: 'Ada vuole sopravvivere e lascia che gli altri la portino al riparo. Sceglie Avoid Death e concorda con il GM come peggiora la situazione.',
    caution: 'Risk It All usa la Dualità, ma non è una normale azione contro una Difficoltà.',
    terms: ['death move', 'blaze of glory', 'avoid death', 'risk it all', 'cicatrice'], prerequisites: ['danni', 'tiro-azione'], refs: [ref(53, 'Death')],
  }),
  rule({
    id: 'conti', kind: 'gm', audience: 'gm', level: 'intermedio', title: 'Conti alla rovescia',
    summary: 'Rendi visibile un cambiamento futuro e fai avanzare il conto quando scatta il suo innesco.',
    body: 'Un conto parte da un valore e risolve il suo effetto a zero. Il conto standard avanza a ogni tiro azione. I conti dinamici di progresso o di conseguenza avanzano in misura diversa in base all’esito del tiro. Stabilisci quale evento innesca o ferma il conto prima che il gruppo decida come intervenire.',
    example: 'A zero la chiusa si apre. Prima che succeda, il gruppo può provare a bloccare la leva o evacuare il molo.',
    terms: ['countdown', 'progress', 'consequence'], prerequisites: ['tiro-azione'], related: ['mosse-gm'], refs: [ref(91, 'Conti alla rovescia')],
  }),
  rule({
    id: 'sottacqua', kind: 'opzionale', audience: 'gm', level: 'intermedio', nature: 'opzionale ufficiale', title: 'Muoversi e combattere sott’acqua',
    summary: 'Un conto tiene traccia del fiato e gli attacchi sott’acqua partono con svantaggio.',
    body: 'Per chi non respira sott’acqua, la procedura opzionale parte da un conto standard a 3 e lo fa avanzare quando il PG agisce. Una mossa GM può farlo avanzare ulteriormente dopo determinati esiti. Quando termina, il PG sott’acqua segna Stress a ogni azione. Beneficio: l’immersione ha una pressione leggibile. Compromesso: più elementi da seguire in una scena già complessa.',
    example: 'Per recuperare una chiave sommersa, Ada considera un’ancora a cui fissare la cima e un alleato che la riporti in superficie.',
    terms: ['underwater', 'hold breath', 'immersione'], related: ['conti', 'vantaggio'], refs: [ref(92, 'Moving and Fighting Underwater')],
  }),
  rule({
    id: 'banchetti', kind: 'opzionale', level: 'avanzato', nature: 'supplemento', title: 'Banchetti come recupero',
    summary: 'La meccanica supplementare Feasts trasforma ingredienti e cucina in scelte di riposo.',
    body: 'In una campagna che adotta Feasts, le attività del riposo per cancellare PF o Stress o ottenere Speranza cedono il posto alla preparazione di un banchetto. Gli ingredienti contribuiscono al gruppo di dadi dei sapori e la procedura determina i benefici. La variante dà peso a esplorazione e cucina, mentre recuperare richiede più preparazione e coordinamento.',
    avoid: 'Il tavolo usa i riposi standard o la campagna ha già un sistema di recupero incompatibile.',
    example: 'Sul fiume trovate spezie e frutti d’argine. Prima di scegliere la sosta, controllate insieme quali ingredienti avete e chi parteciperà alla preparazione.',
    terms: ['feasts', 'make a feast', 'flavor dice', 'cucina'], prerequisites: ['riposo'],
    refs: [ref(192, 'Feasts; Ingredients & Flavors'), ref(193, 'Make a Feast')],
  }),
  rule({
    id: 'dado-probabilita', kind: 'avanzata', level: 'avanzato', nature: 'suggerimento didattico', title: 'Probabilità della Dualità',
    summary: 'Due d12 equi e indipendenti danno 144 coppie possibili e 12 coppie uguali.',
    body: 'Prima di applicare rilanci o regole particolari, la probabilità di un doppio è 12 su 144, cioè 1 su 12. Restano 66 coppie con Speranza maggiore e 66 con Paura maggiore. I modificatori al totale e la Difficoltà possono cambiare il successo ordinario senza cambiare quale dado è maggiore.',
    example: 'Con 4 e 4 hai un critico. Con 3 su Speranza e 5 su Paura hai lo stesso totale dei dadi, ma un tiro con Paura.',
    terms: ['probabilità', 'odds', 'distribuzione'], prerequisites: ['tiro-azione'], refs: [ref(47, 'Action Rolls')],
  }),
]

const gloss = (id: string, title: string, summary: string, body: string, terms: string[], linked: string, refs: SourceRef[] = []): Entry =>
  rule({ id, title, summary, body, terms, refs, kind: 'glossario', nature: refs.length ? 'regola' : 'suggerimento didattico', related: [linked] })

entries.push(
  gloss('fiction-first', 'Fiction-first', 'Partire da ciò che accade nel mondo immaginato.', 'Prima di scegliere un tiro, chiarisci cosa tenta il personaggio. Poi torna alla scena e descrivi l’effetto. Il termine è una spiegazione didattica del principio citato.', ['fiction', 'narrazione'], 'principi-gm', [ref(85, 'Begin and End with the Fiction')]),
  gloss('centro-scena', 'Spotlight', 'L’attenzione del tavolo sulla persona o sul personaggio che guida il momento.', 'Se un personaggio apre il portone e cede la parola al compagno, il centro della scena passa al compagno.', ['centro della scena', 'iniziativa'], 'spotlight', [ref(46, 'Core Gameplay Loop')]),
  gloss('dadi-dualita', 'Dadi Dualità (Duality Dice)', 'I due d12 distinguibili di Speranza e Paura.', 'Un d12 ha dodici facce. Nei normali tiri azione confronti il totale con la Difficoltà e leggi Speranza o Paura dal dado più alto.', ['duality dice', 'hope die', 'fear die', 'd12'], 'tiro-azione', [ref(47, 'Action Rolls')]),
  gloss('posta', 'Posta del tiro', 'Che cosa si può ottenere e che cosa è a rischio.', 'Se corri sul molo, raggiungere la barca è l’obiettivo. Perdere la via di ritorno è un rischio da rendere comprensibile prima del tiro.', ['stakes', 'conseguenze'], 'tiro-azione'),
  gloss('sessione-zero', 'Sessione zero', 'Incontro per preparare il gioco e accordarsi sulle aspettative.', 'Parlate di personaggi, tono e temi delicati. Esempio: accordarsi su come chiedere una pausa durante una scena.', ['session zero', 'consenso', 'sicurezza'], 'preparare'),
  gloss('agency', 'Agency', 'Possibilità effettiva di scegliere e influire sulla storia.', 'Se puoi trattare, aggirare il posto di blocco o tornare indietro e ciascuna scelta cambia le cose, la situazione dà spazio alle tue decisioni.', ['scelta', 'liberta'], 'interpretare'),
  gloss('autorita-narrativa', 'Autorità narrativa', 'Chi può stabilire un fatto nel mondo immaginato.', 'Di norma chi gioca decide le azioni del proprio PG. Il GM descrive il mondo e chiede contributi, per esempio facendo scegliere che cosa ricorda un personaggio del suo porto natale.', ['narrative authority', 'mondo condiviso'], 'conversazione'),
  gloss('metagaming', 'Metagaming', 'Usare informazioni del giocatore nelle scelte del personaggio.', 'Sapere che una sala contiene una trappola perché hai letto l’avventura è diverso dal notare un indizio in gioco. Chiedi al tavolo quale informazione può usare il PG.', ['fuori personaggio', 'metagioco'], 'interpretare'),
)

export const paths = [
  { title: 'Nuovo giocatore', ids: ['conversazione', 'creazione', 'tiro-azione', 'speranza-paura', 'molo', 'interpretare'] },
  { title: 'Giocatore esperto', ids: ['interpretare', 'principi-giocatore', 'esperienze', 'vantaggio', 'cooperazione'] },
  { title: 'Nuovo Game Master', ids: ['conversazione', 'preparare', 'principi-gm', 'tiro-azione', 'spotlight', 'mosse-gm', 'avversari'] },
  { title: 'Game Master esperto', ids: ['mosse-gm', 'avversari', 'conti', 'simultanei', 'fato', 'conflitto-pg'] },
  { title: 'Approfondimento regolamentare', ids: ['danni', 'condizioni', 'riposo', 'reazioni', 'vantaggio', 'cooperazione', 'movimento', 'mosse-morte', 'simultanei', 'dado-probabilita'] },
]
