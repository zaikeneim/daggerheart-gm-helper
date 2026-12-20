/**
 * One-shot in quindici minuti: un prologo a spazi vuoti che i giocatori riempiono a turno,
 * poi quattro snodi che il GM sceglie durante la pausa. Opzioni scritte per l'app.
 */

export interface OneShotBlank {
  id: string
  label: string
  options: string[]
}

export const PROLOGUE_TEMPLATE =
  'La nostra storia comincia nel regno di {regno}. Stiamo attraversando {terra}: tutti ne conoscono {fama1} e {fama2}. Ieri notte {evento}; da allora {effetto}. Per rimettere le cose a posto dobbiamo {compito}, e il viaggio comincia verso {meta}.'

export const PROLOGUE_BLANKS: OneShotBlank[] = [
  { id: 'regno', label: 'Il regno', options: ['Valdoria', 'Brinamarca', 'Ossidiana', 'Aurelia Minore', 'Talvenna', 'Cenerisia'] },
  { id: 'terra', label: 'La terra che attraversiamo', options: ['la Foresta dei Mille Occhi', 'le Paludi di Vetro', 'la Via dei Pellegrini', 'i Monti Spezzati', 'la Pianura dei Tumuli', 'il Deserto delle Campane'] },
  { id: 'fama1', label: 'Tutti ne conoscono…', options: ['le rovine che parlano', 'l’albero che canta di notte', 'le carovane che non arrivano mai', 'i santuari scavati nel ghiaccio', 'il lago che riflette il futuro', 'le bestie dalle corna d’argento'] },
  { id: 'fama2', label: '…e anche', options: ['i briganti gentili', 'le nebbie che non si alzano mai', 'i mercati notturni', 'le tempeste senza pioggia', 'gli eremiti che non invecchiano', 'le strade che cambiano direzione'] },
  { id: 'evento', label: 'Ieri notte…', options: ['c’è stata un’eclissi che nessuno aveva previsto', 'una nave senza equipaggio è entrata in porto', 'la terra ha tremato fino all’alba', 'qualcuno ha rubato la reliquia della città', 'il tempio maggiore ha preso fuoco', 'le stelle si sono spente una a una'] },
  { id: 'effetto', label: 'Da allora…', options: ['la gente fa tutta lo stesso sogno', 'i pozzi sono asciutti', 'i morti non restano sepolti', 'nessuno riesce a lasciare le mura', 'le campane suonano da sole', 'gli animali fuggono tutti verso nord'] },
  { id: 'compito', label: 'Dobbiamo…', options: ['ritrovare l’erede scomparso', 'riportare la reliquia al suo altare', 'convincere una creatura antica ad aiutarci', 'spezzare un sigillo in cima a una torre', 'scoprire chi ha stretto un patto proibito', 'chiudere una porta che non doveva aprirsi'] },
  { id: 'meta', label: 'Partiamo verso…', options: ['la Torre del Silenzio', 'il Vecchio Faro sulla scogliera', 'le miniere abbandonate di Ferrofondo', 'il monastero sopra le nuvole', 'il mercato sotterraneo di Vicolo Cieco', 'l’isola che appare solo con la bassa marea'] },
]

export const GM_BEATS: OneShotBlank[] = [
  { id: 'uscita', label: 'Appena partito, il gruppo…', options: ['trova un messaggio lasciato apposta per qualcuno di loro', 'incontra i primi segni della minaccia', 'scopre che un rivale li precede di mezza giornata', 'trova la strada principale bloccata'] },
  { id: 'viaggio', label: 'Durante il viaggio…', options: ['un PNG chiede aiuto in cambio di un’informazione preziosa', 'la natura stessa sembra rivoltarsi contro di loro', 'trovano un rifugio che nasconde un segreto', 'un PG riconosce un luogo del proprio passato'] },
  { id: 'arrivo', label: 'Alla meta scoprono che…', options: ['il posto è già occupato da qualcun altro', 'per entrare bisogna pagare un prezzo', 'la meta non è dove pensavano', 'qualcuno li aspettava da tempo'] },
  { id: 'finale', label: 'Quando trovano ciò che cercano…', options: ['prenderlo ha un costo che qualcuno dovrà pagare', 'devono scegliere tra due cose a cui tengono', 'il vero nemico si rivela', 'risolvere il problema ne crea uno nuovo'] },
]
