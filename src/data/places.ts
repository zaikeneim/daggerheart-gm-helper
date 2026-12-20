/** Tabelle per costruire luoghi, scritte per l'app. */

export type Biome = 'città' | 'villaggio' | 'rovine' | 'foresta' | 'montagna' | 'palude' | 'deserto' | 'costa' | 'sotterraneo' | 'tempio' | 'fortezza' | 'arcano'

export interface BiomeTable {
  label: string
  names: [string[], string[]]
  sights: string[]
  sounds: string[]
  smells: string[]
  touch: string[]
  poi: string[]
  hazards: string[]
  zones: string[]
}

export const BIOMES: Record<Biome, BiomeTable> = {
  città: {
    label: 'Città',
    names: [['Porta', 'Borgo', 'Piazza', 'Quartiere', 'Mercato', 'Vicolo'], ['delle Lanterne', 'dei Sette Ponti', 'Cenere', 'del Sale', 'Vecchia', 'dei Mastri']],
    sights: ['insegne dipinte che cigolano al vento', 'panni stesi tra le finestre', 'guardie annoiate a ogni incrocio', 'una statua senza testa al centro della piazza', 'tetti di ardesia lucidi di pioggia', 'bambini che corrono tra le gambe dei passanti'],
    sounds: ['il vociare del mercato', 'campane che non vanno d’accordo', 'ruote di carro sui ciottoli', 'un venditore che canta i prezzi', 'martelli di una bottega', 'una lite dietro una porta chiusa'],
    smells: ['pane appena sfornato', 'fogna e spezie insieme', 'cera di candele del tempio', 'fumo di carbone', 'pesce di ieri', 'profumo costoso di un nobile di passaggio'],
    touch: ['la folla che spinge', 'ciottoli consumati e scivolosi', 'l’aria umida tra i palazzi', 'il calore dei forni lungo la via'],
    poi: ['una locanda dove tutti sanno tutto', 'la bottega di un armaiolo in debito', 'la torre della guardia cittadina', 'un tempio mezzo in restauro', 'il molo dei contrabbandieri', 'un giardino pubblico chiuso da anni', 'la casa d’aste', 'la biblioteca civica con un’ala proibita'],
    hazards: ['una rissa che si allarga', 'un incendio in un magazzino', 'un ponte che cede sotto il carico', 'una retata della guardia', 'borseggiatori organizzati'],
    zones: ['la piazza affollata', 'i tetti', 'il vicolo stretto', 'la scalinata del tempio', 'il mercato coperto'],
  },
  villaggio: {
    label: 'Villaggio',
    names: [['Fonte', 'Campo', 'Pozzo', 'Mulino', 'Guado', 'Colle'], ['Chiaro', 'dei Meli', 'di Sotto', 'Quieto', 'delle Oche', 'Rosso']],
    sights: ['orti ordinati dietro staccionate storte', 'un pozzo con un secchio nuovo', 'fumo dai camini', 'una fila di bucato bianco', 'porte chiuse al vostro arrivo', 'un albero enorme al centro del paese'],
    sounds: ['galline e cani', 'il cigolio del mulino', 'un canto di lavoro nei campi', 'il silenzio quando passate', 'un martello di fabbro', 'campanacci lontani'],
    smells: ['fieno', 'letame e fiori selvatici', 'zuppa di cipolle', 'legna bagnata', 'sapone di cenere'],
    touch: ['terra battuta sotto gli stivali', 'il sole caldo sulle spalle', 'vento che sa di pioggia'],
    poi: ['la casa dell’anziana che sa tutto', 'il granaio comune', 'l’unica taverna', 'il santuario di pietra', 'la fattoria abbandonata al confine', 'il guado del fiume'],
    hazards: ['un raccolto malato', 'bestie che attaccano il bestiame', 'una faida tra famiglie', 'un’inondazione improvvisa'],
    zones: ['la piazza del pozzo', 'il granaio', 'i campi di grano', 'il ponte sul fiume', 'il limitare del bosco'],
  },
  rovine: {
    label: 'Rovine',
    names: [['Rovine di', 'Sala di', 'Torre di', 'Resti di', 'Cripta di'], ['Aldamar', 'Vessenhal', 'Oroth', 'Silbrand', 'Nemeris', 'Kaelvor']],
    sights: ['colonne spezzate avvolte dall’edera', 'mosaici sbiaditi di un popolo dimenticato', 'segni di un accampamento recente', 'statue con il volto scalpellato', 'un arco ancora intatto contro ogni logica', 'ossa sparse in un ordine strano'],
    sounds: ['vento che fischia nelle crepe', 'pietre che si assestano', 'ali di pipistrello', 'un gocciolio regolare', 'un’eco che risponde in ritardo'],
    smells: ['muffa e pietra umida', 'cenere antica', 'terra smossa', 'resina di un fuoco spento da poco'],
    touch: ['polvere fine come farina', 'pietra fredda anche al sole', 'radici che spaccano il pavimento'],
    poi: ['una camera sigillata', 'l’altare di un dio senza nome', 'una biblioteca crollata a metà', 'un pozzo che scende troppo', 'la sala del trono invasa dagli alberi', 'una mappa incisa nel muro'],
    hazards: ['pavimento che crolla', 'trappole antiche', 'altri saccheggiatori', 'uno spirito legato al luogo', 'aria viziata nei sotterranei'],
    zones: ['il cortile crollato', 'la scalinata spezzata', 'la galleria delle statue', 'la cripta', 'il muro di cinta'],
  },
  foresta: {
    label: 'Foresta',
    names: [['Bosco', 'Selva', 'Macchia', 'Radura', 'Forra'], ['Grigia', 'dei Sussurri', 'Antica', 'del Cervo Bianco', 'Fonda', 'Verdefonda']],
    sights: ['tronchi coperti di muschio', 'luce che filtra a lame tra le foglie', 'funghi che crescono in cerchio', 'segni di artigli sulla corteccia', 'un sentiero che non dovrebbe esserci', 'nebbia bassa tra le felci'],
    sounds: ['il picchio che batte', 'foglie secche sotto passi invisibili', 'un ruscello nascosto', 'improvviso silenzio degli uccelli', 'rami che scricchiolano sopra di voi'],
    smells: ['resina di pino', 'terra bagnata', 'fiori dolciastri', 'carcassa lontana', 'fumo di un fuoco di carbonai'],
    touch: ['rovi che si impigliano ai vestiti', 'aria fresca e umida', 'terreno morbido di foglie'],
    poi: ['un albero cavo abbastanza grande per dormirci', 'la capanna di un eremita', 'un cerchio di pietre', 'la tana di una bestia', 'un ponte di liane', 'un lago immobile come uno specchio'],
    hazards: ['bestie territoriali', 'nebbia in cui ci si perde', 'piante velenose', 'spiriti del bosco offesi', 'un incendio che avanza'],
    zones: ['la radura', 'tra gli alberi fitti', 'sopra i rami', 'il letto del ruscello', 'il pendio di felci'],
  },
  montagna: {
    label: 'Montagna',
    names: [['Passo', 'Picco', 'Cresta', 'Vetta', 'Gola'], ['del Corvo', 'Gelido', 'dei Giganti', 'Spezzato', 'd’Argento', 'Senza Nome']],
    sights: ['nuvole sotto i vostri piedi', 'bandiere di preghiera sbrindellate', 'aquile che girano in tondo', 'un ghiacciaio azzurro', 'scalini scavati nella roccia', 'resti di una carovana'],
    sounds: ['il vento che ulula', 'sassi che rotolano', 'il crepitio del ghiaccio', 'il vostro respiro affannato', 'un corno lontano'],
    smells: ['aria sottile e pulita', 'neve', 'pietra scaldata dal sole', 'fumo di un rifugio'],
    touch: ['roccia tagliente sotto le mani', 'freddo che morde le dita', 'vento che spinge verso il vuoto'],
    poi: ['un rifugio di pastori', 'un monastero aggrappato alla parete', 'una miniera abbandonata', 'un ponte di pietra naturale', 'una grotta che respira'],
    hazards: ['valanga', 'sentiero franato', 'tormenta improvvisa', 'bestie delle alture', 'mal di montagna'],
    zones: ['la cengia stretta', 'il ponte di pietra', 'il rifugio', 'la parete a strapiombo', 'il nevaio'],
  },
  palude: {
    label: 'Palude',
    names: [['Acquitrino', 'Stagno', 'Pantano', 'Canneto', 'Barena'], ['dei Morti', 'Verde', 'delle Lucciole', 'Nero', 'Sommerso']],
    sights: ['alberi morti che escono dall’acqua', 'luci pallide sopra lo stagno', 'palafitte marce', 'bolle che salgono dal fondo', 'canne più alte di voi'],
    sounds: ['rane a centinaia', 'uno sciabordio vicino', 'insetti che ronzano', 'un gorgoglio profondo'],
    smells: ['uova marce', 'acqua stagnante', 'fiori di loto', 'fango caldo'],
    touch: ['fango che risucchia gli stivali', 'umidità appiccicosa', 'zanzare sulla pelle'],
    poi: ['la capanna della strega delle erbe', 'un’isola asciutta con un idolo', 'una barca affondata a metà', 'un villaggio su palafitte'],
    hazards: ['sabbie mobili', 'miasmi', 'predatori sott’acqua', 'luci che attirano fuori strada'],
    zones: ['l’isolotto', 'le passerelle', 'il canneto', 'l’acqua profonda', 'la riva fangosa'],
  },
  deserto: {
    label: 'Deserto',
    names: [['Dune', 'Oasi', 'Mare', 'Pianura', 'Canyon'], ['Rosse', 'di Vetro', 'Assetato', 'del Sole Nero', 'Silente']],
    sights: ['miraggi all’orizzonte', 'scheletri di bestie enormi', 'una carovana ferma', 'rovine mezze sepolte', 'cielo bianco di calore'],
    sounds: ['sabbia che canta nel vento', 'il silenzio assoluto', 'campanelli di cammelli', 'il crepitio della roccia che si raffredda'],
    smells: ['polvere', 'spezie di una carovana', 'acqua, finalmente', 'pelle bruciata dal sole'],
    touch: ['sabbia ovunque', 'calore che toglie il fiato', 'notte improvvisamente gelida'],
    poi: ['un’oasi contesa', 'un tempio scavato nella roccia', 'un pozzo prosciugato', 'un campo di vetro fuso'],
    hazards: ['tempesta di sabbia', 'sete', 'scorpioni giganti', 'predoni', 'terreno che frana nelle doline'],
    zones: ['la cresta della duna', 'l’avvallamento', 'le rocce', 'l’oasi', 'la carovana'],
  },
  costa: {
    label: 'Costa e mare',
    names: [['Baia', 'Scoglio', 'Faro', 'Porto', 'Cala'], ['delle Sirene', 'Grigia', 'del Naufragio', 'Salata', 'dei Venti']],
    sights: ['un faro spento', 'scogli neri e lucidi', 'relitti sulla spiaggia', 'gabbiani su un carico di pesce', 'vele all’orizzonte'],
    sounds: ['onde contro la roccia', 'sartie che vibrano', 'richiami dei marinai', 'una campana di boa'],
    smells: ['sale e alghe', 'catrame', 'pesce fritto', 'legno bagnato'],
    touch: ['spruzzi gelidi', 'sabbia bagnata', 'vento che non smette mai'],
    poi: ['una grotta marina con l’alta marea', 'la taverna del porto', 'il cantiere navale', 'un faro abitato da qualcuno che non dovrebbe esserci'],
    hazards: ['marea che sale', 'tempesta', 'creature degli abissi', 'pirati', 'scogli nascosti'],
    zones: ['il molo', 'la spiaggia', 'gli scogli', 'il ponte della nave', 'la grotta marina'],
  },
  sotterraneo: {
    label: 'Sotterraneo',
    names: [['Gallerie di', 'Pozzi di', 'Cunicoli di', 'Abisso di', 'Vene di'], ['Morn', 'Duskhollow', 'Ferrofondo', 'Tarath', 'Buionero']],
    sights: ['cristalli che riflettono la vostra luce', 'binari di una vecchia miniera', 'impronte nel fango', 'funghi luminosi', 'un lago sotterraneo'],
    sounds: ['gocce che cadono', 'l’eco dei vostri passi', 'un raschiare lontano', 'l’acqua che scorre sotto il pavimento'],
    smells: ['minerale e ferro', 'aria chiusa', 'guano', 'olio di lampada'],
    touch: ['pareti umide', 'freddo costante', 'passaggi in cui strisciare'],
    poi: ['una città nanica dimenticata', 'un altare di stalagmiti', 'una forgia ancora calda', 'un pozzo verso il basso', 'un nido'],
    hazards: ['crolli', 'gas', 'buio totale', 'predatori ciechi', 'allagamenti'],
    zones: ['la galleria principale', 'la caverna grande', 'la cengia sul baratro', 'il cunicolo', 'il lago sotterraneo'],
  },
  tempio: {
    label: 'Tempio o santuario',
    names: [['Tempio di', 'Santuario di', 'Abbazia di', 'Cappella di', 'Altare di'], ['Luce Serena', 'Vasheth', 'Sette Voci', 'Aurora', 'Pietà']],
    sights: ['vetrate colorate', 'incenso che sale a spirale', 'pellegrini in ginocchio', 'reliquie dietro grate dorate', 'affreschi di una guerra celeste'],
    sounds: ['canti a più voci', 'passi che riecheggiano', 'una preghiera sussurrata', 'campane'],
    smells: ['incenso', 'cera', 'fiori offerti', 'olio sacro'],
    touch: ['marmo liscio e freddo', 'aria ferma', 'il calore delle candele'],
    poi: ['la cripta dei santi', 'lo scriptorium', 'il chiostro', 'la stanza del tesoro', 'il campanile'],
    hazards: ['guardiani consacrati', 'una profanazione in corso', 'fanatici', 'reliquie maledette'],
    zones: ['la navata', 'il pulpito', 'il matroneo', 'la cripta', 'il chiostro'],
  },
  fortezza: {
    label: 'Castello o fortezza',
    names: [['Rocca', 'Forte', 'Castello', 'Bastione', 'Torre'], ['Nera', 'dell’Aquila', 'di Confine', 'Sanguigna', 'Vigile']],
    sights: ['stendardi logori', 'feritoie da cui qualcuno guarda', 'un ponte levatoio', 'segni di un assedio', 'cortili pieni di soldati'],
    sounds: ['ordini gridati', 'catene del ponte', 'fabbri al lavoro', 'passi di ronda'],
    smells: ['cavalli', 'fumo di cucina', 'olio per armi', 'pietra umida'],
    touch: ['correnti d’aria nei corridoi', 'scale strette e consumate', 'porte pesanti'],
    poi: ['la sala del consiglio', 'le prigioni', 'l’armeria', 'la cappella privata', 'un passaggio segreto'],
    hazards: ['guarnigione in allerta', 'un traditore interno', 'olio bollente dalle mura', 'un assedio imminente'],
    zones: ['il cortile', 'le mura', 'la torre', 'la sala grande', 'le prigioni'],
  },
  arcano: {
    label: 'Luogo arcano',
    names: [['Soglia', 'Specchio', 'Giardino', 'Osservatorio', 'Vortice'], ['delle Stelle', 'Invertito', 'del Sogno', 'Cristallino', 'Sospeso']],
    sights: ['isole di terra che fluttuano', 'colori che non hanno nome', 'rune che si riscrivono da sole', 'il cielo di un’altra stagione', 'la vostra ombra che si muove in ritardo'],
    sounds: ['un accordo che non finisce', 'voci che ripetono i vostri pensieri', 'il ronzio della magia', 'nulla, nemmeno il vostro respiro'],
    smells: ['ozono', 'fiori mai visti', 'carta bruciata', 'ricordi d’infanzia'],
    touch: ['gravità capricciosa', 'aria che frizza sulla pelle', 'tempo che scorre a scatti'],
    poi: ['un portale spento', 'la biblioteca di un arcimago', 'un cuore di cristallo pulsante', 'un giardino di statue viventi'],
    hazards: ['magia instabile', 'guardiani evocati', 'distorsioni del tempo', 'illusioni'],
    zones: ['la piattaforma sospesa', 'il cerchio runico', 'la scala a spirale', 'il giardino di cristallo', 'il portale'],
  },
}

/** Tempo atmosferico possibile a qualsiasi ora */
export const WEATHER = ['pioggia fine e insistente', 'vento che porta via le parole', 'nebbia densa', 'nuvole basse e minacciose', 'neve leggera', 'temporale in arrivo', 'aria limpida dopo la pioggia', 'un freddo che punge']
/** Tempo atmosferico solo con la luce del giorno */
export const DAY_WEATHER = ['sole pieno, senza ombra', 'caldo afoso', 'cielo rosso di polvere', 'nuvole alte che corrono veloci']

/** Momenti della giornata con la luce che li accompagna: niente sole a mezzanotte */
export const TIMES_OF_DAY: { time: string; day: boolean; light: string[] }[] = [
  { time: 'all’alba', day: true, light: ['luce dorata e bassa', 'ombre lunghe'] },
  { time: 'a metà mattina', day: true, light: ['una luce chiara e fresca', 'una luce grigia e piatta'] },
  { time: 'a mezzogiorno', day: true, light: ['il sole a picco', 'una luce bianca che acceca'] },
  { time: 'nel pomeriggio', day: true, light: ['luce calda e polverosa', 'ombre che si allungano'] },
  { time: 'al tramonto', day: true, light: ['luce rossa e bassa', 'ombre lunghe'] },
  { time: 'di sera', day: false, light: ['lampade e torce', 'bagliori di fuochi lontani'] },
  { time: 'a notte fonda', day: false, light: ['la luna piena', 'il buio quasi totale'] },
  { time: 'poco prima dell’alba', day: false, light: ['un grigio senza ombre', 'le ultime stelle'] },
]
export const MOOD = ['tranquillo, troppo tranquillo', 'teso, come prima di una tempesta', 'festoso', 'in lutto', 'sospettoso verso gli stranieri', 'frenetico', 'dimenticato dal mondo']
export const HISTORY = [
  'un tempo era un luogo sacro, poi qualcosa lo ha profanato',
  'qui si è combattuta una battaglia che nessuno ricorda con orgoglio',
  'è stato costruito da un popolo scomparso',
  'era ricco finché la sua risorsa principale si è esaurita',
  'è nato come rifugio per chi fuggiva da una guerra',
  'è cambiato di mano tre volte negli ultimi dieci anni',
  'una famiglia potente lo controlla da generazioni',
  'è sorto attorno a un evento miracoloso',
]
export const RULERS = [
  'un consiglio di anziani litigiosi',
  'una gilda di mercanti',
  'un signore assente che manda solo esattori',
  'un culto che si presenta come benefico',
  'nessuno: ognuno bada a sé',
  'una capitana di ventura e i suoi uomini',
  'una creatura antica che chiede tributi',
]
export const SECRETS = [
  'sotto le fondamenta c’è qualcosa che non deve svegliarsi',
  'chi comanda è sotto ricatto',
  'la sparizione recente di un bambino non è un incidente',
  'un passaggio nascosto collega due punti lontani',
  'la reliquia esposta è un falso',
  'una fazione rivale ha già un infiltrato qui',
  'la gente del posto ha fatto un patto e ora deve pagare',
  'il luogo è una prigione, e il prigioniero è ancora vivo',
]
export const TWISTS = [
  'arriva qualcuno che conosce un PG',
  'il luogo è più popolato di quanto sembri',
  'la via da cui siete venuti è chiusa',
  'qualcuno vi stava aspettando',
  'la situazione è peggiore di quanto vi avevano detto',
  'un PNG chiede aiuto, ma mente su un dettaglio',
]
export const TASTES = ['polvere in gola', 'sale sulle labbra', 'ferro, come sangue', 'dolce di fiori', 'fumo', 'aria pulita e fredda']
