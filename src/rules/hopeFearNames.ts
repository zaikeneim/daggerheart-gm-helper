/** Identità ufficiali italiane. Gli alias leggono schede precedenti senza riscriverne i dati. */
const GROUPS = {
  subclass: [
    ['Gilda dei Carnefici', 'Gilda dei Giustizieri', 'Executioners Guild'],
    ['Gilda degli Avvelenatori', 'Poisoners Guild'],
    ['Juggernaut', 'Colosso'], ['Artista Marziale', 'Martial Artist'],
    ["Patto dell'Infinito", "Patto dell'Eterno", 'Pact of the Endless'],
    ["Patto dell'Ira", 'Pact of the Wrathful'],
    ['Strega Liminale', 'Siepe', 'Hedge'], ['Strega Lunare', 'Luna', 'Moon'],
  ],
  ancestry: [
    ['Aetheris'], ['Gnomo', 'Gnome', 'Gnomi'],
    ['Stirpe della Terra', 'Stirpe Terrena', 'Earthkin'],
    ['Stirpe della Brace', 'Stirpe di Brace', 'Emberkin'],
    ['Stirpe del Cielo', 'Stirpe del Vento', 'Skykin'], ['Stirpe della Marea', 'Tidekin'],
  ],
  community: [
    ['Desertica', 'Duneborne'], ['Affrancata', 'Liberata', 'Freeborne'],
    ['Artica', 'Glaciale', 'Frostborne'], ['Rustica', 'Rurale', 'Hearthborne'],
    ['Esule', 'Rinata', 'Reborne', 'Exborne'], ['Marziale', 'Bellica', 'Warborne'],
  ],
}
const key = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLocaleLowerCase()
export function canonicalHopeFearName(name: string, kind: keyof typeof GROUPS): string {
  return GROUPS[kind].find((row) => row.some((alias) => key(alias) === key(name)))?.[0] ?? name
}
