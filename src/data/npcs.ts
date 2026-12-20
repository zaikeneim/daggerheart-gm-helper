/** Esempi di caratteristiche per PNG importanti, scritti per l'app: si copiano e si adattano. */
import type { NpcFeature } from '../types.ts'

export type NpcFeatureIdea = Omit<NpcFeature, 'id' | 'die'>

export const NPC_FEATURE_IDEAS: NpcFeatureIdea[] = [
  {
    name: 'Scudo alzato',
    choice: '',
    trigger: 'Un PG entro distanza Prossima sta per subire danni da un attacco.',
    effect: 'Tira il dado d’uso: con 3 o più il PNG si mette in mezzo e il danno scende di una soglia (Grave → Maggiore → Minore). Poi il dado cala.',
    dieMax: 6,
  },
  {
    name: 'Occhio del cacciatore',
    choice: 'A inizio scontro scegli un avversario da tenere d’occhio.',
    trigger: 'L’avversario scelto attacca un PG.',
    effect: 'Il PNG gli scaglia contro un colpo: tira d20+4 contro la sua Difficoltà; se colpisce, 1d8+2 danni fisici. Poi il dado cala.',
    dieMax: 8,
  },
  {
    name: 'Parola di conforto',
    choice: '',
    trigger: 'Un PG segna il suo ultimo Stress.',
    effect: 'Il PNG gli libera 1 Stress; il giocatore racconta cosa si sono detti. Poi il dado cala.',
    dieMax: 6,
  },
  {
    name: 'Conosce la strada',
    choice: '',
    trigger: 'Il gruppo si perde o fallisce un tiro per orientarsi.',
    effect: 'Il PNG indica una scorciatoia: il prossimo tiro legato al viaggio ha vantaggio.',
    dieMax: null,
  },
  {
    name: 'Contatti ovunque',
    choice: '',
    trigger: 'I PG cercano informazioni in un luogo abitato.',
    effect: 'Tira il dado d’uso: con 4 o più il PNG conosce qualcuno che sa qualcosa di utile. Poi il dado cala.',
    dieMax: 8,
  },
  {
    name: 'Paura antica',
    choice: 'Decidi di cosa ha paura (bestie, fuoco, acqua profonda…).',
    trigger: 'Compare ciò che teme.',
    effect: 'Il PNG si blocca finché un PG non usa un’azione per rassicurarlo o trascinarlo via.',
    dieMax: null,
  },
  {
    name: 'Ultimo tonico',
    choice: '',
    trigger: 'Un PG entro distanza Ravvicinata segna il suo ultimo Punto Ferita.',
    effect: 'Prima della mossa finale, il PNG raggiunge il PG e gli fa bere un tonico: il PG libera 1 PF e resta in piedi. Poi il dado cala.',
    dieMax: 4,
  },
  {
    name: 'Doppio gioco',
    choice: '',
    trigger: 'I PG discutono un piano davanti al PNG.',
    effect: 'Avvia un conto alla rovescia (6) che avanza a ogni riposo lungo: quando scatta, una fazione rivale conosce il piano.',
    dieMax: null,
  },
  {
    name: 'Ordine secco',
    choice: 'A inizio scontro scegli un PG da guidare.',
    trigger: 'Il PG scelto fallisce un tiro attacco entro distanza Ravvicinata dal PNG.',
    effect: 'Il PNG urla un consiglio: il prossimo tiro attacco di quel PG ha vantaggio.',
    dieMax: null,
  },
  {
    name: 'Tesoro nascosto',
    choice: '',
    trigger: 'Il gruppo inizia un riposo lungo con il PNG.',
    effect: 'Tira il dado d’uso: con 5 o più il PNG tira fuori un consumabile utile; con 1 perde qualcosa di prezioso. Poi il dado cala.',
    dieMax: 8,
  },
]
