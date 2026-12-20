import type { RollOutcome } from '../rules/constants.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Spunti narrativi originali per il GM. I nomi delle mosse seguono l'elenco del
 * manuale (cap. 3 "Example GM Moves"), le descrizioni e gli esempi sono nostri.
 */

export interface GmMove {
  name: string
  hint: string
  examples: string[]
  /** 1 = morbida ... 5 = dura */
  weight: 1 | 2 | 3 | 4 | 5
}

export const GM_MOVES: GmMove[] = [
  {
    name: t('Mostra come reagisce il mondo'),
    hint: t('Racconta l\'effetto dell\'azione e apri una nuova possibilità.'),
    examples: [t('La porta cede e dietro c\'è una stanza allagata con qualcosa che si muove sott\'acqua.'), t('Il mercante, colpito, abbassa il prezzo ma chiede un favore in cambio.')],
    weight: 1,
  },
  {
    name: t('Fai una domanda e costruisci sulla risposta'),
    hint: t('Chiedi a un giocatore un dettaglio e rendilo vero.'),
    examples: [t('"Cosa noti in questa città che ti ricorda casa?"'), t('"Chi ti ha insegnato a riconoscere questo veleno?"')],
    weight: 1,
  },
  {
    name: t('Fai agire un PNG secondo il suo movente'),
    hint: t('Ogni PNG vuole qualcosa: mostralo in azione.'),
    examples: [t('La guardia corrotta manda un ragazzino ad avvisare il suo capo.'), t('L\'alleato ferito si trascina verso l\'uscita invece di aiutare.')],
    weight: 2,
  },
  {
    name: t('Fai leva sugli obiettivi del personaggio'),
    hint: t('Metti davanti al PG ciò che desidera, e il prezzo per ottenerlo.'),
    examples: [t('Il sigillo che il ladro cerca è al collo del capitano delle guardie.'), t('Una lettera con la calligrafia della sorella scomparsa.')],
    weight: 2,
  },
  {
    name: t('Segnala una minaccia imminente fuori scena'),
    hint: t('Un orologio che ticchetta: devono muoversi adesso.'),
    examples: [t('Una campana d\'allarme comincia a suonare dall\'altra parte del porto.'), t('Il terreno vibra: qualcosa di grosso si avvicina.')],
    weight: 2,
  },
  {
    name: t('Rivela una verità sgradita o un pericolo inatteso'),
    hint: t('Alza la tensione: nuove informazioni cambiano i piani.'),
    examples: [t('Il committente era morto da tre giorni quando vi ha assunti.'), t('Il ponte che volevate usare è già stato tagliato.')],
    weight: 3,
  },
  {
    name: t('Costringi il gruppo a dividersi'),
    hint: t('Un crollo, una corrente, una porta che si chiude: due scene parallele.'),
    examples: [t('La grata cala tra la maga e il resto del gruppo.'), t('La folla trascina via il bardo verso il palco.')],
    weight: 3,
  },
  {
    name: t('Fai segnare Stress come conseguenza'),
    hint: t('Ce la fa, ma gli costa. Chiedi perché è stressante.'),
    examples: [t('Arrivi in cima, ma le braccia tremano: segna uno Stress.'), t('Reggi lo sguardo del demone, ma qualcosa dentro di te si incrina.')],
    weight: 3,
  },
  {
    name: t('Fai una mossa che i personaggi non vedono'),
    hint: t('Avanza un conto alla rovescia, prepara un\'imboscata. "Va tutto bene… per ora."'),
    examples: [t('Fai scendere di uno il conto alla rovescia del rituale, senza spiegare.'), t('Aggiungi un dado al prossimo attacco del capo.')],
    weight: 3,
  },
  {
    name: t('Mostra i danni collaterali'),
    hint: t('Le azioni potenti hanno effetti sul mondo intorno.'),
    examples: [t('La freccia mancata recide la corda della lanterna: la paglia prende fuoco.'), t('L\'incantesimo fa crollare la bancarella di un innocente.')],
    weight: 3,
  },
  {
    name: t('Rimuovi una condizione o un effetto temporaneo'),
    hint: t('Racconta chi o cosa lo interrompe.'),
    examples: [t('Il bandito taglia i rampicanti che lo trattenevano.'), t('Il vento disperde la nebbia magica.')],
    weight: 3,
  },
  {
    name: t('Cambia l\'ambiente'),
    hint: t('Usa un\'azione dell\'ambiente o trasforma lo spazio.'),
    examples: [t('Il ponte di corda si spezza a metà.'), t('La marea sale e allaga la grotta fino alle ginocchia.')],
    weight: 4,
  },
  {
    name: t('Metti sotto i riflettori un avversario'),
    hint: t('Un avversario si muove entro distanza Ravvicinata e agisce.'),
    examples: [t('Il bruto carica il guaritore.'), t('Il cecchino cambia posizione e prende la mira.')],
    weight: 4,
  },
  {
    name: t('Cattura qualcuno o qualcosa di importante'),
    hint: t('Togli ciò che il gruppo desidera o di cui ha bisogno.'),
    examples: [t('L\'arma vola dalle mani del guerriero e finisce nel pozzo.'), t('L\'informatore viene trascinato via da uomini incappucciati.')],
    weight: 4,
  },
  {
    name: t('Usa il passato di un PG contro di lui'),
    hint: t('Un volto, un errore, una promessa del background tornano a galla.'),
    examples: [t('Il capitano nemico porta lo stemma della famiglia del PG.'), t('Qualcuno riconosce il PG come il ladro di tre anni fa.')],
    weight: 5,
  },
  {
    name: t('Togli un\'opportunità per sempre'),
    hint: t('Quando è grave davvero: una strada si chiude definitivamente.'),
    examples: [t('Il passaggio segreto crolla: resta solo la via delle fogne.'), t('L\'unico che conosceva la parola d\'ordine muore.')],
    weight: 5,
  },
]

export const OUTCOME_GUIDE: Record<RollOutcome, { say: string; do: string; weights: number[] }> = {
  crit: {
    say: t('Ottieni ciò che vuoi e qualcosa in più. Guadagni una Speranza e liberi uno Stress. Raccontami come succede…'),
    do: t('Lascia descrivere il giocatore, poi offri un vantaggio extra (danno aggiuntivo, vantaggio sul prossimo tiro, un\'informazione in più).'),
    weights: [1, 2],
  },
  successHope: {
    say: t('Ce la fai, e bene. Guadagni una Speranza. Raccontami come succede…'),
    do: t('Mostra come il mondo reagisce al successo, poi chiedi "cosa fate adesso?". I giocatori mantengono il controllo.'),
    weights: [1, 2],
  },
  successFear: {
    say: t('Ottieni ciò che vuoi, ma a un prezzo. Guadagno una Paura ed ecco cosa succede…'),
    do: t('Onora il successo, poi aggiungi un costo: contrattacco, Stress, un nuovo ostacolo più avanti. Non annullare il risultato.'),
    weights: [2, 3, 4],
  },
  failHope: {
    say: t('Non va come speravi, ma guadagni una Speranza. Ecco cosa succede…'),
    do: t('Complicazione minore: un pericolo nuovo, un attacco, Stress o un danno collaterale. Usa mosse morbide.'),
    weights: [2, 3],
  },
  failFear: {
    say: t('Va male. Guadagno una Paura ed ecco cosa succede…'),
    do: t('Complicazione grave: brutte notizie, più avversari addosso, il gruppo separato, un\'occasione persa. Usa mosse dure.'),
    weights: [4, 5],
  },
}

export const COMPLICATION_CONTEXTS = ['combattimento', 'sociale', 'esplorazione', 'viaggio', 'furtività', 'magia'] as const
export type ComplicationContext = (typeof COMPLICATION_CONTEXTS)[number]

export const COMPLICATIONS: Record<ComplicationContext, string[]> = {
  combattimento: [
    t('L\'arma resta incastrata nello scudo del nemico.'),
    t('Un secondo avversario sbuca dal fianco scoperto.'),
    t('Il pavimento cede sotto il peso della mischia.'),
    t('Il nemico colpito indietreggia verso una leva o un allarme.'),
    t('Il fumo riempie la stanza: la visibilità crolla.'),
    t('Un alleato PNG viene messo alle strette e chiede aiuto.'),
    t('Il colpo va a segno, ma il nemico afferra il PG e lo trascina con sé.'),
    t('Una lanterna cade: il fuoco divide il campo di battaglia.'),
    t('Il capo nemico ordina la ritirata… verso l\'obiettivo del gruppo.'),
    t('Un avversario abbattuto lascia cadere qualcosa che fa gola a tutti.'),
  ],
  sociale: [
    t('L\'interlocutore accetta, ma vuole un pegno.'),
    t('Un terzo ascolta la conversazione da dietro una tenda.'),
    t('Una parola di troppo offende una tradizione locale.'),
    t('L\'accordo arriva, ma con una scadenza impossibile.'),
    t('Il PNG dice la verità… ma non tutta.'),
    t('Arriva un rivale che offre di più.'),
    t('La folla si schiera, e non dalla vostra parte.'),
    t('Il PNG riconosce qualcosa nel PG che lui preferirebbe nascondere.'),
    t('Il favore concesso mette nei guai qualcun altro.'),
    t('Un pettegolezzo sulla vostra missione inizia a girare in città.'),
  ],
  esplorazione: [
    t('La mappa è sbagliata: il passaggio finisce nel vuoto.'),
    t('Le torce si stanno esaurendo più in fretta del previsto.'),
    t('Tracce fresche indicano che qualcuno vi precede.'),
    t('Il tesoro è protetto da un meccanismo ancora attivo.'),
    t('Un\'eco porta la vostra voce molto più lontano del voluto.'),
    t('L\'aria diventa pesante: gas, spore o magia stantia.'),
    t('Una creatura ha fatto il nido proprio nel punto di passaggio.'),
    t('Una scritta sul muro contraddice ciò che sapevate.'),
    t('La porta si chiude alle vostre spalle.'),
    t('Trovate i resti di un altro gruppo di avventurieri.'),
  ],
  viaggio: [
    t('Il tempo cambia di colpo: tempesta, nebbia o gelo.'),
    t('Una cavalcatura si azzoppa o scappa.'),
    t('Il guado è più profondo del previsto.'),
    t('Un posto di blocco chiede documenti che non avete.'),
    t('Le provviste si rivelano avariate.'),
    t('Una carovana in difficoltà chiede aiuto lungo la strada.'),
    t('Qualcuno vi segue a distanza da due giorni.'),
    t('La strada principale è sorvegliata: serve una deviazione.'),
    t('Un ponte crollato obbliga a cercare un altro passaggio.'),
    t('Un villaggio lungo la via è stato abbandonato in fretta.'),
  ],
  furtività: [
    t('Un cane comincia ad annusare nella vostra direzione.'),
    t('Il cambio della guardia arriva in anticipo.'),
    t('Un servitore vi vede ma non dà l\'allarme… per ora.'),
    t('La chiave giusta si spezza nella serratura.'),
    t('Qualcun altro si sta intrufolando nello stesso momento.'),
    t('Una trave scricchiola proprio sopra la sala delle guardie.'),
    t('La luna esce dalle nuvole e illumina il cortile.'),
    t('L\'oggetto rubato è più pesante o ingombrante del previsto.'),
    t('Un allarme magico si attiva in silenzio.'),
    t('L\'uscita pianificata è stata sbarrata.'),
  ],
  magia: [
    t('L\'incantesimo riesce, ma lascia una traccia visibile per chilometri.'),
    t('La magia attira l\'attenzione di un\'entità curiosa.'),
    t('Un effetto secondario imprevisto colpisce un alleato.'),
    t('L\'energia residua carica un oggetto vicino.'),
    t('Il focus dell\'incantatore si incrina.'),
    t('L\'incantesimo apre una porta che doveva restare chiusa.'),
    t('Gli animali nei dintorni impazziscono.'),
    t('Per un attimo l\'incantatore vede qualcosa che non dovrebbe.'),
    t('Il tempo o lo spazio si piegano: siete in un posto leggermente diverso.'),
    t('La magia funziona, ma serve un prezzo da pagare più tardi.'),
  ],
}

export const FEAR_MOVE_IDEAS: string[] = [
  t('Rinforzi inattesi entrano in scena da un\'entrata che nessuno aveva notato.'),
  t('Il capo nemico si trasforma o rivela un potere nascosto.'),
  t('L\'ambiente esplode, crolla o si allaga, cambiando il terreno di scontro.'),
  t('Il cattivo fugge con un mezzo che nessuno si aspettava.'),
  t('Un avversario ferito entra in furia: da ora infligge più danni.'),
  t('Un ostaggio viene portato sul campo e usato come scudo.'),
  t('Un avversario usa un\'Esperienza per rendere il tiro più difficile (spendi Paura).'),
  t('Interrompi i giocatori e metti subito sotto i riflettori un avversario.'),
  t('Un rituale fa un balzo in avanti nel suo conto alla rovescia.'),
  t('Un alleato del gruppo viene corrotto o rivela di essere una spia.'),
  t('Una creatura enorme appare all\'orizzonte e cambia le priorità di tutti.'),
  t('La luce si spegne ovunque: buio e disvantaggio per chi non vede.'),
]

// --- Generatore di PNG -----------------------------------------------------

export const NAME_START = ['Al', 'Bra', 'Cor', 'Da', 'El', 'Fen', 'Gar', 'Hal', 'Is', 'Jor', 'Ka', 'Lu', 'Mar', 'Ny', 'Or', 'Pel', 'Quin', 'Ros', 'Sel', 'Tam', 'Ul', 'Vey', 'Wren', 'Zo', 'Ash', 'Bel', 'Cae', 'Dru', 'Ema', 'Fi']
export const NAME_MIDDLE = ['', '', 'a', 'e', 'i', 'o', 'an', 'el', 'ri', 'ma', 'dor', 'lin']
export const NAME_END = ['n', 'ra', 'th', 'wyn', 'ric', 'ssa', 'mir', 'lo', 'ne', 'dax', 'bel', 'ka', 'vin', 'ris', 'mo', 'dra', 'sk', 'len']
export const SURNAMES = ['Pietrafonda', 'Ventogrigio', 'Mezzaluna', 'Brancaforte', 'Acquaferma', 'Fuliggine', 'Rovoscuro', 'Cantalupo', 'Spinabianca', 'Ferrovecchio', 'Nebbiarossa', 'Piumacorta', 'Salvapietra', 'Tintoretti', 'Bruciamonte', 'Cardo', 'Lanternina', 'Sottoponte']

export const NPC_ROLES = [
  'locandiera', t('capitano di porto'), 'contrabbandiere', t('sacerdotessa di un culto minore'), t('guardia cittadina'), 'archivista',
  t('mercante di spezie'), t('cacciatore di taglie'), 'fabbro', 'erborista', t('nobile decaduto'), t('capo carovana'), 'cartografa',
  t('ladro in pensione'), t('bardo girovago'), t('esattore delle tasse'), t('guaritore di villaggio'), 'mercenaria', 'pescatore',
  t('studente di magia'), t('giudice itinerante'), 'minatore', t('domatrice di bestie'), t('spia di una casata'), 'eremita',
]

export const NPC_WANTS = [
  t('saldare un debito prima che sia tardi'), t('proteggere un segreto di famiglia'), t('vendicare un torto subito'), t('lasciare la città senza essere visto'),
  t('ottenere il riconoscimento che crede di meritare'), t('ritrovare una persona scomparsa'), t('arricchirsi in fretta'), t('mantenere la pace a ogni costo'),
  t('dimostrare il proprio valore a un genitore'), t('scoprire la verità su un evento del passato'), t('liberarsi da un patto magico'), t('conquistare il cuore di qualcuno'),
  t('far cadere un rivale'), t('recuperare un oggetto perduto'), t('espiare una colpa'), t('ottenere protezione per la sua gente'),
]

export const NPC_QUIRKS = [
  t('parla sempre al plurale'), t('colleziona bottoni'), t('non guarda mai negli occhi'), t('ride nei momenti sbagliati'), t('cita proverbi inventati'),
  t('tamburella le dita quando mente'), t('porta un animaletto nascosto in tasca'), t('sussurra anche quando non serve'), t('corregge la grammatica altrui'),
  t('mangia di continuo'), t('ha una cicatrice di cui racconta ogni volta una storia diversa'), t('usa soprannomi per tutti'), t('crede a ogni superstizione'),
  t('si inchina troppo'), t('fischietta la stessa melodia'), t('odora di fumo e cannella'),
]

export const NPC_SECRETS = [
  t('lavora di nascosto per il nemico del gruppo'), t('è ricercato in un\'altra regione'), t('ha visto qualcosa che non doveva'), t('è in realtà di nobili origini'),
  t('deve la vita a uno dei PG (senza che lui lo sappia)'), t('ha rubato l\'oggetto che tutti cercano'), t('è sotto l\'effetto di una maledizione'),
  t('ha un figlio tenuto in ostaggio'), t('conosce un passaggio segreto'), t('sta morendo e non l\'ha detto a nessuno'), t('non è chi dice di essere'),
  t('nasconde un potere magico'), t('ha tradito i suoi vecchi compagni'), t('sa dove si trova il covo dei banditi'),
]

export const NPC_VOICES = [
  t('voce roca e lenta'), t('parlata velocissima'), t('tono cantilenante'), t('accento marcato'), t('voce profonda e calma'), t('voce squillante ed entusiasta'),
  t('tono sarcastico'), t('tono formale e ampolloso'), t('voce timida, frasi a metà'), t('tono burbero e sbrigativo'), t('voce dolce ma ferma'), t('tono teatrale'),
]

// --- Luoghi -----------------------------------------------------------------

// --- Agganci d'avventura ----------------------------------------------------

export const HOOK_PATRONS = [
  t('una vedova di un mercante'), t('il consiglio del villaggio'), t('un ordine di monaci'), t('una gilda di ladri'), t('un nobile in esilio'),
  t('una creatura del bosco'), t('un vecchio compagno di un PG'), t('un fantasma'), t('una capitana di vascello'), t('un bambino con una mappa'),
]
export const HOOK_GOALS = [
  t('recuperare un oggetto rubato'), t('scortare qualcuno attraverso territori ostili'), t('scoprire chi sta avvelenando i pozzi'),
  t('fermare un rituale prima della luna nuova'), t('ritrovare una spedizione dispersa'), t('consegnare un messaggio a un nemico'),
  t('liberare un prigioniero'), t('indagare su sparizioni notturne'), t('difendere un luogo per tre notti'), t('trattare una tregua tra due fazioni'),
]
export const HOOK_OBSTACLES = [
  t('un rivale che vuole la stessa cosa'), t('una fazione che controlla la strada'), t('una maledizione sul luogo'), t('il tempo che stringe'),
  t('un alleato che mente'), t('la legge locale'), t('una creatura antica'), t('una tempesta magica'), t('un debito da onorare prima'),
]
export const HOOK_STAKES = [
  t('se fallite, il villaggio verrà abbandonato'), t('se fallite, un innocente pagherà al posto vostro'), t('se fallite, la fazione nemica guadagnerà terreno'),
  t('se fallite, il segreto di un PG verrà rivelato'), t('se fallite, il rituale aprirà un varco'), t('se fallite, perderete l\'unico alleato in città'),
]

export const GM_PRINCIPLES = [
  { name: t('Inizia e finisci con la finzione'), hint: t('Le regole servono la storia: parti da ciò che accade e torna lì dopo ogni tiro.') },
  { name: t('Collabora sempre, soprattutto nei conflitti'), hint: t('Anche gli scontri sono una conversazione, non una gara contro i giocatori.') },
  { name: t('Riempi il mondo di vita, meraviglia e pericolo'), hint: t('Dettagli sensoriali, PNG con desideri, minacce credibili.') },
  { name: t('Fai domande e usa le risposte'), hint: t('I giocatori costruiscono il mondo con te.') },
  { name: t('Rendi ogni tiro importante'), hint: t('Chiedi un tiro solo se sia il successo che il fallimento sono interessanti.') },
  { name: t('Gioca per scoprire cosa succede'), hint: t('Prepara situazioni, non trame obbligate.') },
  { name: t('Tieni le cose con leggerezza'), hint: t('Sii pronto a lasciare andare i piani quando la tavola va altrove.') },
]

export const GM_PITFALLS = [
  { name: t('Sminuire gli eroi'), hint: t('Un successo con Paura resta un successo: complica, non annullare.') },
  { name: t('Dire sempre ai giocatori cosa fare'), hint: t('Offri situazioni, lascia a loro le soluzioni.') },
  { name: t('Scene che si trascinano'), hint: t('Taglia quando l\'energia cala: passa alla prossima cosa interessante.') },
  { name: t('Una sola soluzione possibile'), hint: t('Accetta approcci creativi e riformula invece di rifiutare.') },
  { name: t('Preparare troppo'), hint: t('Prepara spunti e PNG, non copioni.') },
  { name: t('Accumulare Paura'), hint: t('La Paura va spesa: se superi 10, usala per aprire forte.') },
]

export const PREP_CHECKLIST = [
  t('Ripassa cosa è successo l\'ultima volta (log e note).'),
  t('Scegli 1–2 agganci dal background dei PG da portare in scena.'),
  t('Prepara 3–5 "beat" invece di una trama: cosa succede se i PG non intervengono?'),
  t('Imposta o aggiorna i conti alla rovescia a lungo termine.'),
  t('Prepara 1–2 scontri con il calcolatore di Punti Battaglia.'),
  t('Tre PNG con nome, movente e tic.'),
  t('Un luogo con dettagli per i cinque sensi.'),
  t('Controlla la riserva di Paura e decidi dove spenderla.'),
  t('Porta una domanda da fare a ogni giocatore.'),
]

/** Struttura per generare i beat di un conto alla rovescia a lungo termine */
export const THREAT_BEAT_TEMPLATES = [
  t('{t}: tutto comincia in segreto, lontano dagli occhi dei PG.'),
  t('Un primo segnale: voci, un fatto strano legato a {t}.'),
  t('{t} colpisce qualcosa di piccolo ma visibile.'),
  t('Qualcuno vicino ai PG viene toccato da {t}.'),
  t('{t} si rafforza: nuovi alleati, risorse o territorio.'),
  t('La gente comune si accorge di {t}: paura, profughi, prezzi alti.'),
  t('Un\'ultima occasione per fermare {t} prima che sia tardi.'),
  t('{t} si compie: il mondo cambia.'),
]
