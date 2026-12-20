import type { Exercise } from './learning.ts'

export const exercises: Exercise[] = [
  { id: 'molo-13', title: 'Un successo con Paura', lesson: 'tiro-azione', mode: 'singola', level: 'base',
    prompt: 'Difficoltà 13, Speranza 5, Paura 7, tratto +1. Ada afferra la fune?',
    choices: [
      { id: 'fail', label: 'No, perché prevale Paura', feedback: 'Paura indica come cambia la scena. Il totale decide se l’azione riesce.' },
      { id: 'fear', label: 'Sì, con una complicazione', feedback: '13 raggiunge la Difficoltà. Il GM ottiene Paura e descrive la complicazione.' },
      { id: 'hope', label: 'Sì, e Ada guadagna Speranza', feedback: 'Il dado Speranza è più basso del dado Paura.' },
    ], answer: ['fear'] },
  { id: 'reazione-eccezioni', title: 'Riconosci le eccezioni', lesson: 'reazioni', mode: 'multipla', level: 'intermedio',
    prompt: 'Quali ricompense o interventi il normale tiro di reazione non prevede? Seleziona tutte le risposte corrette.',
    choices: [
      { id: 'fear', label: 'Guadagnare Paura', feedback: 'Il dado più alto non genera la risorsa nei tiri di reazione.' },
      { id: 'bonus', label: 'Un modificatore pertinente', feedback: 'Si applicano modificatori pertinenti, salvo indicazioni contrarie.' },
      { id: 'help', label: 'Aiutare un Alleato', feedback: 'Questa opzione non si usa su un tiro di reazione.' },
    ], answer: ['fear', 'help'] },
  { id: 'tiro-sequenza', title: 'Ordina un tiro azione', lesson: 'tiro-azione', mode: 'ordine', level: 'base',
    prompt: 'Aggiungi ogni passaggio nella sequenza che useresti al tavolo.',
    choices: [
      { id: 'resolve', label: 'Narra come cambia la scena', feedback: 'Si chiude sulla fiction dopo aver letto l’esito.' },
      { id: 'dice', label: 'Tira e leggi i dadi', feedback: 'Somma algebrica e confronto tra i d12 rispondono a domande diverse.' },
      { id: 'intent', label: 'Chiarisci intenzione e approccio', feedback: 'La situazione determina la procedura pertinente.' },
      { id: 'difficulty', label: 'Stabilisci tratto e Difficoltà', feedback: 'Definisci il tiro prima di sapere l’esito.' },
    ], answer: ['intent', 'difficulty', 'dice', 'resolve'] },
  { id: 'soglie-confine', title: 'Al confine della soglia', lesson: 'danni', mode: 'vero-falso', level: 'base',
    prompt: 'Un danno positivo esattamente pari alla soglia maggiore, prima di eventuali difese, è maggiore.',
    choices: [
      { id: 'true', label: 'Vero', feedback: 'Il valore di soglia è incluso nel grado che identifica.' },
      { id: 'false', label: 'Falso', feedback: 'Il danno minore deve essere sotto la soglia maggiore.' },
    ], answer: ['true'] },
  { id: 'flash-critico', title: 'Ripassa il critico', lesson: 'tiro-azione', mode: 'flashcard', level: 'base',
    prompt: 'Che cosa succede quando i due dadi Dualità danno lo stesso numero in un normale tiro azione?',
    choices: [{ id: 'show', label: 'Mostra risposta', feedback: 'Successo critico anche sotto la Difficoltà. Guadagni 1 Speranza, cancelli 1 Stress e applichi gli eventuali effetti del critico.' }] },
  { id: 'mercato-dialogo', title: 'Dai spazio a una scelta', lesson: 'indizio', mode: 'scenario', level: 'intermedio',
    prompt: 'La mercante teme le guardie. Come vuoi impostare il dialogo?',
    choices: [
      { id: 'private', label: 'Proponi un luogo tranquillo', feedback: 'Riduci il rischio immediato. Durante lo spostamento la situazione potrebbe cambiare.' },
      { id: 'direct', label: 'Insisti davanti alle guardie', feedback: 'È un approccio possibile. Chiarisci la posta prima del tiro e lascia alla mercante una motivazione credibile.' },
      { id: 'wait', label: 'Chiedi aiuto a un altro PG', feedback: 'Crei spazio per un compagno. Chiarite che cosa fa per poter applicare eventuali costi e benefici.' },
    ] },
  { id: 'cooperazione-posta', title: 'Aiutare chi guida', lesson: 'cooperazione', mode: 'singola', level: 'avanzato',
    prompt: 'Due supporti riescono, uno fallisce. Quale modificatore riceve chi guida il tiro di gruppo?',
    choices: [
      { id: 'zero', label: '+0', feedback: 'Il fallimento annulla un singolo +1. Resta il secondo successo.' },
      { id: 'one', label: '+1', feedback: 'Due successi a +1 e un fallimento a −1 danno +1.' },
      { id: 'two', label: '+2', feedback: 'Devi includere anche il −1 dovuto al fallimento.' },
    ], answer: ['one'] },
]
