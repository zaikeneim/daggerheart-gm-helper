import type { TraitKey } from '../types.ts'

/**
 * Tabelle rapide per il GM (cap. 3 del Manuale Base, «Gestire un’Avventura»). Le categorie
 * seguono la struttura del manuale; esempi e formulazioni sono scritti per l'app.
 */

export const DIFFICULTY_LEVELS = [
  { dc: 5, label: 'Molto facile' },
  { dc: 10, label: 'Facile' },
  { dc: 15, label: 'Media' },
  { dc: 20, label: 'Difficile' },
  { dc: 25, label: 'Molto difficile' },
  { dc: 30, label: 'Quasi impossibile' },
] as const

export interface TraitDifficulty {
  trait: TraitKey
  label: string
  /** Tre tipi di azione tipici del tratto */
  actions: [string, string, string]
  /** Un esempio per azione a ogni livello (5, 10 … 30) */
  rows: [string, string, string][]
}

export const DIFFICULTY_BY_TRAIT: TraitDifficulty[] = [
  {
    trait: 'agility',
    label: 'Agilità',
    actions: ['Correre', 'Saltare', 'Equilibrio'],
    rows: [
      ['Attraversare una piazza vuota prima che il carro arrivi', 'Scavalcare un fosso largo un passo', 'Camminare su un muretto a secco'],
      ['Raggiungere la porta mentre una guardia ti vede', 'Saltare da un tetto basso a un fienile', 'Passare su un tronco sopra il torrente'],
      ['Fuggire tra le bancarelle di un mercato affollato', 'Saltare tra due balconi a tre metri', 'Correre su una passerella che oscilla'],
      ['Attraversare una mischia senza farsi agganciare', 'Afferrare una fune al volo sopra un abisso', 'Restare in piedi sul ponte di una nave in tempesta'],
      ['Sfuggire a una carica di cavalleria su terreno fangoso', 'Saltare da un dirigibile all’altro in volo', 'Correre su una catena tesa sotto la grandine'],
      ['Superare un muro di lance durante l’assalto', 'Balzare oltre una voragine che si allarga', 'Danzare sul filo di una lama gigante in movimento'],
    ],
  },
  {
    trait: 'strength',
    label: 'Forza',
    actions: ['Sollevare', 'Spezzare', 'Trattenere'],
    rows: [
      ['Spostare un baule vuoto', 'Rompere un’asse marcia', 'Tenere fermo un cane che tira'],
      ['Caricarsi in spalla un sacco di grano', 'Forzare un lucchetto arrugginito', 'Bloccare un ubriaco che vuole litigare'],
      ['Portare un compagno ferito fino all’accampamento', 'Sfondare una porta sprangata', 'Immobilizzare un soldato addestrato'],
      ['Reggere una trave mentre il soffitto crolla', 'Aprire una breccia in un muro di mattoni', 'Trattenere un orso per qualche istante'],
      ['Rimettere in piedi un carro carico rovesciato', 'Piegare le sbarre di una cella', 'Tenere chiuse le fauci di un coccodrillo enorme'],
      ['Sollevare il portone di una fortezza già calato', 'Spaccare una catena forgiata dai nani', 'Fermare a mani nude la corsa di un gigante'],
    ],
  },
  {
    trait: 'finesse',
    label: 'Astuzia',
    actions: ['Mano ferma', 'Non farsi notare', 'Congegni'],
    rows: [
      ['Guidare un mulo su una strada battuta', 'Sgattaiolare via da una festa rumorosa', 'Aprire un cassetto bloccato'],
      ['Condurre una barca su un fiume calmo', 'Seguire qualcuno in una via trafficata', 'Riparare una cinghia rotta'],
      ['Cavalcare al galoppo in un bosco', 'Passare dietro a una sentinella distratta', 'Scassinare una serratura comune'],
      ['Guidare una carrozza inseguita in città', 'Attraversare una sala illuminata senza essere visti', 'Disinnescare una trappola a molla'],
      ['Tenere in rotta una nave tra gli scogli di notte', 'Rubare un anello dal dito di chi è sveglio', 'Aprire la cassaforte di un mercante paranoico'],
      ['Domare un grifone durante la picchiata', 'Restare invisibili davanti a un drago che fiuta', 'Smontare un congegno arcano mentre si attiva'],
    ],
  },
  {
    trait: 'instinct',
    label: 'Istinto',
    actions: ['Notare', 'Fiutare il pericolo', 'Orientarsi'],
    rows: [
      ['Sentire bussare alla porta', 'Capire che il cane è nervoso', 'Seguire una strada con i cartelli'],
      ['Accorgersi di un borseggiatore goffo', 'Intuire che l’oste mente sul prezzo', 'Trovare il sentiero in un bosco di giorno'],
      ['Sentire passi leggeri sul tetto', 'Percepire che l’accordo nasconde una trappola', 'Seguire tracce fresche dopo la pioggia'],
      ['Scorgere un cecchino tra le foglie', 'Capire chi nella sala ha il pugnale', 'Ritrovare la pista nella nebbia di palude'],
      ['Sentire un predatore che si avvicina controvento', 'Leggere le vere intenzioni di una regina', 'Attraversare un deserto senza stelle'],
      ['Cogliere un sussurro dall’altra parte della valle', 'Smascherare l’inganno di un dio', 'Uscire da un labirinto che cambia forma'],
    ],
  },
  {
    trait: 'presence',
    label: 'Presenza',
    actions: ['Convincere', 'Incantare la folla', 'Mentire'],
    rows: [
      ['Chiedere un favore a un amico', 'Far ridere i bambini del villaggio', 'Raccontare una bugia innocente a chi ti vuole bene'],
      ['Ottenere indicazioni da un passante cortese', 'Guadagnarsi una cena suonando in taverna', 'Ingannare una guardia annoiata'],
      ['Farsi aprire da un portinaio diffidente', 'Calmare una piccola folla agitata', 'Spacciarsi per un messaggero ufficiale'],
      ['Ottenere un prestito da un usuraio', 'Riempire un teatro di città', 'Ingannare un funzionario esperto'],
      ['Convincere un capitano nemico a disertare', 'Trascinare un esercito in rotta di nuovo all’attacco', 'Mentire a un maestro di spie'],
      ['Strappare una promessa a un drago antico', 'Commuovere una corte di fate', 'Ingannare una divinità sul suo stesso trono'],
    ],
  },
  {
    trait: 'knowledge',
    label: 'Conoscenza',
    actions: ['Ricordare', 'Decifrare', 'Imparare'],
    rows: [
      ['Ricordare le feste del proprio villaggio', 'Leggere una mappa semplice', 'Imparare un nodo da marinaio'],
      ['Ricordare chi governa la regione vicina', 'Capire un cartello in una lingua affine', 'Imparare un ballo in una serata'],
      ['Riconoscere uno stemma di una casata lontana', 'Rompere un codice a sostituzione', 'Imparare a usare uno strumento nuovo'],
      ['Ricordare la storia di una rovina dimenticata', 'Trovare il punto debole di una fortezza', 'Apprendere un rituale con un cattivo maestro'],
      ['Riconoscere un artefatto di un impero caduto', 'Ricostruire un piano di battaglia da pochi indizi', 'Imparare una lingua in pochi giorni'],
      ['Ricordare il vero nome di un dio dimenticato', 'Leggere un incantesimo scritto in sogni', 'Padroneggiare una magia mentre ti colpisce'],
    ],
  },
]

/** Prima di chiedere un tiro (manuale p. 150): tre strade */
export const BEFORE_THE_ROLL = [
  { title: 'Successo a un prezzo', text: 'Niente dadi: il PG riesce se accetta una conseguenza che dici subito (rumore, tempo perso, uno Stress).' },
  { title: 'Posta in gioco chiara', text: 'Dì cosa succede con un successo e cosa con un fallimento, poi si tira.' },
  { title: 'Conseguenza certa', text: 'Qualcosa accadrà comunque (il tetto crollerà): dichiaralo prima, poi il tiro decide il resto.' },
  { title: 'Esperienza giusta', text: 'Se un’Esperienza copre il compito e non c’è pressione, il PG riesce senza tirare; con un po’ di pressione può segnare uno Stress al posto del tiro.' },
]

/** Obiettivi oltre il «batterli tutti» per scontri e scene d'azione (d12, testi nostri) */
export const SCENE_OBJECTIVES: string[] = [
  'Prendere qualcosa prima che lo faccia l’altra parte: una chiave, un prigioniero, una mappa.',
  'Catturare vivo uno degli avversari per interrogarlo.',
  'Accendere, spegnere o rompere un congegno magico entro pochi round.',
  'Rovinare la reputazione di qualcuno davanti a testimoni.',
  'Spingere il nemico in una trappola o in un vicolo cieco.',
  'Interrompere un rito, una cerimonia o un incantesimo già iniziato.',
  'Tenere una posizione: nessuno deve superare il ponte, la porta, la breccia.',
  'Lasciare su un bersaglio una prova, un segno o un oggetto da seguire.',
  'Mettere al sicuro un luogo prima che arrivino i rinforzi.',
  'Resistere e logorare: tenere impegnato il nemico finché gli altri scappano.',
  'Abbattere una statua, un altare, una torre, un’arma d’assedio.',
  'Scoprire la verità: chi li manda, cosa trasportano, dove è il capo.',
]

/** Battaglie a fasi (manuale p. 182) */
export const BATTLE_PHASES = [
  { title: 'Cambia le regole', text: 'Lo scontro diventa un inseguimento, un alleato cambia lato o i nemici offrono una tregua contro un pericolo più grande.' },
  { title: 'Cambia il campo', text: 'Fuoco, crollo, nebbia, marea: l’ambiente si trasforma una volta o a ciclo (conto alla rovescia in ciclo).' },
  { title: 'Cambia il nemico', text: 'A metà PF o quando sembra sconfitto, l’avversario cambia forma o tattica: nuove caratteristiche, qualche PF recuperato, soglie diverse. Prepara la rivelazione prima, se puoi.' },
]

/** Conflitti sociali (manuale p. 180) */
export const SOCIAL_CONFLICT = [
  'Richiesta di tutti i giorni: basta un tiro riuscito; con Paura il PNG chiede qualcosa in cambio (una mancia, un favore).',
  'PNG determinato: usa le sue caselle Stress come resistenza. Ogni azione sociale riuscita gli fa segnare 1 Stress (2 con un critico); quando le ha segnate tutte, cede.',
  'Dichiara al tavolo quanto Stress serve: i giocatori vedono la strada e si danno il cambio.',
  'Posta alta: aggiungi un conto alla rovescia di conseguenze (pazienza, arrivo di qualcuno, sospetti) che avanza con i tiri.',
  'Privilegi che fanno segnare Stress valgono anche qui, se hanno senso nella scena.',
]

/** Inseguimenti (manuale p. 165) */
export const CHASE = [
  'Due conti alla rovescia dinamici: uno per chi insegue, uno per chi fugge. Più alto il valore iniziale, più dura l’inseguimento.',
  'Quello dei PG è di progresso (avanza con i successi), quello dell’altra parte di conseguenze (avanza con fallimenti e risultati con Paura).',
  'Vince chi arriva prima a 0. Ogni scatto è un tratto di strada: un vicolo in città, una collina in campagna.',
]

/** Progetti d'interludio con avanzamento garantito (manuale p. 183) */
export const PROJECT_PROGRESS = [
  ['Successo critico', '4'],
  ['Successo con Speranza', '3'],
  ['Successo con Paura', '2'],
  ['Qualsiasi fallimento', '1'],
]
