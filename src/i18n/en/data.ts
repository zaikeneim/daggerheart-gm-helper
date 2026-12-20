import type { Translation } from '../en.ts'

/** Spiegazioni e nomi delle tabelle di gioco (`labels.ts`). Testi propri dell'app, non del manuale */
export const DATA_EN: Record<string, Translation> = {
  // portate
  'a portata di mano (circa 1 m)': 'within arm’s reach (about 3 ft)',
  '1,5–3 m': '5–10 ft',
  '3–9 m': '10–30 ft',
  '9–30 m': '30–100 ft',
  '30–90 m': '100–300 ft',
  'a contatto': 'touching',
  'una carta da gioco (5–8 cm)': 'a playing card (2–3 in)',
  'una penna (12–15 cm)': 'a pen (5–6 in)',
  'lato lungo di un foglio (27–30 cm)': 'the long side of a sheet of paper (11–12 in)',
  'oltre Lontana, dentro la scena': 'beyond Far, still within the scene',
  // tipi di avversario
  'Resistente, colpi potenti': 'Tough, hits hard',
  'Gruppo che agisce come unità; danno dimezzato a metà PF': 'A group acting as one; weaker damage once half its HP are marked',
  'Comanda, evoca e potenzia gli alleati': 'Commands, summons and boosts allies',
  'Cade al primo danno; costo per gruppo pari al n. di PG': 'Falls to any damage; a group costs as many points as there are PCs',
  'Fragile da vicino, letale a distanza': 'Fragile up close, deadly at range',
  'Imboscate, mobilità, colpi su bersagli isolati': 'Ambushes, mobility, strikes on isolated targets',
  'Sfida da superare parlando': 'A challenge to overcome by talking',
  'Sfida per l\'intero gruppo': 'A challenge for the whole party',
  'Truppa tipica della sua fazione': 'Typical troops of its faction',
  'Potenzia alleati, ostacola i PG': 'Boosts allies, hinders the PCs',
  // tratti
  'scattare, saltare, manovrare': 'sprint, leap, maneuver',
  'sollevare, sfondare, lottare': 'lift, smash, grapple',
  'controllare, nascondersi, armeggiare': 'control, hide, tinker',
  'percepire, intuire, orientarsi': 'perceive, sense, navigate',
  'affascinare, esibirsi, ingannare': 'charm, perform, deceive',
  'ricordare, analizzare, comprendere': 'recall, analyze, comprehend',
  // condizioni
  'I tiri contro di lui hanno svantaggio. Finisce se viene visto o attacca.': 'Rolls against it have disadvantage. Ends when it is seen or attacks.',
  'Non può muoversi, ma può agire dalla sua posizione.': 'Can’t move, but can still act from where it stands.',
  'Tutti i tiri che lo bersagliano hanno vantaggio.': 'All rolls targeting it have advantage.',
  // esiti
  'Successo critico': 'Critical success',
  'Successo con Speranza': 'Success with Hope',
  'Successo con Paura': 'Success with Fear',
  'Fallimento con Speranza': 'Failure with Hope',
  'Fallimento con Paura': 'Failure with Fear',
  'Sì, e anche di più': 'Yes, and then some',
  'Sì, e…': 'Yes, and…',
  'Sì, ma…': 'Yes, but…',
  'No, ma…': 'No, but…',
  'No, e…': 'No, and…',
  // Difficoltà
  'Molto facile': 'Very easy',
  'Facile': 'Easy',
  'Media': 'Average',
  'Difficile': 'Hard',
  'Molto difficile': 'Very hard',
  'Quasi impossibile': 'Nearly impossible',
}
