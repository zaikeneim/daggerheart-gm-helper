/**
 * Riferimento rapido alle regole per il GM: riassunti scritti per l'app (non testo del manuale),
 * con la terminologia dell'edizione italiana. Ogni scheda può rimandare alla ricerca nel
 * manuale importato tramite `book`.
 */

export type RuleCategory = 'tiri' | 'risorse' | 'combattimento' | 'danni' | 'gm' | 'avversari' | 'riposi' | 'personaggi' | 'varie' | 'hopefear'

export const RULE_CATEGORIES: { key: RuleCategory; label: string }[] = [
  { key: 'tiri', label: 'Tiri' },
  { key: 'risorse', label: 'Speranza e Paura' },
  { key: 'combattimento', label: 'Combattimento' },
  { key: 'danni', label: 'Danni e condizioni' },
  { key: 'gm', label: 'Turno del GM' },
  { key: 'avversari', label: 'Avversari e scontri' },
  { key: 'riposi', label: 'Riposi' },
  { key: 'personaggi', label: 'Morte e livelli' },
  { key: 'varie', label: 'Varie' },
  { key: 'hopefear', label: 'Hope & Fear' },
]

export interface RuleTable {
  head?: string[]
  rows: string[][]
}

export interface RuleEntry {
  id: string
  cat: RuleCategory
  title: string
  /** Parole per la ricerca, anche i termini inglesi */
  tags: string[]
  /** Righe: "• " apre un elenco, **testo** va in grassetto */
  lines: string[]
  table?: RuleTable
  /** Cosa cercare nel manuale importato */
  book?: string
}

export const RULES: RuleEntry[] = [
  // --- Tiri -------------------------------------------------------------------
  {
    id: 'tiro-azione',
    cat: 'tiri',
    title: 'Tiro azione',
    tags: ['action roll', 'dadi dualità', 'duality dice', 'difficoltà', 'critico', 'successo', 'fallimento'],
    lines: [
      'Si tira solo se l’esito è incerto e interessante. Il GM sceglie il **tratto** e la **Difficoltà** (anche segreta, ma chiarisce i rischi).',
      '**2d12 Dadi Dualità** (Speranza e Paura) + tratto + modificatori. Totale ≥ Difficoltà = successo.',
      'Esperienze, dadi extra e bonus si dichiarano **prima** di tirare.',
      'Il dado più alto dice se è **con Speranza** o **con Paura**. Dadi uguali = **successo critico**, anche sotto la Difficoltà (conta come con Speranza).',
      'Con Paura o dopo un fallimento il gioco passa al GM, che fa una mossa.',
    ],
    table: {
      head: ['Esito', 'Frase', 'Effetto'],
      rows: [
        ['Successo critico', 'Sì, e di più', '+1 Speranza e rimuovi 1 Stress; in attacco danno critico'],
        ['Successo con Speranza', 'Sì, e…', '+1 Speranza'],
        ['Successo con Paura', 'Sì, ma…', 'GM +1 Paura: costo o complicazione, senza negare il successo'],
        ['Fallimento con Speranza', 'No, ma…', '+1 Speranza; complicazione minore'],
        ['Fallimento con Paura', 'No, e…', 'GM +1 Paura; conseguenza importante'],
      ],
    },
    book: 'tiri azione',
  },
  {
    id: 'tiro-reazione',
    cat: 'tiri',
    title: 'Tiro reazione',
    tags: ['reaction roll', 'salvezza', 'evitare', 'resistere'],
    lines: [
      'Serve a evitare o resistere a un effetto: tratto indicato dal GM, Difficoltà scritta nell’effetto (es. Agilità 14).',
      'Non genera Speranza, Paura né mosse del GM, e **nessuno può aiutare**.',
      'Critico: ignori gli effetti, ma non guadagni Speranza né rimuovi Stress.',
      'Avversari e PNG: d20 contro la Difficoltà; il GM può spendere 1 Paura per aggiungere un’Esperienza. Il critico dell’avversario non dà benefici extra.',
    ],
    book: 'tiri reazione',
  },
  {
    id: 'vantaggio',
    cat: 'tiri',
    title: 'Vantaggio, svantaggio e Aiutare un Alleato',
    tags: ['advantage', 'disadvantage', 'help', 'aiuto', 'd6'],
    lines: [
      'Vantaggio: **+d6** al totale. Svantaggio: **−d6**. Si annullano uno a uno e non si tirano mai insieme.',
      '**Aiutare un Alleato**: chi aiuta spende 1 Speranza, descrive come e tira un d6 di vantaggio. Con più fonti di vantaggio si tiene solo il dado più alto.',
      'PNG con vantaggio o svantaggio: il GM tira un d20 in più e tiene il più alto (o il più basso).',
      'Il GM può dare vantaggio o svantaggio quando la situazione lo giustifica, invece di cambiare la Difficoltà.',
    ],
    book: 'vantaggio e svantaggio',
  },
  {
    id: 'esperienze',
    cat: 'tiri',
    title: 'Esperienze',
    tags: ['experience', 'bonus'],
    lines: [
      'Il giocatore spiega perché l’Esperienza si applica e spende **1 Speranza per ciascuna**: somma il bonus a un tiro azione o reazione.',
      'Se un’Esperienza entra in ogni tiro, il GM può chiedere di restringerla.',
      'Avversari: il GM spende 1 Paura per aggiungere un’Esperienza a un tiro, o la somma alla Difficoltà del tiro di un PG contro di lui.',
    ],
  },
  {
    id: 'tiro-gruppo',
    cat: 'tiri',
    title: 'Tiro di Gruppo',
    tags: ['group action', 'insieme', 'leader'],
    lines: [
      'Più PG fanno la stessa cosa insieme: scelgono un leader, che fa il tiro azione.',
      'Gli altri fanno un tiro reazione ciascuno (anche con tratti diversi): **+1** al leader per ogni successo, **−1** per ogni fallimento.',
    ],
    book: 'tiro di gruppo',
  },
  {
    id: 'tiro-combinato',
    cat: 'tiri',
    title: 'Tiro Combinato',
    tags: ['tag team', 'combo', '3 speranze'],
    lines: [
      'Una volta per sessione ogni giocatore può spendere **3 Speranze** per avviarne uno con un altro PG.',
      'Tirano entrambi, poi scelgono **un solo risultato** valido per tutti e due.',
      'Con Speranza ogni PG coinvolto guadagna 1 Speranza; con Paura il GM guadagna 1 Paura per PG coinvolto.',
      'In attacco, se riescono, sommano i danni (e scelgono il tipo). Conta come un solo tiro per conti alla rovescia e privilegi.',
    ],
    book: 'tiro combinato',
  },
  {
    id: 'attacchi-pg',
    cat: 'tiri',
    title: 'Attacchi e incantesimi dei PG',
    tags: ['attack roll', 'spellcast', 'tiro incantesimo', 'senz’armi', 'unarmed'],
    lines: [
      'Attacco: tiro azione con il tratto dell’arma contro la Difficoltà dell’avversario; se riesce si tirano i danni.',
      'Senz’armi: Forza o Astuzia, **d4 × Competenza** danni fisici.',
      '**Tiro Incantesimo**: usa il tratto da Incantatore della sottoclasse; se infligge danni è anche un attacco. Non si inventano effetti che le carte non danno.',
      'Più bersagli: un solo tiro confrontato con la Difficoltà di ciascuno, danni tirati una volta.',
    ],
    book: 'tiro incantesimo',
  },
  {
    id: 'difficolta',
    cat: 'tiri',
    title: 'Scegliere la Difficoltà',
    tags: ['difficulty', 'dc', 'tiro difficoltà'],
    lines: [
      'Non serve un multiplo di 5; si può restare segreta o dichiararla.',
      'Gradi di successo: per indagini e ricordi, più alto è il risultato più informazioni.',
      'Tiro Difficoltà: per un PNG senza scheda il GM tira d20 + eventuale Esperienza. Contro un avversario vale la Difficoltà della sua scheda (più un’Esperienza pertinente, se ha senso).',
    ],
    table: {
      head: ['Difficoltà', 'Compito'],
      rows: [
        ['5', 'Molto facile'],
        ['10', 'Facile'],
        ['15', 'Media'],
        ['20', 'Difficile'],
        ['25', 'Molto difficile'],
        ['30', 'Quasi impossibile'],
      ],
    },
    book: 'difficoltà dei tiri',
  },

  // --- Speranza e Paura ---------------------------------------------------------
  {
    id: 'speranza',
    cat: 'risorse',
    title: 'Speranza',
    tags: ['hope', 'privilegio della speranza'],
    lines: [
      'Massimo **6** (una casella in meno per ogni cicatrice); si conserva tra le sessioni.',
      'Si guadagna tirando con Speranza (anche fallendo), con i critici, con Prepararsi nei riposi e con alcuni privilegi.',
      '• Aiutare un Alleato: 1',
      '• Usare un’Esperienza: 1 ciascuna',
      '• Tiro Combinato: 3 (una volta a sessione)',
      '• Privilegio della Speranza della classe: 3',
    ],
    book: 'usare la speranza',
  },
  {
    id: 'paura',
    cat: 'risorse',
    title: 'Paura',
    tags: ['fear', 'gm', 'riserva'],
    lines: [
      'A inizio campagna il GM ha Paura pari al numero di PG; massimo **12**; si conserva tra le sessioni ed è **visibile ai giocatori**.',
      '+1 per ogni tiro con Paura dei PG; riposo breve +1d4; riposo lungo +1d4 + numero di PG.',
      'Spendere 1 Paura per:',
      '• interrompere i giocatori e fare una mossa',
      '• fare una mossa aggiuntiva (es. rendere protagonista un altro avversario)',
      '• usare una caratteristica di Paura di un avversario o di un ambiente (al costo indicato)',
      '• aggiungere l’Esperienza di un avversario a un tiro',
      'Troppa Paura (oltre 10)? Agisci per primo, spendine una a ogni turno, parti col botto o, a ogni attacco mancato, rendi protagonista un altro avversario.',
    ],
    table: {
      head: ['Scena', 'Paura da spendere'],
      rows: [
        ['Incidentale (riposo, acquisti, informazioni)', '0–1'],
        ['Minore (viaggio, piccola scaramuccia)', '1–3'],
        ['Normale (battaglia con obiettivo, trattativa tesa)', '2–4'],
        ['Maggiore (Solitario o Condottiero, svolta di un PG)', '4–8'],
        ['Climax (nemico finale, grande battaglia)', '6–12'],
      ],
    },
    book: 'spendere la paura',
  },
  {
    id: 'mossa-paura',
    cat: 'risorse',
    title: 'Mosse con Paura improvvisate',
    tags: ['fear move', 'improvvisare'],
    lines: [
      'Spendi Paura quando la mossa sarebbe altrimenti arbitraria o troppo potente: così i giocatori capiscono la portata.',
      'Una mossa con Paura ridefinisce la scena: nuovi avversari senza preavviso, un incantesimo o una trasformazione devastante, un ambiente che si scatena, una fuga impossibile del cattivo.',
    ],
    book: 'mossa con paura',
  },

  // --- Combattimento ------------------------------------------------------------
  {
    id: 'protagonista',
    cat: 'combattimento',
    title: 'Chi agisce: i riflettori',
    tags: ['spotlight', 'protagonista', 'turno', 'iniziativa'],
    lines: [
      'Niente iniziativa: i PG agiscono finché qualcuno **fallisce**, tira **con Paura** o il GM **spende Paura** per interrompere.',
      'Allora il GM rende protagonista un avversario (gratis) e può spendere 1 Paura per ogni avversario in più. Poi il gioco torna ai PG.',
      'Un avversario protagonista di solito:',
      '• si muove entro Ravvicinata e fa l’attacco base',
      '• si muove entro Ravvicinata e usa un’azione',
      '• si libera da una condizione',
      '• si sposta fino a Lontana o Remota',
    ],
    book: 'combattere',
  },
  {
    id: 'distanze',
    cat: 'combattimento',
    title: 'Distanze e movimento',
    tags: ['range', 'melee', 'mischia', 'prossima', 'ravvicinata', 'lontana', 'remota', 'movement', 'griglia'],
    lines: [
      'Durante un tiro azione un PG può muoversi entro **Ravvicinata**. Più lontano, o se muoversi è l’azione principale: **Tiro Agilità** (Difficoltà del GM).',
      'Un avversario si muove entro Ravvicinata come parte della sua azione; fino a Lontana o Remota usando tutta l’azione, senza tiro.',
      'Una portata include quelle più corte. Oltre Remota si è Fuori Portata.',
    ],
    table: {
      head: ['Portata', 'Distanza', 'Griglia da 2,5 cm'],
      rows: [
        ['Mischia', 'a contatto', '1 casella'],
        ['Prossima', '1,5–3 m', '3 caselle'],
        ['Ravvicinata', '3–9 m', '6 caselle'],
        ['Lontana', '9–30 m', '12 caselle'],
        ['Remota', '30–90 m', '13+ caselle'],
      ],
    },
    book: 'distanze',
  },
  {
    id: 'bersagli',
    cat: 'combattimento',
    title: 'Bersagli, gruppi e copertura',
    tags: ['cover', 'line of sight', 'linea di vista', 'oscurità', 'darkness', 'area'],
    lines: [
      'Un gruppo di bersagli sta entro **Prossima** da un punto scelto. Un solo tiro per tutti, danni tirati una volta.',
      '**Copertura** parziale: svantaggio agli attacchi contro chi è coperto. Dietro un muro pieno non si è bersagliabili (ma le esplosioni sì).',
      'Oscurità: Difficoltà più alta o svantaggio.',
    ],
    book: 'copertura',
  },
  {
    id: 'attacchi-gm',
    cat: 'combattimento',
    title: 'Attacchi degli avversari',
    tags: ['adversary attack', 'd20', 'evasione', 'critico'],
    lines: [
      '**d20 + bonus d’attacco** contro l’**Evasione** del PG: pari o superiore colpisce.',
      '20 naturale: colpisce sempre e fa danno critico (massimo dei dadi + tiro normale + modificatore).',
      'Vantaggio o svantaggio: tira un secondo d20 e tieni il migliore o il peggiore.',
      'Più avversari nella stessa mossa: un tiro per ciascuno. Un attacco su più bersagli: un tiro, poi confronta.',
    ],
    book: 'tiri del gm',
  },

  // --- Danni e condizioni -----------------------------------------------------------
  {
    id: 'soglie',
    cat: 'danni',
    title: 'Danni e soglie',
    tags: ['damage', 'thresholds', 'hp', 'pf', 'punti ferita', 'maggiore', 'grave', 'massiccio'],
    lines: [
      'Il danno si confronta con le soglie di chi lo subisce:',
      '• sotto la Maggiore: **1 PF**',
      '• da Maggiore a sotto la Grave: **2 PF**',
      '• da Grave in su: **3 PF**',
      '• regola opzionale: dal doppio della Grave in su, **4 PF** (danno massiccio)',
      'Danno ridotto a 0 o meno: nessun PF. Soglie del PG = soglie dell’armatura + livello; senza armatura: livello e doppio del livello.',
      'Ultimo PF segnato: **mossa finale**.',
    ],
    book: 'soglie di danno',
  },
  {
    id: 'tiro-danni',
    cat: 'danni',
    title: 'Tiro dei danni',
    tags: ['damage roll', 'competenza', 'proficiency', 'critico', 'resistenza', 'immunità', 'danno diretto'],
    lines: [
      'Armi: tanti dadi quanta la **Competenza**; il modificatore fisso si aggiunge una volta sola.',
      '"Usando il tratto da Incantatore": tanti dadi quanto il tratto.',
      'Critico: parti dal **massimo** dei dadi e aggiungi un tiro normale più il modificatore.',
      '**Resistenza**: dimezza (arrotondando per eccesso) prima delle soglie; più fonti uguali non si sommano. **Immunità**: nessun danno. Danno sia fisico sia magico: serve resistenza a entrambi.',
      '**Danno diretto**: non si riduce con le Caselle Armatura.',
    ],
    book: 'determinare i danni',
  },
  {
    id: 'armatura',
    cat: 'danni',
    title: 'Caselle Armatura',
    tags: ['armor slots', 'armor score', 'punteggio armatura'],
    lines: [
      'Il **Punteggio Armatura** è il numero di caselle (massimo 12).',
      'Quando subisci danno puoi marcare **una** casella per attacco: la gravità scende di una soglia (Grave → Maggiore → Minore → nessun PF).',
      'Non funziona contro il danno diretto. Le caselle si liberano con Riparare Armature nei riposi.',
    ],
    book: 'caselle armatura',
  },
  {
    id: 'stress',
    cat: 'danni',
    title: 'Stress',
    tags: ['stress', 'vulnerabile'],
    lines: [
      '6 caselle all’inizio (massimo 12).',
      'Segnata l’ultima: il PG è **Vulnerabile** finché non ne rimuove almeno una.',
      'Se deve segnare Stress ma ha tutto pieno: perde **1 PF** al posto dello Stress.',
      'Non si può usare una mossa che costa Stress senza caselle libere.',
      'Il GM può offrire Stress in cambio di un successo o come complicazione.',
    ],
    book: 'marcare lo stress',
  },
  {
    id: 'condizioni',
    cat: 'danni',
    title: 'Condizioni',
    tags: ['conditions', 'nascosto', 'hidden', 'trattenuto', 'restrained', 'vulnerabile', 'vulnerable', 'temporanea'],
    lines: [
      '**Nascosto**: fuori vista e posizione ignota; attacchi contro di lui con svantaggio. Finisce se viene visto o attacca.',
      '**Trattenuto**: non può muoversi, ma può agire da dove si trova.',
      '**Vulnerabile**: in posizione difficile; tutti gli attacchi contro di lui hanno vantaggio.',
      'La stessa condizione non si applica due volte. Condizione **temporanea**: il PG la toglie con un tiro azione; l’avversario spendendo i riflettori (senza tiro).',
    ],
    book: 'condizioni',
  },
  {
    id: 'caduta',
    cat: 'danni',
    title: 'Caduta, collisioni, acqua',
    tags: ['falling', 'caduta', 'collisione', 'sott’acqua', 'underwater', 'annegare'],
    lines: [
      'Caduta da Prossima: 1d10+3 fisici. Da Ravvicinata: 1d20+5. Da Lontana o Remota: 1d100+15 (o morte, a scelta del GM).',
      'Collisione ad alta velocità: 1d20+5 danni fisici diretti.',
      'Sott’acqua gli attacchi hanno svantaggio. Fiato: conto alla rovescia da 3 o più, avanza a ogni azione; finito, ogni azione costa 1 Stress.',
    ],
    book: 'danni da caduta',
  },

  // --- Turno del GM --------------------------------------------------------------------
  {
    id: 'quando-mossa',
    cat: 'gm',
    title: 'Quando fare una mossa',
    tags: ['gm move', 'mossa del gm'],
    lines: [
      'Puoi fare una mossa quando vuoi, in particolare quando un PG:',
      '• tira con Paura',
      '• fallisce un tiro azione',
      '• fa qualcosa con conseguenze',
      '• ti offre un’occasione d’oro',
      '• ti guarda per sapere cosa succede',
      'Non serve sempre una mossa dura: fai segnare Stress, fai avanzare un evento lontano o rimanda la conseguenza.',
      'Prima di un tiro: offri il successo in cambio di un costo, oppure chiarisci la posta in gioco.',
    ],
    book: 'fare una mossa',
  },
  {
    id: 'conti-alla-rovescia',
    cat: 'gm',
    title: 'Conti alla rovescia',
    tags: ['countdown', 'timer', 'ciclo', 'loop', 'dinamico', 'inseguimento'],
    lines: [
      'Definisci **attivazione**, **avanzamento** ed **effetto**. Scatta quando passa da 1 a 0.',
      '**Standard**: scende di 1 a ogni tiro azione dei PG. **Ciclo**: poi riparte. **Crescente/Decrescente**: riparte da un valore più alto/basso. **Casuale**: valore iniziale tirato (es. 1d6).',
      'A lungo termine: avanza con i riposi. Inseguimenti: due conti, uno per chi insegue e uno per chi fugge.',
    ],
    table: {
      head: ['Esito del tiro', 'Progresso', 'Conseguenza'],
      rows: [
        ['Fallimento con Paura', '—', '−3'],
        ['Fallimento con Speranza', '—', '−2'],
        ['Successo con Paura', '−1', '−1'],
        ['Successo con Speranza', '−2', '—'],
        ['Successo critico', '−3', '—'],
      ],
    },
    book: 'conti alla rovescia',
  },
  {
    id: 'tiro-fato',
    cat: 'gm',
    title: 'Tiro del fato',
    tags: ['fate roll', 'fato', 'sorte', 'caso', 'dado speranza', 'dado paura'],
    lines: [
      'Per ciò che i PG non controllano: un giocatore tira **solo** il Dado Speranza o il Dado Paura.',
      'Nessuno guadagna Speranza o Paura: il dado dà solo il sapore (Speranza = fortuna, Paura = minaccia).',
      'Decidete prima il significato: una soglia («con 4 o meno succede») o una scala (più alto = più grande). Può anche fissare il valore iniziale di un conto alla rovescia.',
      'Nell’app: Tira dadi → Fato.',
    ],
    book: 'tiri del fato',
  },
  {
    id: 'png-caratteristiche',
    cat: 'gm',
    title: 'PNG importanti e alleati',
    tags: ['npc', 'png', 'alleati', 'innesco', 'trigger'],
    lines: [
      'Molti PNG bastano con **nome, descrizione e motivazione**; aggiungi una Difficoltà se i PG potrebbero tirare contro di loro.',
      'PNG alleati in battaglia: niente statistiche, raccontane l’aiuto. Il PG che sfrutta quell’aiuto nella sua prossima azione ha **vantaggio**.',
      'Un PNG ricorrente può avere una **caratteristica** con innesco ed effetto (e a volte una scelta a inizio scontro). Per limitarne l’uso, fai calare un dado a ogni attivazione (d8 → d6 → d4 → esaurito fino al riposo lungo).',
      'Tienine pochi alla volta: sono difficili da seguire in battaglia.',
    ],
    book: 'gestione dei png',
  },
  {
    id: 'regole-opzionali',
    cat: 'gm',
    title: 'Regole opzionali e varianti',
    tags: ['opzionale', 'variante', 'iniziativa', 'gettoni azione', 'action tracker', 'griglia', 'monete', 'house rule'],
    lines: [
      '**Azioni dei protagonisti**: ogni PG ha dei gettoni (consigliati 3) e ne spende uno per tiro azione o azione importante; finiti tutti, si ricaricano.',
      '**Distanze precise**: griglia da 2,5 cm — Mischia 1 casella, Prossima 3, Ravvicinata 6, Lontana 12, Remota 13+.',
      '**Danno massiccio**: danno ≥ doppio della soglia Grave segna 4 PF.',
      '**Monete d’oro**: 10 monete = 1 manciata.',
      'Il manuale **non** prevede ordine di iniziativa: le iniziative a catena, alternata o a ordine fisso sono varianti della casa. Si scelgono in Dati → Regole opzionali.',
    ],
    book: 'regola opzionale',
  },
  {
    id: 'disabilita',
    cat: 'personaggi',
    title: 'Personaggi disabili e adattamenti',
    tags: ['disabilità', 'accessibilità', 'cieco', 'sordo', 'muto', 'sedia a rotelle', 'protesi', 'neurodivergenza'],
    lines: [
      'Nessun incantesimo richiede voce o gesti precisi: la lingua dei segni vale quanto le parole.',
      'Se una carta chiede di **vedere** o **sentire**, cambiate il requisito: un altro senso, una portata precisa («entro Ravvicinata»), un ausilio o un mezzo magico, un mondo accessibile.',
      'Gli ausili (protesi, bastoni, sedie a rotelle anche magiche) fanno parte del mondo; esistono armi-ausilio come la sedia a rotelle da combattimento.',
      'L’aspetto degli effetti si adatta a linee e veli del tavolo. Tutti rispettano gli adattamenti concordati.',
      'Nell’app: Personaggi → Accessibilità e adattamenti suggerisce come riformulare le carte in dotazione.',
    ],
    book: 'modificare abilità e incantesimi',
  },
  {
    id: 'conflitto-pg',
    cat: 'gm',
    title: 'Conflitto tra PG',
    tags: ['pvp', 'conflitto', 'png', 'npc'],
    lines: [
      'Prima parlatene con entrambi i giocatori: il tiro serve solo se diverte tutti, con termini concordati.',
      'Attacco contro un PG: si tira contro la sua Evasione, come per un avversario.',
      'Altre azioni: il bersaglio fa un tiro reazione e il suo totale diventa la Difficoltà da superare per chi agisce.',
    ],
    book: 'conflitto tra pg',
  },

  // --- Avversari e scontri ---------------------------------------------------------
  {
    id: 'punti-battaglia',
    cat: 'avversari',
    title: 'Punti Battaglia',
    tags: ['battle points', 'budget', 'incontro', 'encounter'],
    lines: [
      'Budget: **(3 × PG) + 2**.',
      '−1 scontro più facile o breve · −2 con due o più Solitari · −2 se aggiungi +1d4 (o +2) ai danni di tutti · +1 con avversari di rango inferiore · +1 senza Bruti, Orde, Condottieri o Solitari · +2 scontro più duro o lungo.',
      'Le evocazioni durante lo scontro non si contano.',
    ],
    table: {
      head: ['Costo', 'Avversari'],
      rows: [
        ['1', 'gruppo di Seguaci pari al numero di PG · Controparte · Supporto'],
        ['2', 'Orda · Tiratore · Sicario · Avversario Base'],
        ['3', 'Condottiero'],
        ['4', 'Bruto'],
        ['5', 'Solitario'],
      ],
    },
    book: 'punti battaglia',
  },
  {
    id: 'seguaci-orde',
    cat: 'avversari',
    title: 'Seguaci e Orde',
    tags: ['minion', 'horde', 'seguace', 'orda'],
    lines: [
      '**Seguace (X)**: sconfitto da qualsiasi danno; ogni X danni dell’attacco sconfiggono un altro Seguace entro portata. Attacco in massa: 1 Paura, tiro condiviso, danni sommati.',
      '**Orda (X/PF)**: ogni PF rappresenta X creature; da metà PF segnati in giù usa il danno ridotto indicato.',
    ],
    book: 'seguace',
  },
  {
    id: 'improvvisare',
    cat: 'avversari',
    title: 'Statistiche improvvisate per rango',
    tags: ['improvise', 'rango', 'tier', 'scalare'],
    lines: ['Rango 1 = livello 1 · Rango 2 = 2–4 · Rango 3 = 5–7 · Rango 4 = 8–10.'],
    table: {
      head: ['Rango', 'Attacco', 'Danno', 'Difficoltà', 'Soglie'],
      rows: [
        ['1', '+1', '1d6+2 – 1d12+4', '11', '7/12'],
        ['2', '+2', '2d6+3 – 2d12+4', '14', '10/20'],
        ['3', '+3', '3d8+3 – 3d12+5', '17', '20/32'],
        ['4', '+4', '4d8+10 – 4d12+15', '20', '25/45'],
      ],
    },
    book: 'adattare gli avversari',
  },
  {
    id: 'ambienti',
    cat: 'avversari',
    title: 'Ambienti',
    tags: ['environment', 'esplorazione', 'contesto sociale', 'attraversamento', 'evento'],
    lines: [
      'Tipi: Esplorazione, Contesto Sociale, Attraversamento, Evento. Hanno Difficoltà, impeti e caratteristiche (alcune costano Paura).',
      'Per cambiare rango basta sostituire Difficoltà e danni; salendo di rango aggiungi una caratteristica di Paura se manca.',
    ],
    table: {
      head: ['Rango', 'Danni', 'Difficoltà'],
      rows: [
        ['1', '1d6+1 – 1d8+3', '11'],
        ['2', '2d6+3 – 2d10+2', '14'],
        ['3', '3d8+3 – 3d10+1', '17'],
        ['4', '4d8+3 – 4d10+10', '20'],
      ],
    },
    book: 'utilizzare gli ambienti',
  },

  // --- Riposi ------------------------------------------------------------------------------
  {
    id: 'riposo-breve',
    cat: 'riposi',
    title: 'Riposo breve',
    tags: ['short rest', 'interludio', 'downtime'],
    lines: [
      'Circa un’ora. Ognuno sceglie **2 mosse** (anche la stessa due volte); prima può scambiare carte tra dotazione e riserva.',
      '• Curare Ferite: 1d4 + rango PF (a sé o a un alleato)',
      '• Rimuovere Stress: 1d4 + rango',
      '• Riparare Armature: 1d4 + rango caselle (a sé o a un alleato)',
      '• Prepararsi: +1 Speranza (+2 a testa se lo fanno insieme)',
      'Il GM guadagna **1d4 Paura**. Al massimo tre riposi brevi prima di un lungo; se interrotto, niente benefici.',
    ],
    book: 'riposo breve',
  },
  {
    id: 'riposo-lungo',
    cat: 'riposi',
    title: 'Riposo lungo',
    tags: ['long rest', 'interludio', 'progetto'],
    lines: [
      'Diverse ore, si dorme. **2 mosse** a testa:',
      '• Curare Tutte le Ferite (anche di un alleato)',
      '• Rimuovere Tutto lo Stress',
      '• Riparare Tutte le Armature (anche di un alleato)',
      '• Prepararsi: +1 Speranza (+2 a testa insieme)',
      '• Lavorare a un Progetto: avanza il suo conto alla rovescia (o tiro azione)',
      'Il GM guadagna **1d4 + numero di PG** Paura e può far avanzare un conto alla rovescia a lungo termine. Se interrotto vale come breve.',
      'Tornano disponibili i privilegi "per riposo"; quelli "per riposo lungo" solo qui.',
    ],
    book: 'riposo lungo',
  },
  {
    id: 'dotazione',
    cat: 'riposi',
    title: 'Dotazione e riserva',
    tags: ['loadout', 'vault', 'carte dominio', 'richiamo', 'recall'],
    lines: [
      'Massimo **5 carte** in dotazione (attive); le altre stanno nella riserva.',
      'Scambi gratis all’inizio di un riposo o salendo di livello; in altri momenti costa Stress pari al costo di richiamo.',
      'Un incantesimo attivo resta attivo anche se la carta torna nella riserva.',
    ],
    book: 'dotazione e riserva',
  },

  // --- Morte e livelli ------------------------------------------------------------------
  {
    id: 'mossa-finale',
    cat: 'personaggi',
    title: 'Mossa finale',
    tags: ['death move', 'morte', 'fiammata di gloria', 'evitare la morte', 'rischiare tutto'],
    lines: [
      'Quando un PG segna l’ultimo PF sceglie:',
      '• **Fiammata di Gloria**: un’ultima azione che riesce come critico, poi muore.',
      '• **Evitare la Morte**: sviene (non agisce, non è bersagliabile) finché un alleato non gli cura 1 PF o fino al riposo lungo; tira il dado Speranza: se ≤ livello, prende una **cicatrice**.',
      '• **Rischiare Tutto**: tira i Dadi Dualità. Speranza più alta: resta in piedi e recupera PF e/o Stress pari al dado Speranza. Paura più alta: muore. Critico: recupera tutto.',
    ],
    book: 'mossa finale',
  },
  {
    id: 'cicatrici',
    cat: 'personaggi',
    title: 'Cicatrici e resurrezione',
    tags: ['scar', 'cicatrice', 'resurrezione'],
    lines: [
      'Ogni cicatrice cancella per sempre una casella Speranza. Persa l’ultima, il viaggio del PG finisce.',
      'Una cicatrice può guarire come progetto o ricompensa di una missione. Resuscitare un morto è lungo e costoso (c’è l’incantesimo Resurrezione, Splendore liv. 10).',
    ],
    book: 'cicatrici',
  },
  {
    id: 'livelli',
    cat: 'personaggi',
    title: 'Salire di livello',
    tags: ['level up', 'avanzamenti', 'rango', 'competenza'],
    lines: [
      'Tutto il gruppo sale insieme (spesso ogni 3 sessioni circa).',
      'Tappe ai livelli **2, 5 e 8**: nuova Esperienza a +2 e +1 Competenza; a 5 e 8 si cancellano i segni sui tratti aumentati.',
      'A ogni livello: **2 avanzamenti** dalla scheda (tratti, PF, Stress, Esperienze, Evasione, carte, sottoclasse, Competenza, multiclasse), soglie +1 e una nuova carta dominio di livello pari o inferiore.',
    ],
    book: 'salire di livello',
  },

  // --- Varie ---------------------------------------------------------------------------------
  {
    id: 'oro',
    cat: 'varie',
    title: 'Oro e bottino',
    tags: ['gold', 'loot', 'manciate', 'sacchi', 'borse', 'forzieri', 'monete', 'scorte', 'consumabili'],
    lines: [
      '10 manciate = 1 sacco · 10 sacchi = 1 forziere. Opzionale: 10 monete = 1 manciata.',
      'Bottino: scegli la rarità e somma i d12 indicati, poi guarda la tabella. Comune 1–2d12 · Non comune 2–3d12 · Raro 3–4d12 · Leggendario 4–5d12.',
      'Scorte (consumabili): al massimo 5 dello stesso tipo; di solito non serve tirare per usarle.',
    ],
    book: 'il bottino',
  },
  {
    id: 'costi-medi',
    cat: 'varie',
    title: 'Costi medi ed economia',
    tags: ['prezzi', 'costi', 'economia', 'negozio', 'locanda', 'cavalcatura', 'mercato', 'shop'],
    lines: [
      'Quanto conta l’oro lo decide il tavolo: prezzi e disponibilità vanno adattati a quanto oro distribuisci.',
      'Senza economia: in città ogni PG sceglie uno o due oggetti fra quelli che hanno senso per il luogo, senza pagare.',
      'Equipaggiamento con qualità uniche, proibito o raro in una regione costa di più; ogni mercante può essere generoso o avaro.',
      'Scorte: più generose degli oggetti permanenti; si comprano, si ricevono dai PNG o si trovano nei campi nemici.',
    ],
    table: {
      head: ['Acquisto', 'Oro'],
      rows: [
        ['Cena per il gruppo', '1 manciata'],
        ['Stanza in locanda, una notte', '1 manciata'],
        ['Stanza di lusso, una notte', '1 sacco'],
        ['Passaggio in carrozza', '2 manciate'],
        ['Cavalcatura', '3 sacchi'],
        ['Attrezzi da specialista', '3 manciate'],
        ['Abiti buoni / di lusso', '3 manciate / 1 sacco'],
        ['Armi e armature di rango 1', '1–5 manciate'],
        ['Armi e armature di rango 2', '1–2 sacchi'],
        ['Armi e armature di rango 3', '5–10 sacchi'],
        ['Armi e armature di rango 4', '1–2 forzieri'],
      ],
    },
    book: 'l’economia del mondo',
  },
  {
    id: 'scorciatoie',
    cat: 'varie',
    title: 'Scorciatoie da tastiera dell’app',
    tags: ['tastiera', 'shortcut', 'tasti', 'scorciatoie'],
    lines: [
      '**?** riferimento rapido alle regole · **d** tiri di dado · **Esc** chiude finestre e pannelli.',
      '**1–9, 0** cambiano sezione nell’ordine del menu: 1 Sessione, 2 Scontro, 3 Conti alla rovescia, 4 Campagna, 5 Personaggi, 6 Prepara scontro, 7 Narrativa, 8 Compendio, 9 Regole, 0 Dati.',
      'Le scorciatoie non si attivano mentre scrivi in un campo o con una finestra aperta.',
    ],
  },
  {
    id: 'regole-varie',
    cat: 'varie',
    title: 'Regole generali',
    tags: ['arrotondare', 'rilanciare', 'reroll', 'cumulare', 'stack'],
    lines: [
      'Si arrotonda **per eccesso**.',
      'Rilanciando un dado si tiene il nuovo risultato (salvo indicazioni diverse).',
      'Effetti simultanei: chi li controlla sceglie l’ordine. Non si spende due volte la stessa risorsa sullo stesso privilegio per lo stesso tiro.',
      'Condizioni, vantaggi e svantaggi non si cumulano con se stessi.',
    ],
    book: 'regole aggiuntive',
  },

  // --- Hope & Fear (espansione; nomi italiani tradotti dall'app) ------------------------------
  {
    id: 'hf-classi',
    cat: 'hopefear',
    title: 'Nuove classi',
    tags: ['hope & fear', 'assassin', 'assassino', 'brawler', 'lottatore', 'warlock', 'witch', 'strega', 'classi'],
    lines: [
      'Quattro classi, ognuna con una risorsa da tenere d’occhio al tavolo. Il privilegio della Speranza costa sempre 3 Speranza.',
      'Il GM decide quali opzioni dell’espansione entrano nella campagna; per un gruppo alle prime armi meglio partire dal manuale base.',
    ],
    table: {
      head: ['Classe', 'Domini', 'Evasione / PF', 'Da seguire'],
      rows: [
        ['Assassino', 'Lame + Mezzanotte', '12 / 5', 'Marchiato a Morte su un solo avversario'],
        ['Lottatore', 'Valore + Ossa', '10 / 6', 'Dado Combo; Focus e posizioni (Artista Marziale)'],
        ['Warlock', 'Terrore + Grazia', '11 / 5', 'Favore e Dado Patrono'],
        ['Strega', 'Saggezza + Terrore', '10 / 6', 'Maledizione sugli avversari'],
      ],
    },
    book: 'class features',
  },
  {
    id: 'hf-segnato-malocchio',
    cat: 'hopefear',
    title: 'Marchiare a Morte e Maledizione',
    tags: ['marked for death', 'hex', 'hexed', 'assassino', 'strega', 'paura', 'segnato a morte', 'malocchio'],
    lines: [
      '**Marchiare a Morte** (assassino): conferma un attacco riuscito con un’arma e paga 1 Stress. Danni aggiuntivi pari a rango d4; per i Carnefici d6, oppure d8 con Maestria. Un bersaglio per assassino.',
      'Finisce con un riposo, quando il bersaglio è sconfitto o se **il GM spende Paura pari al rango dell’assassino**.',
      '**Maledizione** (strega): paga 1 Stress e conferma un bersaglio entro Lontana. Penalità a Difficoltà e danni pari al rango; il numero di creature non supera il tratto da incantatore. L’effetto è temporaneo: il GM ne risolve la fine narrativa.',
      'In **+ Effetto** nello scontro, l’attivazione paga prima di applicare e blocca limiti o Stress insufficienti. La modalità distinta **Correzione GM** registra invece un effetto già risolto, con motivazione obbligatoria e senza nuovi costi.',
    ],
    book: 'marked for death',
  },
  {
    id: 'hf-risorse',
    cat: 'hopefear',
    title: 'Favore, Combo e Focus',
    tags: ['favor', 'favore', 'patron', 'patrono', 'combo', 'focus', 'stance', 'posizioni', 'martial artist'],
    lines: [
      '**Favore** (warlock): parte da 3. Si guadagna con un tributo durante il riposo (pari al tratto da incantatore) o prendendolo al posto della Speranza dopo un successo con Speranza. Speso prima di un tiro legato alla sfera del patrono aggiunge il **Dado Patrono** (d6, d8 dal livello 5).',
      '**Colpo combo** (lottatore): dopo i danni di un attacco in Mischia, 1 Stress e si tira il dado Combo finché un risultato non è più basso del precedente; si sommano tutti. Senza armi attive usa il Colpo del Lottatore (d8+d6 con la Competenza su entrambi, +1 Evasione).',
      '**Focus** (Artista Marziale, massimo 6): una volta per riposo si tirano d6 pari all’Istinto e si tiene il più alto. 1 Focus per entrare in una posizione conosciuta; se ne esce con un danno Grave, all’ultimo PF, cambiando posizione o a fine scena.',
    ],
    book: 'favor',
  },
  {
    id: 'hf-trasformazioni',
    cat: 'hopefear',
    title: 'Trasformazioni',
    tags: ['transformations', 'trasformazione', 'demigod', 'semidio', 'ghost', 'fantasma', 'reanimated', 'rianimato', 'shapeshifter', 'mutaforma', 'vampire', 'vampiro', 'werewolf', 'lupo mannaro'],
    lines: [
      'Il GM le concede durante la campagna o alla creazione, dopo averne parlato coi giocatori. Una sola per PG; la carta sta nell’equipaggiamento senza contare nel limite.',
      'Ognuna dà un beneficio e un peso: ricorda al GM lo svantaggio quando entra in gioco.',
    ],
    table: {
      head: ['Trasformazione', 'Beneficio', 'Peso'],
      rows: [
        ['Semidio', '+1 ad azione, reazione e danni', 'Fallendo: 1 Stress o +1 Paura al GM'],
        ['Fantasma', 'Resistente ai danni fisici', 'Doppi danni magici; un compito lo lega al mondo'],
        ['Rianimato', 'Può fallire Rischiare tutto e restare in piedi (PF massimi −1)', 'Libera PF solo con resti di morti recenti'],
        ['Mutaforma', 'Cambia discendenza durante il riposo', 'Una sola caratteristica della discendenza'],
        ['Vampiro', 'Morso; segnalini per un Dado Paura d20', 'Senza segnalini: svantaggio ad azioni e reazioni'],
        ['Lupo mannaro', 'Forma di Lupo: +1d10 ad attacco e danni', 'Speranza costa Stress; all’ultimo Stress la Furia Ululante'],
      ],
    },
    book: 'transformations',
  },
  {
    id: 'hf-terrore',
    cat: 'hopefear',
    title: 'Dominio del Terrore',
    tags: ['dread', 'terrore', 'dominio', 'paura'],
    lines: [
      'Dominio degli incubi di warlock e strega. Molte carte giocano con la **riserva di Paura del GM**: la contano per dare segnalini o bonus, la fanno calare o impediscono di guadagnarla.',
      'Tieni visibile la Paura quando un PG usa queste carte: il valore della riserva cambia il loro effetto.',
    ],
    book: 'dread domain',
  },
  {
    id: 'hf-rovina',
    cat: 'hopefear',
    title: 'Tracciato della Rovina (Journey to Horizon)',
    tags: ['doom track', 'rovina', 'journey to horizon', 'horizon', 'resistenza', 'endurance', 'esagono', 'hex crawl'],
    lines: [
      'A fine sessione il GM segna una casella del rango del gruppo o inferiore e fa accadere il disastro scritto accanto.',
      '**Rango 1**, 5 caselle: a fine riposo lungo la Paura si tira due volte e si tiene il più alto. **Rango 2**, 5 caselle: generando una regione, un 1 sul d20 vale doppio. **Rango 3**, 5 caselle: gli avversari hanno Cuore Oscuro (1 Paura per il vantaggio). **Rango 4**: ogni casella dà Paura pari alle caselle segnate nel rango.',
      '**Resistenza in viaggio** (facoltativa): a fine riposo ogni PG parte da 6. Entrando in un esagono selvaggio tira il dado Speranza: con un risultato pari o inferiore segna 1 Stress, altrimenti la Resistenza scende. A zero è Vulnerabile fino al riposo.',
      'Adottando il modello, l’app crea i tracciati; Paura, Cuore Oscuro e Resistenza si applicano da soli.',
    ],
    book: 'doom track',
  },
  {
    id: 'hf-maledizioni',
    cat: 'hopefear',
    title: 'Maledizioni e rivelazioni (Reign of the Weredragon)',
    tags: ['curse', 'maledizione', 'weredrake', 'pietrificato', 'petrified', 'astromante', 'astromancer', 'weredragon'],
    lines: [
      'Una **maledizione** è una condizione speciale che si toglie solo con la magia: incantesimo, rituale, oggetto, luogo o potere superiore. Scoprire come spezzarla è spesso un’avventura.',
      '**Weredrake**: il PG lascia cadere l’equipaggiamento e diventa un avversario del GM; poi non ricorda nulla. **Pietrificante**: Trattenuto e Vulnerabile, non agisce, +10 alle soglie.',
      '**Rivelazioni dell’Astromante**: i giocatori tirano 5d6 e assegnano un dado a ciascuna delle cinque rivelazioni. Con segreto, alleato e le due chiavi, nel luogo dello scontro finale la regina arriva da sola e più debole.',
    ],
    book: 'curses',
  },
  {
    id: 'hf-caccia',
    cat: 'hopefear',
    title: 'La Caccia e gli indizi liminali (Dark Heart of Andaluria)',
    tags: ['hunt', 'caccia', 'liminal clues', 'indizi', 'mostro', 'andaluria', 'licantropia', 'vampiro', 'lupo mannaro'],
    lines: [
      'Cinque fasi: **Arrivo** (un evento strano), **Indagine** (piste e indizi), **Escalation** (il piano), **Scontro** (bandire, legare o distruggere il mostro), **Epilogo**.',
      'Per creare il mostro: che cos’è, che cosa vuole, dove si trova e come si sconfigge.',
      '**Indizi liminali**: prepara 4–6 indizi senza legarli a un luogo e rivelali dove i PG cercano, adattandoli; una volta detti diventano fatti.',
      'Morsi di vampiri e lupi mannari possono dare la trasformazione, ma solo se il giocatore è d’accordo: la licantropia è un conto alla rovescia a lungo termine (6) che scende a ogni riposo in cui il PG non la contrasta.',
    ],
    book: 'the hunt',
  },
  {
    id: 'hf-castle-high',
    cat: 'hopefear',
    title: 'Volo e campagna meno letale (Castle High)',
    tags: ['castle high', 'volo', 'flight', 'non letale', 'less lethal', 'infermeria'],
    lines: [
      'In volo valgono le normali regole di movimento: entro Ravvicinata come parte di un’azione, oltre serve un tiro. Trattenuto, Vulnerabile, danno Grave o la perdita dell’artefatto possono interrompere il volo.',
      '**Campagna meno letale**: i danni si possono raccontare come non letali e le mosse di morte mandano il PG in infermeria o a casa per un po’. Nell’app si attiva da **Dati → Regole opzionali**.',
    ],
    book: 'flight',
  },
]
