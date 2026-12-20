import type { IconName } from '../components/ui/Icon.tsx'

/** Lessico visivo unico per scene importate singolarmente o dentro una campagna. */
export const SCENE_NOTE_VISUALS: readonly { test: RegExp; icon: IconName; color: string; label: string; description: string }[] = [
  { test: /da leggere|testo da leggere/, icon: 'book', color: 'var(--ok)', label: 'Da leggere ai giocatori', description: 'Testo da leggere o raccontare con parole tue.' },
  { test: /chiedi ai giocatori|domande ai pg|cosa chiedere|chiedere ai pg/, icon: 'question', color: 'var(--stress)', label: 'Chiedi ai giocatori', description: 'Domande che fanno decidere qualcosa ai PG.' },
  { test: /punti fissi|verita del gm/, icon: 'anchor', color: 'var(--hope)', label: 'Punti fissi', description: 'Ciò che resta vero, qualunque cosa facciano i PG.' },
  { test: /se i pg vanno altrove|altrove|deviazione/, icon: 'signpost', color: 'var(--stress)', label: 'Se i PG vanno altrove', description: 'Il mondo continua a muoversi; nessun binario.' },
  { test: /indizi|senza tiro/, icon: 'eye', color: 'var(--ok)', label: 'Indizi senza tiro', description: 'Informazioni ottenibili osservando o chiedendo.' },
  { test: /mossa e conseguenza|conseguenza/, icon: 'turn', color: 'var(--warn)', label: 'Mossa e conseguenza', description: 'Come reagisce il mondo alle azioni dei PG.' },
  { test: /scontro|incontro/, icon: 'swords', color: 'var(--danger)', label: 'Scontro preparabile', description: 'Un incontro possibile, non obbligatorio.' },
  { test: /facoltativa|opzionale/, icon: 'optional', color: 'var(--muted)', label: 'Scena facoltativa', description: 'Da giocare se le scelte e il tempo lo consentono.' },
  { test: /bottino|ricompensa/, icon: 'coin', color: 'var(--hope)', label: 'Bottino', description: 'Risorse e ricompense nel luogo in cui si trovano.' },
  { test: /\bgm\b|solo per il gm|parte gm|note del gm/, icon: 'mask', color: 'var(--fear)', label: 'GM', description: 'Verità della scena, motivazioni dei PNG e reazioni.' },
  { test: /intensita|pericolo/, icon: 'flame', color: 'var(--danger)', label: 'Intensità', description: 'Quanta Paura spendere nella scena, dalla guida del manuale.' },
  { test: /porte aperte|decisioni/, icon: 'door', color: 'var(--stress)', label: 'Porte aperte', description: 'Decisioni dei giocatori senza una risposta giusta.' },
  { test: /conto alla rovescia|timer/, icon: 'hourglass', color: 'var(--warn)', label: 'Conto alla rovescia', description: 'Progressione o conseguenza con un valore di partenza.' },
  { test: /esiti|successo|fallimento/, icon: 'cube', color: 'var(--armor)', label: 'Esiti', description: 'Cosa cambia dopo un tiro, con o senza successo.' },
  { test: /\bmappa\b|cartograf|mapp[ae]/, icon: 'map', color: 'var(--stress)', label: 'Mappa', description: 'Orientamento e riferimenti cartografici.' },
  { test: /ambiente attivo|ambiente/, icon: 'tree', color: 'var(--ok)', label: 'Ambiente attivo', description: 'La scheda dell’ambiente da tenere aperta.' },
  { test: /uscita non violenta|pace|negozia/, icon: 'leaf', color: 'var(--ok)', label: 'Uscita non violenta', description: 'Come chiudere la scena senza combattere.' },
  { test: /fine della sessione|finale|epilogo/, icon: 'flag', color: 'var(--hope)', label: 'Fine della sessione', description: 'Avanzamenti e fili narrativi da riprendere.' },
]

export const SCENE_NOTE_OTHER = { icon: 'cube' as const, color: 'var(--muted)', label: 'Altre sezioni', description: 'Intestazione non riconosciuta automaticamente.' }

export function sceneNoteVisual(heading: string) {
  const normalized = heading.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return SCENE_NOTE_VISUALS.find((hint) => hint.test.test(normalized)) ?? SCENE_NOTE_OTHER
}
