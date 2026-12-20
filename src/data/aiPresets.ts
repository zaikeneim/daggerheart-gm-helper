/**
 * Catalogo di spunti pronti per l'AI (circa 1000): ogni voce è una richiesta già scritta per una
 * domanda o una situazione di gioco. L'app aggiunge il contesto della campagna e il GM copia e
 * incolla. Testi originali, scritti per l'app; nessun testo del manuale.
 */

export type PresetCategory =
  | 'png'
  | 'luoghi'
  | 'esiti'
  | 'paura'
  | 'complicazioni'
  | 'viaggi'
  | 'riposi'
  | 'domande'
  | 'misteri'
  | 'fazioni'
  | 'bottino'
  | 'avversari'
  | 'ambienti'
  | 'trattative'
  | 'finali'
  | 'comunita'
  | 'meteo'
  | 'dilemmi'
  | 'agganci'
  | 'sensi'
  | 'drammi'
  | 'campagna'
  | 'preparazione'

export interface AiPreset {
  id: string
  category: PresetCategory
  title: string
  /** La richiesta per l'AI, senza contesto: lo aggiunge l'app */
  ask: string
}

export const PRESET_CATEGORIES: { key: PresetCategory; label: string }[] = [
  { key: 'png', label: 'PNG improvvisati' },
  { key: 'luoghi', label: 'Luoghi' },
  { key: 'esiti', label: 'Esiti dei tiri' },
  { key: 'paura', label: 'Mosse di Paura' },
  { key: 'complicazioni', label: 'Complicazioni' },
  { key: 'viaggi', label: 'Viaggi' },
  { key: 'riposi', label: 'Riposi e interludi' },
  { key: 'domande', label: 'Domande ai giocatori' },
  { key: 'misteri', label: 'Misteri e indizi' },
  { key: 'fazioni', label: 'Fazioni' },
  { key: 'bottino', label: 'Oggetti e bottino' },
  { key: 'avversari', label: 'Avversari in scontro' },
  { key: 'ambienti', label: 'Ambienti di scontro' },
  { key: 'trattative', label: 'Dialoghi e trattative' },
  { key: 'finali', label: 'Finali di scena' },
  { key: 'comunita', label: 'Città e comunità' },
  { key: 'meteo', label: 'Meteo e stagioni' },
  { key: 'dilemmi', label: 'Dilemmi morali' },
  { key: 'agganci', label: 'Agganci dei PG' },
  { key: 'sensi', label: 'Descrizioni sensoriali' },
  { key: 'drammi', label: 'Momenti drammatici' },
  { key: 'campagna', label: 'Campagna e sessione zero' },
  { key: 'preparazione', label: 'Preparazione e riepiloghi' },
]

/** «una taverna affollata» → «taverna affollata», per i titoli */
const bare = (s: string) => s.replace(/^(?:un|una|uno|il|lo|la|i|gli|le)\s+|^(?:un|l)’/i, '')

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const ROLES = [
  'oste',
  'guardia cittadina',
  'mercante ambulante',
  'sacerdotessa',
  'ladro di strada',
  'nobile decaduta',
  'cacciatore',
  'guaritrice',
  'bardo',
  'contrabbandiere',
  'studioso',
  'mendicante',
  'capitano di nave',
  'fabbra',
  'spia',
  'eremita',
  'bambina curiosa',
  'veterano di guerra',
  'alchimista',
  'giudice',
  'traghettatore',
  'cartografa',
  'monaco',
  'capobanda',
  'pellegrino',
]
const ATTITUDES: [string, string][] = [
  ['amichevole', 'disposto ad aiutare i personaggi, ma con un prezzo nascosto'],
  ['ostile', 'diffidente o apertamente contrario ai personaggi, con una ragione comprensibile'],
  ['spaventato', 'in fuga da qualcosa che i personaggi non conoscono ancora'],
  ['che nasconde qualcosa', 'con un segreto che potrebbe cambiare la situazione dei personaggi'],
]

const PLACES = [
  'una taverna affollata',
  'un mercato coperto',
  'un tempio in rovina',
  'un porto di notte',
  'una biblioteca proibita',
  'un villaggio di pescatori',
  'un accampamento di nomadi',
  'un castello abbandonato',
  'una miniera allagata',
  'una foresta antica',
  'una palude nebbiosa',
  'un passo di montagna',
  'un’arena dei combattimenti',
  'una cripta di famiglia',
  'una torre del mago',
  'un quartiere dei mercanti',
  'i bassifondi',
  'il giardino del palazzo',
  'una nave in mare aperto',
  'un ponte sospeso',
  'una fiera di paese',
  'un monastero isolato',
  'le rovine sommerse',
  'una grotta di cristalli',
  'una locanda sulla strada',
  'una caserma',
  'un laboratorio alchemico',
  'un teatro',
  'un cimitero',
  'un faro sulla scogliera',
]
const MOODS: [string, string][] = [
  ['accogliente', 'un luogo dove i personaggi possono riprendere fiato, con un dettaglio che lascia una domanda aperta'],
  ['inquietante', 'un luogo che mette a disagio senza mostrare subito il pericolo'],
  ['pericoloso', 'un luogo dove qualcosa può andare storto da un momento all’altro'],
]

const ACTIONS = [
  'scalare una parete',
  'scassinare una serratura',
  'convincere una guardia',
  'ingannare un mercante',
  'intimidire un informatore',
  'nascondersi da una pattuglia',
  'inseguire un ladro sui tetti',
  'curare un ferito',
  'decifrare un testo antico',
  'orientarsi nella nebbia',
  'domare un cavallo imbizzarrito',
  'nuotare controcorrente',
  'lanciare un incantesimo sotto pressione',
  'aiutare un compagno in difficoltà',
  'sfondare una porta',
  'origliare una conversazione',
  'mercanteggiare un prezzo',
  'saltare un crepaccio',
  'seguire delle tracce',
  'esibirsi davanti a una folla',
]
const OUTCOMES: [string, string][] = [
  ['successo critico', 'Successo critico: riesce in modo spettacolare, guadagna Speranza e si libera di 1 Stress'],
  ['successo con Speranza', 'Successo con Speranza: riesce e il gruppo prende slancio'],
  ['successo con Paura', 'Successo con Paura: riesce, ma la riuscita ha un costo o apre una complicazione'],
  ['fallimento con Speranza', 'Fallimento con Speranza: non riesce, ma ne ricava qualcosa di utile'],
  ['fallimento con Paura', 'Fallimento con Paura: non riesce e la situazione peggiora'],
]

const FEAR_SCENES = [
  'uno scontro in una taverna',
  'un inseguimento per le strade',
  'una trattativa tesa',
  'l’esplorazione di una cripta',
  'un viaggio in carovana',
  'una festa a palazzo',
  'un assedio',
  'una tempesta in mare',
  'un rituale interrotto',
  'una fuga dalla prigione',
  'una caccia nel bosco',
  'un duello d’onore',
  'una scena in biblioteca',
  'l’attraversamento di un ponte',
  'una riunione segreta',
  'un mercato affollato',
  'una miniera che crolla',
  'una notte di veglia',
  'un tribunale',
  'lo scontro finale con il cattivo',
]
const FEAR_SIZES: [string, string][] = [
  ['piccola', 'spendendo 1 Paura: un cambiamento netto ma circoscritto'],
  ['media', 'spendendo 2 Paure: un colpo di scena che costringe i PG a cambiare piano'],
  ['grande', 'spendendo 3 o più Paure: un evento che ridefinisce la scena'],
]

const COMPLICATION_SCENES = [
  'una cena con un nobile',
  'un’asta clandestina',
  'una caccia al tesoro',
  'un matrimonio di paese',
  'una perquisizione delle guardie',
  'un funerale',
  'una corsa di cavalli',
  'un mercato del bestiame',
  'un’udienza a corte',
  'un torneo',
  'un’imboscata fallita',
  'uno scambio di prigionieri',
  'la consegna di un pacco',
  'un’evasione',
  'un incendio in città',
  'una processione religiosa',
  'un’epidemia',
  'una nave che attracca',
  'un ballo in maschera',
  'una scalata notturna',
  'una spedizione in miniera',
  'un festival delle lanterne',
  'un consiglio di guerra',
  'una partita a carte',
  'un rito di passaggio',
]
const COMPLICATION_KINDS: [string, string][] = [
  ['sociale', 'una complicazione sociale (rivalità, malintesi, promesse, reputazione)'],
  ['fisica', 'una complicazione fisica (ostacoli, pericoli, tempo che stringe)'],
]

const TERRAINS = [
  'una foresta fitta',
  'una palude',
  'le montagne innevate',
  'il deserto',
  'una pianura battuta dal vento',
  'una costa rocciosa',
  'un fiume in piena',
  'le colline coltivate',
  'le rovine di una città antica',
  'una strada maestra',
  'il sottosuolo',
  'il mare aperto',
  'un ghiacciaio',
  'un bosco di betulle',
  'un altopiano vulcanico',
]
const TRAVEL_EVENTS: [string, string][] = [
  ['incontro', 'un incontro lungo la strada (creature, viandanti, carovane) che non deve per forza diventare uno scontro'],
  ['ostacolo', 'un ostacolo da superare con una prova, con almeno due modi per affrontarlo'],
  ['scoperta', 'una scoperta che arricchisce il mondo o lascia un indizio'],
  ['tempo', 'un cambiamento del tempo o del terreno che mette alla prova il gruppo'],
]

const REST_SETTINGS = [
  'una locanda sicura',
  'un accampamento all’aperto',
  'una grotta riparata',
  'la stiva di una nave',
  'un tempio che offre asilo',
  'la casa di un alleato',
  'un rifugio di montagna',
  'una carovana in sosta',
  'una cella di prigione',
  'le rovine di una torre',
]
const REST_FOCUS: [string, string][] = [
  ['momento tra i PG', 'una scena intima tra due personaggi, con una domanda che possono farsi a vicenda'],
  ['sogno o visione', 'un sogno o una visione che anticipa qualcosa senza spiegarlo del tutto'],
  ['notizia dal mondo', 'una notizia che arriva da fuori e mostra che il mondo va avanti anche senza i PG'],
  ['scena personale', 'un piccolo momento personale per un PG, legato ai suoi agganci'],
]

const QUESTION_THEMES = [
  'il passato',
  'la famiglia',
  'una perdita',
  'una promessa',
  'un nemico',
  'un amore',
  'la fede',
  'un debito',
  'un segreto',
  'la casa',
  'una paura',
  'un sogno',
  'un mentore',
  'un errore',
  'la magia',
  'il denaro',
  'la legge',
  'un rivale',
  'un luogo d’infanzia',
  'il futuro',
]
const QUESTION_TARGETS: [string, string][] = [
  ['a un PG', 'tre domande da fare a un singolo giocatore, che rivelino qualcosa del suo personaggio'],
  ['al gruppo', 'tre domande da fare a tutto il tavolo, a cui ognuno risponde a modo suo'],
  ['sul legame tra due PG', 'tre domande che creano o approfondiscono un legame tra due personaggi'],
]

const MYSTERIES = [
  'un omicidio in una casa nobile',
  'una sparizione al villaggio',
  'un furto impossibile',
  'una maledizione',
  'un mostro che nessuno ha visto',
  'un tradimento nella gilda',
  'una lettera anonima',
  'un incendio doloso',
  'un oggetto che torna sempre al suo posto',
  'un sogno condiviso da tutti',
  'un raccolto avvelenato',
  'una nave fantasma',
  'un culto segreto',
  'una moneta falsa',
  'un testimone che mente',
]
const CLUE_KINDS: [string, string][] = [
  ['indizio fisico', 'tre indizi fisici da trovare sulla scena, ciascuno con la prova che serve per notarlo'],
  ['testimone', 'un testimone da interrogare: cosa sa, cosa crede di sapere e cosa non dirà'],
  ['falsa pista', 'una falsa pista credibile e il dettaglio che permette di smascherarla'],
]

const FACTIONS = [
  'una gilda dei mercanti',
  'un ordine di cavalieri',
  'una setta religiosa',
  'una banda di ladri',
  'un circolo di maghi',
  'una famiglia nobile',
  'un clan di cacciatori',
  'una compagnia di mercenari',
  'una rete di spie',
  'una confraternita di guaritori',
  'un consiglio di anziani',
  'una ciurma di pirati',
  'un’accademia',
  'un movimento ribelle',
  'una corporazione di artigiani',
]
const FACTION_MOVES: [string, string][] = [
  ['mossa dietro le quinte', 'cosa fa la fazione mentre i PG sono altrove e come lo scopriranno'],
  ['richiesta ai PG', 'un incarico che la fazione offre ai PG, con il vero motivo e la ricompensa'],
  ['conflitto', 'un conflitto con un’altra fazione in cui i PG possono schierarsi'],
]

const ITEMS = [
  'un’arma',
  'un’armatura',
  'un anello',
  'un amuleto',
  'una pozione',
  'una pergamena',
  'uno strumento musicale',
  'un mantello',
  'una mappa',
  'una chiave',
  'un libro',
  'un animale da compagnia',
  'una lanterna',
  'un paio di stivali',
  'una reliquia',
]
const RARITIES: [string, string][] = [
  ['comune', 'un oggetto comune ma con una storia, utile in modo piccolo e concreto'],
  ['raro', 'un oggetto raro con un effetto utile e un piccolo inconveniente'],
  ['leggendario', 'un oggetto leggendario con una storia, un potere notevole e chi lo cerca'],
]

const ADVERSARY_TYPES = ['Avversario Base', 'Bruto', 'Orda', 'Seguace', 'Condottiero', 'Tiratore', 'Sicario', 'Supporto', 'Solitario', 'Controparte']
const ADVERSARY_MOMENTS: [string, string][] = [
  ['apertura', 'come entra in scena e la prima mossa che fa'],
  ['in difficoltà', 'cosa fa quando sta perdendo (ritirata, resa, mossa disperata)'],
  ['tattica di gruppo', 'come collabora con gli altri avversari della scena'],
  ['dialogo', 'cosa dice durante lo scontro: tre battute per dargli personalità'],
]

const ENVIRONMENTS = [
  'una taverna',
  'un ponte di corda',
  'una nave che affonda',
  'una foresta in fiamme',
  'una cripta',
  'un mercato',
  'una scogliera',
  'una biblioteca',
  'un tetto di notte',
  'una miniera',
  'un tempio',
  'una palude',
  'una piazza durante una festa',
  'un campo di battaglia',
  'una fortezza assediata',
]
const ENV_TWISTS: [string, string][] = [
  ['elementi da usare', 'cinque elementi dell’ambiente che i PG e gli avversari possono usare durante lo scontro'],
  ['l’ambiente cambia', 'tre modi in cui l’ambiente cambia a metà scontro (con un conto alla rovescia se serve)'],
]

const NEGOTIATIONS = [
  'il riscatto di un prigioniero',
  'una tregua tra due bande',
  'il prezzo di un’informazione',
  'l’ingresso in una città chiusa',
  'un debito non pagato',
  'una richiesta d’aiuto a un re',
  'il perdono di un’offesa',
  'un patto con una creatura antica',
  'la vendita di un oggetto maledetto',
  'un passaggio su una nave',
  'un matrimonio combinato',
  'la resa di un nemico',
  'un accordo con i contrabbandieri',
  'la testimonianza in un processo',
  'il controllo di un pozzo',
]
const NEGOTIATION_FOCUS: [string, string][] = [
  ['cosa vuole l’altra parte', 'cosa vuole davvero l’altra parte, cosa dirà di volere e cosa non accetterà mai'],
  ['leve e concessioni', 'tre leve che i PG possono usare e tre concessioni che l’altra parte può offrire'],
]

const SCENE_ENDINGS = [
  'una fuga riuscita',
  'una vittoria amara',
  'un tradimento rivelato',
  'un alleato perduto',
  'una porta che si apre',
  'una minaccia lontana che si avvicina',
  'una scoperta sconvolgente',
  'un patto stretto',
  'una festa interrotta',
  'una lettera inattesa',
  'un nemico che sopravvive',
  'un ritorno a casa',
  'un incendio all’orizzonte',
  'una profezia che si avvera',
  'una scelta irreversibile',
  'un viaggio che comincia',
  'una pace fragile',
  'un mistero che si infittisce',
  'un sacrificio',
  'un messaggio dal passato di un PG',
]
const ENDING_KINDS: [string, string][] = [
  ['fine scena', 'tre modi per chiudere la scena con un’immagine forte e passare alla successiva'],
  ['fine sessione', 'tre finali di sessione con un gancio che fa venire voglia di tornare'],
]

const COMMUNITIES = [
  'un villaggio di montagna',
  'una città portuale',
  'una capitale',
  'un borgo di confine',
  'un’oasi nel deserto',
  'un villaggio su palafitte',
  'una città sotterranea',
  'una comunità nomade',
  'un’isola di pescatori',
  'una città-stato mercantile',
  'un villaggio nella foresta',
  'una cittadella militare',
  'un monastero-fortezza',
  'una città in rovina ripopolata',
  'un insediamento di minatori',
]
const COMMUNITY_FOCUS: [string, string][] = [
  ['ritratto', 'come si presenta, chi la governa, di cosa vive e un problema che la tormenta'],
  ['voci e dicerie', 'sei voci che girano in giro, alcune vere e alcune false, con cosa c’è dietro'],
]

const WEATHER = [
  'la prima neve',
  'una tempesta estiva',
  'una nebbia che non si alza',
  'un’ondata di calore',
  'piogge che non smettono',
  'un vento che porta sabbia',
  'una notte senza luna',
  'un’eclissi',
  'il disgelo di primavera',
  'una grandinata',
  'l’aurora',
  'una siccità',
  'il giorno più lungo dell’anno',
  'il giorno più corto dell’anno',
  'una pioggia di stelle cadenti',
  'un gelo improvviso',
  'una bufera di neve',
  'una mareggiata',
  'un tramonto rosso sangue',
  'un cielo di cenere',
]

const DILEMMAS = [
  'salvare un nemico ferito',
  'rivelare un segreto che distruggerebbe una famiglia',
  'consegnare un amico alla giustizia',
  'rompere una promessa per salvare un innocente',
  'accettare l’aiuto di un tiranno',
  'sacrificare un oggetto prezioso',
  'mentire a chi si fida di loro',
  'lasciare indietro qualcuno',
  'usare un potere proibito',
  'tradire un patto con una creatura',
  'scegliere tra due villaggi da salvare',
  'perdonare chi ha fatto del male',
  'prendere ciò che spetta a un altro',
  'lasciar vincere il rivale',
  'svelare la verità al popolo',
  'distruggere un’opera d’arte maledetta',
  'difendere un colpevole',
  'tenere per sé una ricompensa',
  'rinunciare alla vendetta',
  'fidarsi di un ex nemico',
  'interrompere un rito sacro',
  'liberare una creatura pericolosa',
  'abbandonare una missione',
  'pagare con i ricordi',
  'scegliere chi guidare tra due alleati',
]

const HOOK_KINDS = [
  'un parente scomparso',
  'un debito di sangue',
  'un vecchio maestro',
  'un rivale d’infanzia',
  'una promessa fatta in punto di morte',
  'un oggetto di famiglia rubato',
  'un amore lontano',
  'un crimine del passato',
  'una profezia personale',
  'una casa distrutta',
  'un patto con un’entità',
  'una cicatrice misteriosa',
  'un fratello o una sorella dalla parte sbagliata',
  'un nome falso',
  'un’eredità contesa',
]
const HOOK_USES: [string, string][] = [
  ['entra in scena', 'tre modi per far entrare in gioco questo aggancio nella prossima sessione'],
  ['si complica', 'come questo aggancio può complicare la missione attuale senza toglierle spazio'],
]

const SENSES = [
  'l’arrivo in una città sconosciuta',
  'l’ingresso in un sotterraneo',
  'un banchetto',
  'un campo di battaglia dopo lo scontro',
  'una foresta all’alba',
  'una tempesta in mare',
  'un mercato orientale',
  'una biblioteca polverosa',
  'una prigione',
  'un giardino magico',
  'una forgia',
  'un tempio durante una cerimonia',
  'una notte in palude',
  'una nave volante',
  'un villaggio abbandonato',
  'una grotta di ghiaccio',
  'una festa di paese',
  'un laboratorio di un alchimista',
  'una sala del trono',
  'una spiaggia dopo il naufragio',
  'un bosco incantato',
  'una miniera profonda',
  'una torre in cima alla montagna',
  'un cimitero sotto la pioggia',
  'una carovana nel deserto',
]

const DRAMAS = [
  'un PG segna l’ultimo Punto Ferita',
  'un PG sceglie la sua mossa di morte',
  'un PG riceve una cicatrice',
  'un alleato muore',
  'un PG ritrova un familiare',
  'un tradimento tra i PG',
  'un PG perde tutta la Speranza',
  'un PG è sul punto di rinunciare',
  'un PG affronta il suo nemico giurato',
  'un PG mantiene una promessa a caro prezzo',
  'il gruppo si separa',
  'un PG sale di livello dopo una prova',
  'un PG scopre la verità sulle sue origini',
  'un PG salva chi lo aveva tradito',
  'il gruppo perde la base',
]

const CAMPAIGN = [
  'proponi tre premesse di campagna partendo dai temi scelti',
  'proponi un cattivo per la campagna con motivazioni comprensibili',
  'crea tre fazioni che si contendono la regione',
  'proponi un arco narrativo in tre atti per i prossimi mesi',
  'suggerisci linee e veli da proporre al tavolo per questo tono',
  'proponi le domande della sessione zero per legare i PG tra loro',
  'crea la città base dei PG con tre luoghi e tre PNG',
  'proponi tre misteri di fondo da svelare piano piano',
  'suggerisci come far crescere la minaccia sessione dopo sessione',
  'proponi tre modi per far contare le scelte passate dei PG',
  'crea una mappa testuale della regione con cinque luoghi notevoli',
  'proponi tre avventure brevi da giocare in una sessione ciascuna',
  'suggerisci come introdurre un nuovo PG a metà campagna',
  'proponi un finale di campagna con tre esiti possibili',
  'crea un calendario di eventi del mondo per le prossime sessioni',
  'proponi il tono di ogni arco e una canzone o un’immagine che lo rappresenti',
  'suggerisci come riprendere la campagna dopo una lunga pausa',
  'proponi tre ricompense narrative (non oggetti) per il gruppo',
  'crea un pantheon semplice di cinque divinità',
  'proponi un evento che cambia lo status quo della regione',
]

const PREP = [
  'prepara una sessione di quattro ore partendo dai fili aperti',
  'scrivi la scaletta della prossima scena con tre possibili sviluppi',
  'elenca i fili narrativi aperti e un modo per riprenderli',
  'prepara tre scene di riserva per quando i PG vanno fuori strada',
  'scrivi il riepilogo della scorsa sessione da leggere all’inizio',
  'prepara uno scontro bilanciato per il gruppo con un obiettivo diverso da “uccidi tutti”',
  'suggerisci il ritmo della prossima sessione: dove accelerare e dove fermarsi',
  'prepara una scena sociale con tre PNG che vogliono cose diverse',
  'scrivi tre domande da fare ai giocatori a fine sessione',
  'prepara un conto alla rovescia per la minaccia principale con cosa succede a ogni tacca',
]

const ask = {
  png: (role: string, att: string, hint: string) =>
    `Crea un PNG: ${role} ${att} (${hint}). Dammi nome, aspetto in una frase, voce e modo di parlare, cosa vuole, cosa teme, cosa nasconde e una battuta d’esordio da dire al tavolo. Collegalo, se possibile, agli agganci dei PG.`,
  luoghi: (place: string, mood: string, hint: string) =>
    `Descrivi ${place} (${mood}: ${hint}). Prima un testo da leggere ai giocatori (4–6 frasi, con vista, suoni e odori), poi, solo per il GM: tre dettagli da scoprire, un segreto e una complicazione possibile.`,
  esiti: (action: string, outcome: string) =>
    `Un personaggio prova a ${action}. Esito: ${outcome}. Proponi tre modi di raccontarlo al tavolo, dal più morbido al più duro, e per ognuno la mossa del GM che rappresenta.`,
  paura: (scene: string, hint: string) => `Durante ${scene}, proponi tre mosse di Paura ${hint}. Per ognuna: cosa succede, cosa cambia per i PG e come lo annunci al tavolo.`,
  complicazioni: (scene: string, hint: string) =>
    `Durante ${scene}, proponi ${hint}: tre idee, ciascuna con cosa la provoca, cosa rischiano i PG e come possono uscirne.`,
  viaggi: (terrain: string, hint: string) => `Il gruppo attraversa ${terrain}. Proponi ${hint}, con il testo da leggere ai giocatori e le prove possibili (tratto e Difficoltà).`,
  riposi: (setting: string, hint: string) => `I personaggi riposano in ${setting}. Proponi ${hint}. Lascia spazio alle scelte dei giocatori.`,
  domande: (theme: string, hint: string) => `Tema: ${theme}. Scrivi ${hint}. Le domande devono essere aperte e dare potere narrativo al giocatore.`,
  misteri: (mystery: string, hint: string) => `Mistero: ${mystery}. Prepara ${hint}. Indica anche cosa succede se i PG non lo trovano.`,
  fazioni: (faction: string, hint: string) => `Fazione: ${faction}. Descrivi ${hint}. Aggiungi un PNG che la rappresenta e cosa vuole dai PG.`,
  bottino: (item: string, hint: string) =>
    `Crea ${item}: ${hint}. Dammi nome, descrizione in due frasi, effetto in termini di gioco (senza inventare regole: indica se va verificato) e un aggancio narrativo.`,
  avversari: (type: string, hint: string) => `Avversario di tipo ${type} in uno scontro di Daggerheart: descrivi ${hint}. Usa Paura, riflettori e conti alla rovescia solo come previsto dal gioco.`,
  ambienti: (env: string, hint: string) => `Scontro in ${env}: elenca ${hint}, con la prova o il costo per usarli.`,
  trattative: (topic: string, hint: string) => `Trattativa su ${topic}: dimmi ${hint}. Aggiungi due esiti possibili oltre al sì e al no.`,
  finali: (ending: string, hint: string) => `La scena porta a ${ending}. Proponi ${hint}.`,
  comunita: (place: string, hint: string) => `Comunità: ${place}. Descrivi ${hint}.`,
  meteo: (w: string) =>
    `Il tempo cambia: ${w}. Descrivilo in un testo da leggere ai giocatori, poi proponi tre effetti sulla scena o sul viaggio e una opportunità che il tempo offre ai PG.`,
  dilemmi: (d: string) =>
    `I personaggi devono decidere se ${d}. Imposta la scena perché la scelta pesi: chi è coinvolto, cosa si perde in ogni caso, e come il mondo reagirà nelle sessioni successive. Non decidere al posto dei giocatori.`,
  agganci: (hook: string, hint: string) => `Uno dei PG ha come aggancio ${hook}. Proponi ${hint}.`,
  sensi: (s: string) =>
    `Descrivi ${s} con tutti i sensi: un testo da leggere ai giocatori (vista, suoni, odori, tatto, sapore se ha senso), in 5–7 frasi, poi due dettagli che un PG attento può notare.`,
  drammi: (d: string) =>
    `Momento drammatico: ${d}. Suggerisci come raccontarlo al tavolo con rispetto per il giocatore, tre domande da fargli e come il momento può cambiare la storia.`,
  campagna: (c: string) => `Per questa campagna, ${c}. Organizza la risposta in punti brevi e segna cosa conviene decidere insieme ai giocatori.`,
  preparazione: (p: string) =>
    `${p.charAt(0).toUpperCase()}${p.slice(1)}. Basati sul diario, sui recap e sugli agganci dei PG; organizza la risposta in punti brevi, pronti da usare al tavolo.`,
}

function build(): AiPreset[] {
  const out: AiPreset[] = []
  const add = (category: PresetCategory, title: string, text: string) => out.push({ id: `${category}-${slug(title)}`, category, title, ask: text })
  for (const r of ROLES) for (const [a, h] of ATTITUDES) add('png', `${r} ${a}`, ask.png(r, a, h))
  for (const p of PLACES) for (const [m, h] of MOODS) add('luoghi', `${bare(p)} ${m}`, ask.luoghi(p, m, h))
  for (const a of ACTIONS) for (const [o, h] of OUTCOMES) add('esiti', `${a}: ${o}`, ask.esiti(a, h))
  for (const s of FEAR_SCENES) for (const [size, h] of FEAR_SIZES) add('paura', `${s}: mossa ${size}`, ask.paura(s, h))
  for (const s of COMPLICATION_SCENES) for (const [k, h] of COMPLICATION_KINDS) add('complicazioni', `${s}: complicazione ${k}`, ask.complicazioni(s, h))
  for (const t of TERRAINS) for (const [e, h] of TRAVEL_EVENTS) add('viaggi', `${bare(t)}: ${e}`, ask.viaggi(t, h))
  for (const s of REST_SETTINGS) for (const [f, h] of REST_FOCUS) add('riposi', `${s}: ${f}`, ask.riposi(s, h))
  for (const t of QUESTION_THEMES) for (const [g, h] of QUESTION_TARGETS) add('domande', `${t}: domande ${g}`, ask.domande(t, h))
  for (const m of MYSTERIES) for (const [k, h] of CLUE_KINDS) add('misteri', `${m}: ${k}`, ask.misteri(m, h))
  for (const f of FACTIONS) for (const [k, h] of FACTION_MOVES) add('fazioni', `${f}: ${k}`, ask.fazioni(f, h))
  for (const i of ITEMS) for (const [r, h] of RARITIES) add('bottino', `${i} ${r}`, ask.bottino(i, h))
  for (const t of ADVERSARY_TYPES) for (const [m, h] of ADVERSARY_MOMENTS) add('avversari', `${t}: ${m}`, ask.avversari(t, h))
  for (const e of ENVIRONMENTS) for (const [k, h] of ENV_TWISTS) add('ambienti', `${e}: ${k}`, ask.ambienti(e, h))
  for (const n of NEGOTIATIONS) for (const [k, h] of NEGOTIATION_FOCUS) add('trattative', `${n}: ${k}`, ask.trattative(n, h))
  for (const e of SCENE_ENDINGS) for (const [k, h] of ENDING_KINDS) add('finali', `${e}: ${k}`, ask.finali(e, h))
  for (const c of COMMUNITIES) for (const [k, h] of COMMUNITY_FOCUS) add('comunita', `${c}: ${k}`, ask.comunita(c, h))
  for (const w of WEATHER) add('meteo', w, ask.meteo(w))
  for (const d of DILEMMAS) add('dilemmi', d, ask.dilemmi(d))
  for (const h of HOOK_KINDS) for (const [k, hint] of HOOK_USES) add('agganci', `${h}: ${k}`, ask.agganci(h, hint))
  for (const s of SENSES) add('sensi', s, ask.sensi(s))
  for (const d of DRAMAS) add('drammi', d, ask.drammi(d))
  for (const c of CAMPAIGN) add('campagna', c, ask.campagna(c))
  for (const p of PREP) add('preparazione', p, ask.preparazione(p))
  return out
}

let cache: AiPreset[] | null = null

/** Tutti gli spunti, costruiti una volta */
export function aiPresets(): AiPreset[] {
  cache ??= build()
  return cache
}

/** Ricerca per parole (tutte presenti, senza accenti) e per categoria */
export function searchPresets(query: string, category: PresetCategory | '' = ''): AiPreset[] {
  const fold = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
  const words = fold(query).split(/\s+/).filter(Boolean)
  return aiPresets().filter((p) => (!category || p.category === category) && words.every((w) => fold(`${p.title} ${p.ask}`).includes(w)))
}
