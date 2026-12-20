/**
 * Spunti per raccontare gli scontri senza mappa: intenzioni degli avversari, descrizioni dei
 * colpi, elementi di scena. Testi scritti per l'app. {a} = chi agisce, {b} = bersaglio.
 */
import type { AdversaryType } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export const ADVERSARY_TACTICS: Record<AdversaryType, string[]> = {
  Bruiser: [
    t('Va dritto verso chi gli ha fatto più male e non molla la presa.'),
    t('Sfonda gli ostacoli invece di aggirarli: la scena cambia forma dove passa.'),
    t('Si mette tra i PG e ciò che vogliono raggiungere.'),
  ],
  Horde: [
    t('Circonda il bersaglio più isolato e lo sommerge.'),
    t('Si divide per chiudere le vie di fuga, poi si ricompatta.'),
    t('Quando si indebolisce, trascina i caduti e cerca riparo.'),
  ],
  Leader: [
    t('Resta indietro, dove può vedere tutto, e urla ordini.'),
    t('Sacrifica i sottoposti per guadagnare tempo o posizione.'),
    t('Se la battaglia va male, fugge per tornare più forte.'),
  ],
  Minion: [
    t('Arriva in gruppo e punta il PG che sembra più debole.'),
    t('Distrae: si mette in mezzo per coprire gli alleati importanti.'),
    t('Fugge o si arrende appena capisce che il capo è caduto.'),
  ],
  Ranged: [
    t('Cerca un punto alto o coperto e tiene le distanze.'),
    t('Colpisce chi prova ad avvicinarsi al suo capo.'),
    t('Se un PG arriva in mischia, arretra e cambia posizione.'),
  ],
  Skulk: [
    t('Attende nell’ombra che un PG resti solo.'),
    t('Colpisce e sparisce: non resta mai due volte nello stesso punto.'),
    t('Punta il PG che porta la cosa più preziosa.'),
  ],
  Social: [
    t('Vuole qualcosa dai PG: parla prima di combattere, e forse invece di combattere.'),
    t('Usa gli altri come scudo, con parole o con persone.'),
    t('Cambia bandiera se gli conviene.'),
  ],
  Solo: [
    t('Occupa la scena: ogni sua azione sposta il terreno, la luce, la paura.'),
    t('Separa il gruppo per affrontarlo un pezzo alla volta.'),
    t('Quando è ferito cambia tattica: più rabbia, più rischi, nuove armi.'),
  ],
  Standard: [
    t('Combatte in coppia o in squadra, coprendosi a vicenda.'),
    t('Protegge il proprio territorio e insegue solo fino ai confini.'),
    t('Segue il piano finché funziona, poi esita.'),
  ],
  Support: [
    t('Resta dietro gli alleati più robusti e li rinforza.'),
    t('Ostacola i PG con trappole, magie o terreno difficile.'),
    t('Diventa il primo bersaglio dei PG più svegli: lo sa, e si nasconde.'),
  ],
}

export type HitKind = 'miss' | 'hit' | 'crit' | 'minor' | 'major' | 'severe' | 'defeat'

export const HIT_LABEL: Record<HitKind, string> = {
  miss: t('Mancato'),
  hit: t('Colpito'),
  crit: t('Critico'),
  minor: t('Danno Minore'),
  major: t('Danno Maggiore'),
  severe: t('Danno Grave'),
  defeat: t('Abbattuto'),
}

export const HIT_DESCRIPTIONS: Record<HitKind, string[]> = {
  miss: [
    t('{b} si piega all’ultimo istante: il colpo di {a} spacca il terreno dove era un attimo fa.'),
    t('L’attacco di {a} rimbalza su una protezione con uno stridio che fa vibrare i denti.'),
    t('{a} sbilancia il colpo: per un respiro resta senza difesa.'),
    t('Il colpo passa così vicino a {b} da tagliare una ciocca di capelli o un lembo di mantello.'),
    t('Polvere e schegge: {a} colpisce il riparo, non {b}.'),
    t('{b} para, ma la forza del colpo costringe a un passo indietro.'),
  ],
  hit: [
    t('{a} trova il varco: il colpo morde {b} nel fianco.'),
    t('Un impatto sordo; {b} sente il fiato uscire tutto insieme.'),
    t('Il colpo di {a} lascia un segno che brucia a ogni movimento.'),
    t('{b} incassa, ma adesso sa quanto fa male.'),
    t('L’arma di {a} scivola sulla guardia e arriva comunque.'),
  ],
  crit: [
    t('Tutto rallenta: {a} vede l’apertura perfetta e non la spreca.'),
    t('Il colpo di {a} arriva nel punto giusto, con un rumore che nessuno dimenticherà.'),
    t('Per un istante la scena si ferma: tutti hanno visto cosa ha fatto {a}.'),
    t('{a} usa lo slancio del nemico a proprio vantaggio: il colpo è devastante.'),
  ],
  minor: [
    t('Un graffio, un livido: {b} stringe i denti e resta in piedi.'),
    t('Il colpo lacera più l’equipaggiamento che la carne.'),
    t('{b} perde l’equilibrio per un attimo, poi si riprende.'),
  ],
  major: [
    t('Il colpo lascia {b} barcollante: il sangue scorre, la vista si annebbia ai bordi.'),
    t('Qualcosa si incrina, nell’armatura o nelle ossa.'),
    t('{b} viene scagliato indietro contro ciò che ha alle spalle.'),
  ],
  severe: [
    t('Il mondo diventa un ronzio: {b} è in ginocchio prima di capire perché.'),
    t('Un colpo che cambia la battaglia: chi guarda trattiene il fiato.'),
    t('{b} sente il freddo arrivare dalle dita: così non può durare a lungo.'),
  ],
  defeat: [
    t('{b} crolla e non si rialza; il silenzio attorno pesa più del rumore.'),
    t('L’ultimo colpo spezza la volontà di {b}: getta l’arma e fugge nel buio.'),
    t('{b} cade in ginocchio, guarda i PG, e dice qualcosa che non capite del tutto.'),
    t('Quello che resta di {b} si dissolve, cade, o si spegne come una candela.'),
  ],
}

export type SceneSetting = 'interno' | 'città' | 'natura' | 'sotterraneo' | 'acqua' | 'arcano'

export const SCENE_SETTINGS: { id: SceneSetting; label: string }[] = [
  { id: 'interno', label: t('Interno (locanda, sala, tempio)') },
  { id: 'città', label: t('Città e strade') },
  { id: 'natura', label: t('Natura aperta') },
  { id: 'sotterraneo', label: t('Sotterraneo o caverna') },
  { id: 'acqua', label: t('Acqua, ponti, navi') },
  { id: 'arcano', label: t('Luogo arcano o sacro') },
]

/** Elementi di scena da usare: copertura, altezza, pericolo, ostacolo o cosa da afferrare */
export const SCENE_ELEMENTS: Record<SceneSetting, string[]> = {
  interno: [
    t('lampadario appeso a una sola catena (si può far cadere)'),
    t('tavoli pesanti da rovesciare come riparo'),
    t('focolare con attizzatoi e braci'),
    t('balconata di legno che scricchiola'),
    t('botti di liquore infiammabile'),
    t('tende pesanti che nascondono una nicchia'),
    t('scala stretta: uno alla volta'),
    t('vetrate colorate che si possono sfondare'),
  ],
  città: [
    t('carretto carico da spingere in discesa'),
    t('tetti bassi collegati da tavole'),
    t('folla che scappa in ogni direzione'),
    t('bancarelle con tendoni di stoffa'),
    t('fontana con statua instabile'),
    t('vicolo cieco con una grata sul fondo'),
    t('campana della torre da far suonare'),
    t('fumo di un forno o di un incendio vicino'),
  ],
  natura: [
    t('albero caduto che fa da barriera'),
    t('pendio fangoso che scivola'),
    t('rovi fitti che graffiano chi li attraversa'),
    t('masso in bilico su un dirupo'),
    t('torrente con pietre scivolose'),
    t('erba alta in cui sparire'),
    t('nido di qualcosa che è meglio non svegliare'),
    t('nebbia che sale dal basso'),
  ],
  sotterraneo: [
    t('soffitto crepato che perde sassi'),
    t('pozza d’acqua nera di profondità ignota'),
    t('colonna di pietra dietro cui nascondersi'),
    t('vecchie trappole ancora armate'),
    t('eco che confonde da dove arrivano i suoni'),
    t('passaggio stretto dove si striscia'),
    t('funghi luminosi, unica luce'),
    t('catene e argani di una vecchia miniera'),
  ],
  acqua: [
    t('ponte di corde che oscilla'),
    t('albero maestro e sartie da scalare'),
    t('onde che spazzano il ponte a intervalli'),
    t('barili legati che si possono liberare'),
    t('corrente che trascina verso una cascata'),
    t('reti da pesca in cui impigliarsi'),
    t('pontile marcio che cede'),
    t('gabbiani o bestie marine attirate dal rumore'),
  ],
  arcano: [
    t('cerchio runico che amplifica la magia (anche quella nemica)'),
    t('statue che seguono i movimenti con lo sguardo'),
    t('fiamme fredde che non bruciano ma accecano'),
    t('pavimento che cambia pendenza'),
    t('altare con un’offerta ancora fumante'),
    t('specchi che mostrano un altro luogo'),
    t('gravità più leggera vicino al centro'),
    t('voci che sussurrano i nomi dei presenti'),
  ],
}

/** Dettagli sensoriali di una battaglia in corso */
export const BATTLE_SENSES = [
  t('odore di ferro e sudore'),
  t('il grido di qualcuno lontano'),
  t('la luce che cambia per il fumo'),
  t('il terreno che vibra sotto i passi pesanti'),
  t('polvere che entra negli occhi'),
  t('il sapore del sangue in bocca'),
  t('uno strano silenzio tra due colpi'),
  t('il crepitio di un fuoco che si allarga'),
]
