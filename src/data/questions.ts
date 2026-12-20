/**
 * Domande da fare ai giocatori, scritte per l'app. I segnaposto tra graffe vengono riempiti
 * con i dati della campagna; una domanda compare solo se tutti i suoi segnaposto hanno un valore.
 *
 * {pg} PG a cui si chiede · {altro} un altro PG · {luogo} · {png} · {fazione} · {nemico}
 * {avventura} · {aggancio} del PG · {esperienza} del PG · {comunita} · {origine} · {classe}
 * {ambiente} · {cornice}
 */
import type { ClassId } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export type QuestionMoment =
  | 'apertura'
  | 'luogo'
  | 'sociale'
  | 'minaccia'
  | 'scontro'
  | 'dopo'
  | 'interludio'
  | 'viaggio'
  | 'mistero'
  | 'legami'
  | 'passato'
  | 'fine'
  | 'nuovo-pg'

export const QUESTION_MOMENTS: { id: QuestionMoment; label: string; hint: string }[] = [
  { id: 'apertura', label: t('Apertura'), hint: t('Inizio sessione: riallacciare i fili') },
  { id: 'luogo', label: t('Arrivo in un luogo'), hint: t('Far costruire il posto ai giocatori') },
  { id: 'sociale', label: t('Scena sociale'), hint: t('PNG, fazioni, trattative') },
  { id: 'minaccia', label: t('Prima dello scontro'), hint: t('Tensione, poste in gioco') },
  { id: 'scontro', label: t('Durante lo scontro'), hint: t('Teatro della mente: dove, come, cosa si vede') },
  { id: 'dopo', label: t('Dopo la scena'), hint: t('Conseguenze ed emozioni') },
  { id: 'interludio', label: t('Interludio'), hint: t('Riposo, relazioni, momenti quieti') },
  { id: 'viaggio', label: t('Viaggio'), hint: t('Strada, fatica, paesaggi') },
  { id: 'mistero', label: t('Mistero'), hint: t('Indizi, ipotesi, sospetti') },
  { id: 'legami', label: t('Legami tra PG'), hint: t('Relazioni nel gruppo') },
  { id: 'passato', label: t('Passato del PG'), hint: t('Background e agganci') },
  { id: 'fine', label: t('Fine sessione'), hint: t('Riflessione e anticipazioni') },
  { id: 'nuovo-pg', label: t('Nuovo PG in gruppo'), hint: t('Inserire un personaggio a campagna iniziata') },
]

export interface QuestionTemplate {
  m: QuestionMoment[]
  t: string
  /** Nei Legami, battuta che il PG pronuncia al compagno invece della domanda fra giocatori. */
  characterText?: string
}

export const QUESTION_BANK: QuestionTemplate[] = [
  // --- Apertura ---------------------------------------------------------------
  { m: ['apertura'], t: t('Cosa è cambiato in te dall’ultima volta che vi abbiamo visti?') },
  { m: ['apertura'], t: t('Quale dettaglio dell’ultima sessione ti torna in mente stamattina?') },
  { m: ['apertura'], t: t('Cosa avete fatto nelle ore che non abbiamo giocato, e chi di voi ha dormito poco?') },
  { m: ['apertura'], t: t('Cosa ti preoccupa di più di {avventura}, adesso che siete così vicini?') },
  { m: ['apertura'], t: t('Quale voce hai sentito su {luogo} mentre vi preparavate a partire?') },
  { m: ['apertura'], t: t('Cosa hai promesso a {altro} prima di rimettervi in cammino?') },
  { m: ['apertura'], t: t('Quale oggetto controlli due volte prima di uscire, e perché?') },
  { m: ['apertura'], t: t('Quale notizia su {fazione} è arrivata fino a voi?') },
  { m: ['apertura'], t: t('Cosa speri che succeda oggi, e cosa temi invece che succederà?') },
  { m: ['apertura'], t: t('Pensando a «{aggancio}», cosa ti ha fatto tornare in mente la faccenda proprio ora?') },

  // --- Arrivo in un luogo --------------------------------------------------------
  { m: ['luogo'], t: t('Cosa ti fa capire che qualcuno è passato da {luogo} prima di voi?') },
  { m: ['luogo'], t: t('Qual è il primo suono che senti arrivando a {luogo}?') },
  { m: ['luogo'], t: t('Che odore ha {luogo}, e cosa ti ricorda di casa o della tua comunità {comunita}?') },
  { m: ['luogo'], t: t('Quale dettaglio di {luogo} ti mette a disagio, anche se non sai dire perché?') },
  { m: ['luogo'], t: t('Cosa si racconta di {luogo} tra la gente {comunita}?') },
  { m: ['luogo'], t: t('Da cosa capisci chi comanda davvero a {luogo}?') },
  { m: ['luogo'], t: t('Qual è il posto più sicuro di {luogo} per parlare senza essere ascoltati, e come lo conosci?') },
  { m: ['luogo'], t: t('Cosa c’è di bello qui, nonostante tutto?') },
  { m: ['luogo'], t: t('Quale traccia di un’epoca passata vedi in {luogo}?') },
  { m: ['luogo'], t: t('Chi hai conosciuto l’ultima volta che hai visitato un posto come questo?') },
  { m: ['luogo'], t: t('Quale via di fuga individui subito, perché il tuo istinto da {classe} te lo impone?') },
  { m: ['luogo'], t: t('Grazie a «{esperienza}», quale particolare noti che agli altri sfugge?') },
  { m: ['luogo'], t: t('Cosa manca in questo luogo che dovrebbe esserci?') },
  { m: ['luogo'], t: t('Com’è la luce qui, e cosa rimane nell’ombra?') },
  { m: ['luogo'], t: t('Quale creatura o pianta ti sorprende trovare in {luogo}?') },

  // --- Scena sociale -------------------------------------------------------------
  { m: ['sociale'], t: t('Cosa sai di {png} che {png} preferirebbe tenere nascosto?') },
  { m: ['sociale'], t: t('Da cosa capisci che {png} mente, o che dice solo mezza verità?') },
  { m: ['sociale'], t: t('Cosa vuoi davvero ottenere da {png}, al di là di quello che dici ad alta voce?') },
  { m: ['sociale'], t: t('Che cosa ti ricorda {png} di qualcuno del tuo passato?') },
  { m: ['sociale'], t: t('Quale regola non scritta di {fazione} conosci e potresti usare?') },
  { m: ['sociale'], t: t('Cosa daresti in cambio del suo aiuto, e cosa non daresti mai?') },
  { m: ['sociale'], t: t('Quale gesto di cortesia, tipico della gente {origine}, potrebbe essere frainteso qui?') },
  { m: ['sociale'], t: t('Chi, fuori da questa stanza, sarebbe felice di sapere cosa si decide oggi?') },
  { m: ['sociale'], t: t('Quale debito hai, o credi di avere, con {fazione}?') },
  { m: ['sociale'], t: t('Cosa noti nell’abbigliamento o nelle mani di {png} che racconta la sua storia?') },
  { m: ['sociale'], t: t('{altro} sta per dire qualcosa di troppo: come glielo fai capire senza parlare?') },
  { m: ['sociale'], t: t('Quale voce su di te è arrivata prima di te, e quanto è vera?') },

  // --- Prima dello scontro --------------------------------------------------------------
  { m: ['minaccia'], t: t('Cosa hai sentito dire su {nemico}, ed è vero?') },
  { m: ['minaccia'], t: t('Cosa ti dice che {nemico} ha paura di qualcosa?') },
  { m: ['minaccia'], t: t('Qual è l’unica cosa che non devi permettere che accada in questo scontro?') },
  { m: ['minaccia'], t: t('Chi stai proteggendo, anche senza averlo detto a nessuno?') },
  { m: ['minaccia'], t: t('Quale errore del passato potrebbe ritorcersi contro di te proprio adesso?') },
  { m: ['minaccia'], t: t('Cosa vedi in {ambiente} che potrebbe tornare utile, o diventare un pericolo?') },
  { m: ['minaccia'], t: t('Come ti prepari negli ultimi istanti prima che tutto cominci?') },
  { m: ['minaccia'], t: t('Quale segno ti avverte che {nemico} è vicino: un odore, un silenzio, un tremore?') },
  { m: ['minaccia'], t: t('Cosa sussurri a {altro} un attimo prima dello scontro?') },
  { m: ['minaccia'], t: t('Da quale lato arriveresti, se fossi {nemico}?') },

  // --- Durante lo scontro (teatro della mente) --------------------------------------
  { m: ['scontro'], t: t('Dove ti trovi rispetto a {altro} in questo momento?') },
  { m: ['scontro'], t: t('Cosa c’è tra te e {nemico}: un tavolo rovesciato, una colonna, fumo, altri corpi?') },
  { m: ['scontro'], t: t('Su cosa sei in piedi, e quanto è stabile?') },
  { m: ['scontro'], t: t('Cosa ti impedisce di vedere bene la scena?') },
  { m: ['scontro'], t: t('Qual è la cosa più rumorosa intorno a te adesso?') },
  { m: ['scontro'], t: t('Che aspetto ha la tua arma o la tua magia quando colpisce?') },
  { m: ['scontro'], t: t('Come reagisce il tuo corpo alla stanchezza, ora che lo Stress sale?') },
  { m: ['scontro'], t: t('Quale elemento di {ambiente} potresti usare, se qualcuno ti coprisse per un attimo?') },
  { m: ['scontro'], t: t('Cosa urli per farti sentire sopra il fragore?') },
  { m: ['scontro'], t: t('Cosa noti di {nemico} che nessun altro ha visto: una ferita, un’esitazione, un’abitudine?') },
  { m: ['scontro'], t: t('Stai per cedere: a cosa pensi per restare in piedi?') },
  { m: ['scontro'], t: t('Il colpo va a segno: quale parte di {nemico} si spezza, si piega o brucia?') },
  { m: ['scontro'], t: t('Hai mancato il bersaglio: cosa colpisci invece?') },
  { m: ['scontro'], t: t('Quale via verso {altro} è ancora libera, e per quanto?') },
  { m: ['scontro'], t: t('Cosa ti ha insegnato «{esperienza}» su momenti come questo?') },

  // --- Dopo la scena ------------------------------------------------------------
  { m: ['dopo'], t: t('Cosa ha cambiato in te quello che è appena successo?') },
  { m: ['dopo'], t: t('Cosa porti via da {luogo} come ricordo?') },
  { m: ['dopo'], t: t('A chi racconteresti questa storia, e come la abbelliresti?') },
  { m: ['dopo'], t: t('Cosa non riesci a guardare, adesso che è tutto finito?') },
  { m: ['dopo'], t: t('Chi ha pagato il prezzo di ciò che avete fatto?') },
  { m: ['dopo'], t: t('Cosa dici a {altro}, e cosa invece tieni per te?') },
  { m: ['dopo'], t: t('Cosa trovi addosso a {nemico} che non ti aspettavi?') },
  { m: ['dopo'], t: t('Come reagirà {fazione} quando saprà com’è andata?') },
  { m: ['dopo'], t: t('Quale ferita, fisica o no, ti porterai dietro per giorni?') },
  { m: ['dopo'], t: t('Cosa avresti fatto diversamente, e lo ammetteresti ad alta voce?') },

  // --- Interludio -------------------------------------------------------------------
  { m: ['interludio'], t: t('Come ti prendi cura delle tue ferite, e chi ti aiuta?') },
  { m: ['interludio'], t: t('Quale canzone, storia o gioco tira su il morale del gruppo stanotte?') },
  { m: ['interludio'], t: t('Cosa cucini, o cosa rimpiangi di non poter cucinare?') },
  { m: ['interludio'], t: t('Cosa sogni questa notte?') },
  { m: ['interludio'], t: t('Cosa ammiri di {altro} che non hai mai detto ad alta voce?') },
  { m: ['interludio'], t: t('Quale piccolo rito della tua gente {comunita} ripeti prima di dormire?') },
  { m: ['interludio'], t: t('Su cosa stai lavorando nelle ore di calma, e perché ti importa?') },
  { m: ['interludio'], t: t('Cosa ti chiede {altro} quando crede che nessuno ascolti?') },
  { m: ['interludio'], t: t('Quale oggetto ripari o lucidi, e a chi apparteneva?') },
  { m: ['interludio'], t: t('Qual è il momento di oggi che non riesci a toglierti dalla testa?') },
  { m: ['interludio'], t: t('Cosa insegni a {altro} che viene da «{esperienza}»?') },
  { m: ['interludio'], t: t('Cosa ti fa ridere davvero, dopo una giornata come questa?') },

  // --- Viaggio -------------------------------------------------------------------
  { m: ['viaggio'], t: t('Cosa rende difficile la strada verso {luogo}?') },
  { m: ['viaggio'], t: t('Chi di voi apre la marcia, e cosa tiene d’occhio?') },
  { m: ['viaggio'], t: t('Quale panorama ti toglie il fiato lungo il cammino?') },
  { m: ['viaggio'], t: t('Cosa racconti per far passare le ore di marcia?') },
  { m: ['viaggio'], t: t('Quale segno lungo la strada ti dice che state entrando nel territorio di {fazione}?') },
  { m: ['viaggio'], t: t('Cosa vi manca di più dopo giorni di viaggio?') },
  { m: ['viaggio'], t: t('Quale viaggiatore incontrate, e cosa vi chiede?') },
  { m: ['viaggio'], t: t('Cosa ti ha insegnato la tua gente {comunita} sui viaggi come questo?') },
  { m: ['viaggio'], t: t('Il tempo cambia all’improvviso: cosa vedete all’orizzonte?') },

  // --- Mistero -------------------------------------------------------------------
  { m: ['mistero'], t: t('Quale indizio non torna con il resto?') },
  { m: ['mistero'], t: t('Chi, secondo te, ha più da guadagnare da tutto questo?') },
  { m: ['mistero'], t: t('Cosa ti fa sospettare di {png}?') },
  { m: ['mistero'], t: t('Quale domanda non avete ancora avuto il coraggio di fare?') },
  { m: ['mistero'], t: t('Cosa sai, grazie a «{esperienza}», che rende questo indizio più strano?') },
  { m: ['mistero'], t: t('Cosa temi di scoprire se andate fino in fondo?') },
  { m: ['mistero'], t: t('Quale simbolo o nome continua a comparire, e dove l’hai già visto?') },
  { m: ['mistero'], t: t('Cosa c’entra {fazione}, secondo te?') },
  { m: ['mistero'], t: t('Quale dettaglio di {luogo} è stato spostato di recente?') },

  // --- Legami -------------------------------------------------------------------
  { m: ['legami'], t: t('Quale promessa ha fatto il tuo personaggio al mio e non ha ancora mantenuto?'), characterText: t('Quale promessa mi hai fatto e non hai ancora mantenuto?') },
  { m: ['legami'], t: t('Perché il tuo personaggio si fida del mio più che degli altri?'), characterText: t('Perché ti fidi di me più che degli altri?') },
  { m: ['legami'], t: t('Su cosa i nostri personaggi non sono mai d’accordo?'), characterText: t('Su cosa non siamo mai d’accordo?') },
  { m: ['legami'], t: t('Cosa ha fatto il mio personaggio per salvare la vita al tuo, anche senza saperlo?'), characterText: t('Quando ti ho salvato la vita, anche senza saperlo?') },
  { m: ['legami'], t: t('Quale abitudine del mio personaggio fa impazzire il tuo?'), characterText: t('Quale mia abitudine ti fa impazzire?') },
  { m: ['legami'], t: t('Cosa vorrebbe imparare il tuo personaggio dal mio?'), characterText: t('Cosa vorresti imparare da me?') },
  { m: ['legami'], t: t('Quale segreto del mio personaggio custodisce il tuo?'), characterText: t('Quale mio segreto custodisci?') },
  { m: ['legami'], t: t('Chi, fuori dal gruppo, sta aspettando il ritorno dei nostri personaggi?'), characterText: t('Chi, fuori dal gruppo, sta aspettando il nostro ritorno?') },
  { m: ['legami'], t: t('Cosa fa pensare al tuo personaggio che il mio gli stia nascondendo qualcosa?'), characterText: t('Perché pensi che ti stia nascondendo qualcosa?') },
  { m: ['legami'], t: t('In quale momento il tuo personaggio ha capito che il mio faceva parte della sua famiglia?'), characterText: t('In quale momento hai capito che facevo parte della tua famiglia?') },

  // --- Passato -------------------------------------------------------------------
  { m: ['passato'], t: t('Cosa è successo davvero con «{aggancio}», e chi altro ne conosce la verità?') },
  { m: ['passato'], t: t('Chi ti ha insegnato «{esperienza}», e dov’è adesso?') },
  { m: ['passato'], t: t('Cosa hai lasciato indietro quando hai lasciato la tua gente {comunita}?') },
  { m: ['passato'], t: t('Cosa di te sorprende chi si aspetta la solita gente {origine}?') },
  { m: ['passato'], t: t('Quale momento ti ha fatto diventare {classe}?') },
  { m: ['passato'], t: t('Chi ti cerca ancora, e perché?') },
  { m: ['passato'], t: t('Quale oggetto hai con te da prima di iniziare a vagare?') },
  { m: ['passato'], t: t('Cosa hai fatto di cui ti vergogni ancora?') },
  { m: ['passato'], t: t('Quale luogo chiami casa, anche se non ci torni da anni?') },

  // --- Fine sessione -------------------------------------------------------------------
  { m: ['fine'], t: t('Quale momento di stasera vorresti rivedere come in un film?') },
  { m: ['fine'], t: t('Cosa ha imparato il tuo personaggio oggi?') },
  { m: ['fine'], t: t('Quale filo lasciato in sospeso vorresti riprendere la prossima volta?') },
  { m: ['fine'], t: t('Cosa temi che {fazione} stia facendo mentre riposate?') },
  { m: ['fine'], t: t('Chi, tra i PNG di oggi, vorresti rivedere?') },
  { m: ['fine'], t: t('Quale scena vorreste più tranquilla, e quale più intensa?') },

  // --- Nuovo PG (spunti per legarlo al gruppo) ----------------------------------------------
  { m: ['nuovo-pg'], t: t('Porti un’informazione di cui il gruppo ha bisogno: quale, e come l’hai avuta?') },
  { m: ['nuovo-pg'], t: t('Ti serve un aiuto che solo il gruppo può darti: cosa ti insegue, e cosa offri in cambio?') },
  { m: ['nuovo-pg'], t: t('Conosci bene {altro}: quando vi siete visti l’ultima volta, e perché vuoi ritrovare {altro} proprio ora?') },
  { m: ['nuovo-pg'], t: t('Il tuo vecchio gruppo non c’è più: cosa l’ha distrutto, e cosa c’entra con questa compagnia?') },
  { m: ['nuovo-pg'], t: t('Stavi con {fazione}, contro il gruppo: cosa ti ha fatto cambiare idea, e come proverai che ci si può fidare di te?') },
  { m: ['nuovo-pg'], t: t('Devi consegnare qualcosa a {altro}: cos’è, e perché la missione richiede anche gli altri?') },
  { m: ['nuovo-pg'], t: t('Cosa hai sentito dire del gruppo prima di incontrarlo?') },
  { m: ['nuovo-pg'], t: t('Quale capacità ti ha fatto dire «hanno bisogno di me»?') },
]

/** Domande legate alla classe del PG (valgono in apertura, interludio e passato) */
export const CLASS_QUESTIONS: Partial<Record<ClassId, string[]>> = {
  bard: [t('Quale canzone su di voi sta già girando nelle locande, e quanto è falsa?'), t('Chi è il pubblico che temi di più?'), t('Quale storia non racconterai mai ad alta voce?')],
  druid: [t('Quale animale ti è rimasto dentro dopo l’ultima trasformazione?'), t('Cosa ti dice la terra in questo posto?'), t('Quale legge della natura non riesci ad accettare?')],
  guardian: [t('Chi non sei riuscito a proteggere?'), t('Quale giuramento porti inciso sull’armatura?'), t('Cosa ti fa abbassare lo scudo?')],
  ranger: [t('Quale preda ti è sfuggita, e ti sfugge ancora?'), t('Cosa ti ha insegnato il tuo compagno animale su di te?'), t('Quale sentiero hai giurato di non percorrere più?')],
  rogue: [t('Quale colpo è andato storto, e chi ci ha rimesso?'), t('A chi devi ancora qualcosa nel mondo di sotto?'), t('Qual è il tuo limite, l’unica cosa che non ruberesti mai?')],
  seraph: [t('Cosa ti chiede la tua divinità che non vorresti fare?'), t('Quando hai dubitato della tua fede?'), t('Quale segno sacro vedi in questo luogo?')],
  sorcerer: [t('Quando la tua magia ti ha spaventato?'), t('Chi nella tua famiglia aveva lo stesso dono?'), t('Cosa succede al tuo corpo quando il potere cresce?')],
  warrior: [t('Chi ti ha insegnato a combattere, e cosa ti ha detto l’ultima volta?'), t('Quale cicatrice racconti, e quale nascondi?'), t('Contro chi non vorresti mai incrociare le armi?')],
  wizard: [t('Quale libro hai perso, e cosa conteneva?'), t('Quale formula non hai mai osato provare?'), t('Chi, nella tua scuola, ti considera un fallimento?')],
  assassin: [t('Quale bersaglio hai risparmiato, e perché?'), t('Chi ti ha dato il primo incarico?'), t('Cosa vedi negli occhi di chi stai per colpire?')],
  brawler: [t('Quale incontro ti ha insegnato a perdere?'), t('Chi ti aspetta a bordo ring?'), t('Cosa ti fa smettere di colpire?')],
  warlock: [t('Cosa ti ha chiesto il patrono l’ultima volta?'), t('Cosa hai promesso in cambio del potere?'), t('Chi sa del tuo patto?')],
  witch: [t('Quale rimedio della tua tradizione non funziona più?'), t('Chi ti teme nel villaggio della tua infanzia?'), t('Quale maledizione non hai mai spezzato?')],
}

export const CLASS_QUESTION_MOMENTS: QuestionMoment[] = ['apertura', 'interludio', 'passato']
