/** Destinazioni dell'import unico: modulo leggero, resta nel file iniziale dell'app */

export type ImportKind = 'pcs' | 'backup' | 'diary' | 'rulebook' | 'printed-cards' | 'homebrew' | 'adventure' | 'campaign' | 'characters' | 'location' | 'map' | 'handout' | 'audio'

export const IMPORT_LABEL: Record<ImportKind, string> = {
  pcs: 'Schede dei personaggi',
  backup: 'Ripristina il backup (sostituisce i dati attuali)',
  diary: 'Diario delle sessioni (Word, PDF o testo)',
  rulebook: 'Manuale o supplemento (compendio)',
  'printed-cards': 'Carte stampabili',
  homebrew: 'Classi e carte homebrew (PDF della community o di terze parti)',
  adventure: 'Avventura',
  campaign: 'Campagna intera (luoghi, avventure, PG, compendio…)',
  characters: 'PNG e avversari della campagna',
  location: 'Luogo della campagna',
  map: 'Mappa della campagna',
  handout: 'Immagine per i giocatori',
  audio: 'Musica o suono (Atmosfera)',
}

export const IMPORT_ACCEPT = '.json,.pdf,.md,.markdown,.txt,.docx,image/*,audio/*'
