/** Disegni originali del progetto. Coordinate sulla griglia comune 24 × 24. */
export const ICON_FAMILIES = {
  resource: 'Risorse e statistiche',
  trait: 'Tratti',
  dice: 'Dadi e risoluzione',
  class: 'Classi',
  domain: 'Domini',
  session: 'Gestione delle sessioni',
  narrative: 'Gestione narrativa',
  study: 'Studio e consultazione',
  utility: 'Operazioni e simboli generici',
} as const

export interface GameGlyph {
  label: string
  english: string
  description: string
  path: string
  accent?: string
}

function glyph(label: string, english: string, description: string, path: string, accent?: string): GameGlyph {
  return { label, english, description, path, accent }
}

export const GAME_GLYPHS = {
  // Risorse e statistiche.
  'resource-hope': glyph('Speranza', 'Hope', 'Risorsa del personaggio per capacità ed Esperienze.', 'M12 2l2.5 6.5L21 11l-6.5 2.5L12 21l-2.5-7.5L3 11l6.5-2.5z', 'M12 7l1.5 4-1.5 4-1.5-4z'),
  'resource-fear': glyph('Paura', 'Fear', 'Riserva del GM per le mosse che la richiedono.', 'M4 4c2 5 5 6 8 6s6-1 8-6l-1 10-7 7-7-7zM8 13l2 1m4 0 2-1', 'M12 16l2-1-2 4-2-4z'),
  'resource-hp': glyph('Punti Ferita', 'Hit Points', 'Caselle di salute marcate dal personaggio.', 'M4 5c3-2 6-1 8 2 2-3 5-4 8-2 3 3 1 7-1 9l-7 7-7-7c-3-3-3-6-1-9zM14 7l-4 6h4l-3 5'),
  'resource-stress': glyph('Stress', 'Stress', 'Caselle di Stress marcate.', 'M4 6l5 4-3 4 5 4M10 3l5 6-4 5 6 7M17 3l4 5-3 4'),
  'resource-armor': glyph('Armatura', 'Armor', 'Slot Armatura della scheda.', 'M12 2l8 3v7c0 4-4 8-8 10-4-2-8-6-8-10V5zM8 8l4-2 4 2v5l-4 4-4-4z', 'M12 6l4 2v5l-4 4z'),
  'resource-evasion': glyph('Evasione', 'Evasion', 'Difficoltà per colpire il personaggio.', 'M3 16c3-6 7-10 15-10M15 3l5 3-4 5M3 20c4-5 8-7 13-7'),
  'resource-proficiency': glyph('Competenza', 'Proficiency', 'Numero di dadi usati per il danno dell’arma.', 'M4 17l3 3 12-12 1-5-5 1zM8 13l4 4M6 17l-3 4'),
  'resource-threshold': glyph('Soglie di danno', 'Damage thresholds', 'Valori che determinano la gravità del danno.', 'M3 20h18M4 16h5v-5h5V5h6M5 5v4m-2-2 2 2 2-2'),
  'resource-gold': glyph('Oro', 'Gold', 'Ricchezza posseduta dal personaggio.', 'M3 8c0-4 13-4 13 0s-13 4-13 0zM3 8v4c0 3 7 4 11 2M8 16c0-4 13-4 13 0s-13 4-13 0zM8 16v3c0 3 13 3 13 0v-3'),
  'resource-experience': glyph('Esperienze', 'Experiences', 'Esperienze richiamabili durante un tiro.', 'M5 3h12l2 3v15l-7-4-7 4zM8 8h7M8 12h5'),
  'resource-level': glyph('Livello', 'Level', 'Avanzamento del personaggio.', 'M3 20h5v-5h5v-5h6V4M15 4h4v4'),
  'resource-tier': glyph('Rango', 'Tier', 'Fascia di livelli del personaggio o della sfida.', 'M3 9l9-6 9 6M3 14l9-6 9 6M3 19l9-6 9 6'),
  // Tratti.
  'trait-agility': glyph('Agilità', 'Agility', 'Scattare, saltare e manovrare.', 'M3 18c5 0 7-4 9-9l2-5 6 1-1 4-4 1c-1 4-4 9-9 10M3 12h4M4 8h5'),
  'trait-strength': glyph('Forza', 'Strength', 'Sollevare, sfondare e lottare.', 'M4 19V9l3-2 2 1V5l3-1 2 2 3-1 2 2v3l2 1-2 7-4 3H8zM9 8v5l4 1'),
  'trait-finesse': glyph('Astuzia', 'Finesse', 'Controllare, nascondersi e armeggiare.', 'M4 19l7-7M3 21l2-1M9 8l8-5 4 2-4 8-5 1zM12 12l5-6'),
  'trait-instinct': glyph('Istinto', 'Instinct', 'Percepire, intuire e orientarsi.', 'M3 12c5-7 13-7 18 0-5 7-13 7-18 0zM12 8l2 4-2 4-2-4zM5 4l2 2m10 0 2-2'),
  'trait-presence': glyph('Presenza', 'Presence', 'Affascinare, esibirsi e ingannare.', 'M6 20l2-5-3-4 1-5 5-3 5 2 1 3-1 3 3 2-3 1v3h-4v3M20 5l1-1m-1 5h2'),
  'trait-knowledge': glyph('Conoscenza', 'Knowledge', 'Ricordare, analizzare e comprendere.', 'M4 5c4-1 7 0 8 2 2-2 5-3 8-2v13c-4-1-6 0-8 2-2-2-5-3-8-2zM12 7v13M6 9h3m6 0h3'),
  // Dadi e risoluzione.
  'dice-hope': glyph('Dado Speranza', 'Hope Die', 'D12 associato alla Speranza nei Dadi Dualità.', 'M12 2l9 6-2 10-7 4-7-4L3 8zM12 6l2 4 4 2-4 2-2 4-2-4-4-2 4-2z'),
  'dice-fear': glyph('Dado Paura', 'Fear Die', 'D12 associato alla Paura nei Dadi Dualità.', 'M12 2l9 6-2 10-7 4-7-4L3 8zM7 8l5 4 5-4-1 6-4 4-4-4z'),
  'dice-duality': glyph('Dadi Dualità', 'Duality Dice', 'Coppia di dadi Speranza e Paura.', 'M8 3l6 4-1 7-5 3-5-3-1-7zM6 10l2-3 2 3-2 3zM15 8l6 3-1 7-5 3-5-3M14 13l2 2 2-2'),
  'dice-d4': glyph('D4', 'D4', 'Dado a quattro facce.', 'M12 3l10 17H2zM12 3v11L2 20m10-6 10 6'),
  'dice-d6': glyph('D6', 'D6', 'Dado a sei facce.', 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10m3-8 3-2'),
  'dice-d8': glyph('D8', 'D8', 'Dado a otto facce.', 'M12 2l9 10-9 10-9-10zM3 12l9-4 9 4-9 4z'),
  'dice-d10': glyph('D10', 'D10', 'Dado a dieci facce.', 'M12 2l9 9-3 7-6 4-6-4-3-7zM3 11l6-3 3 8 3-8 6 3M12 16v6'),
  'dice-d12': glyph('D12', 'D12', 'Dado a dodici facce.', 'M12 2l9 6-2 10-7 4-7-4L3 8zM12 6l5 4-2 6H9l-2-6zM12 2v4M3 8l4 2m10 0 4-2'),
  'dice-d20': glyph('D20', 'D20', 'Dado a venti facce.', 'M12 2l9 5v10l-9 5-9-5V7zM3 7h18l-9 13zM7 14l5-7 5 7z'),
  'dice-success': glyph('Successo', 'Success', 'Esito che raggiunge la Difficoltà.', 'M3 12l6 6L21 5M4 18l3 3'),
  'dice-failure': glyph('Fallimento', 'Failure', 'Esito che manca la Difficoltà.', 'M5 5l14 14m0-14L5 19M3 12h2m14 0h2'),
  'dice-critical': glyph('Successo critico', 'Critical success', 'I Dadi Dualità mostrano lo stesso valore.', 'M3 13l5 5L19 6M15 3l1 3m4 3 2 1M9 21l11-12'),
  'dice-advantage': glyph('Vantaggio', 'Advantage', 'Dado di vantaggio associato al tiro.', 'M4 13l8-8 8 8M4 20l8-8 8 8'),
  'dice-disadvantage': glyph('Svantaggio', 'Disadvantage', 'Dado di svantaggio associato al tiro.', 'M4 4l8 8 8-8M4 11l8 8 8-8'),
  'dice-action': glyph('Tiro Azione', 'Action Roll', 'Tiro per risolvere un’azione nella finzione.', 'M3 19l8-8-1-4 10-4-4 10-4-1-7 8z'),
  'dice-reaction': glyph('Tiro Reazione', 'Reaction Roll', 'Tiro per reagire a una minaccia.', 'M5 20v-6a8 8 0 0 1 8-8h6M15 2l5 4-5 5M10 20v-5l4-2'),
  'dice-spellcast': glyph('Tiro Incantesimo', 'Spellcast Roll', 'Tiro basato sul tratto da incantatore.', 'M3 21l12-12M13 8l3-5 1 4 4 1-5 3zM4 7l2-3 2 3-2 3zM17 16l1-2 1 2 2 1-2 1-1 2-1-2-2-1z'),
  'dice-physical': glyph('Danno fisico', 'Physical damage', 'Tipo di danno fisico.', 'M4 20l5-5m-4-1 5 5M8 14l8-10 5-1-1 5-10 9'),
  'dice-magic': glyph('Danno magico', 'Magic damage', 'Tipo di danno magico.', 'M14 2L5 13h6l-1 9 9-13h-6z'),
  // Classi.
  'class-bard': glyph('Bardo', 'Bard', 'Lira con tre corde.', 'M5 4v7c0 5 3 7 7 7s7-2 7-7V4M5 5c3 2 11 2 14 0M9 7v7m3-7v9m3-9v7M12 18v3H8m4 0h4'),
  'class-seraph': glyph('Consacrato', 'Seraph', 'Ala e sigillo votivo.', 'M3 5c6 0 10 3 12 7l5-4v5c-1 5-5 8-11 8l3-6C7 14 4 11 3 5zM7 8l5 4M15 4l2-2 2 2-2 2z'),
  'class-druid': glyph('Druido', 'Druid', 'Ramo vivo che avvolge un bastone.', 'M8 21l6-17M12 13c-5 0-7-3-7-7 5 0 8 3 7 7zM13 10c0-4 3-7 8-7 0 4-3 7-8 7zM10 18l6-2'),
  'class-rogue': glyph('Fuorilegge', 'Rogue', 'Cappuccio con apertura angolare.', 'M3 18l2-7 7-9 7 9 2 7-9 4zM7 15l5-5 5 5-5 4zM9 14l1 1m4 0 1-1'),
  'class-guardian': glyph('Guardiano', 'Guardian', 'Torre protetta da uno scudo.', 'M4 4h4v4h3V4h3v4h3V4h3v8c0 5-5 8-8 10-4-2-8-5-8-10zM9 16v-3l3-2 3 2v3'),
  'class-warrior': glyph('Guerriero', 'Warrior', 'Lama e stendardo di battaglia.', 'M5 21V3c5-2 9 4 15 1l-2 4 2 3c-6 2-10-3-15-1M8 19l6-6m-5 1 4 4'),
  'class-wizard': glyph('Mago', 'Wizard', 'Astrolabio da studio.', 'M4 19h16M8 19l3-5m5 5-3-5M8 7c1-5 9-5 10 1s-5 9-9 6-5-6-1-7zM3 12l17-6'),
  'class-ranger': glyph('Ranger', 'Ranger', 'Arco teso con freccia.', 'M4 20c-1-8 5-15 15-16L4 20zM7 17l13-13m-4 0h4v4M4 20l3-1'),
  'class-sorcerer': glyph('Stregone', 'Sorcerer', 'Spirale di magia innata.', 'M5 16c-4-8 5-15 12-11 7 5 3 13-4 13-4 0-6-3-5-6 1-3 5-3 6 0M7 18l-2 3m12-5 2 4'),
  // Domini.
  'domain-arcana': glyph('Arcano', 'Arcana', 'Sigillo dalle tre punte.', 'M12 2l2 6 6 3-6 3-2 7-2-7-6-3 6-3zM3 4l2 2m14 13 2 2'),
  'domain-codex': glyph('Codice', 'Codex', 'Volume con fermaglio.', 'M6 3h13v17H7c-2 0-3-1-3-3V6c0-2 1-3 2-3zM7 3v13m-3 1h15M12 7h4v5l-2-1-2 1z'),
  'domain-grace': glyph('Grazia', 'Grace', 'Due nastri in un passo di danza.', 'M4 6c2-3 8-4 10 0 2 5-8 6-7 11 1 4 8 5 12 1M7 4c4 0 4 4 1 6m4 8c1-4 6-3 8-7'),
  'domain-blade': glyph('Lame', 'Blade', 'Lama lunga spezzata da una guardia.', 'M6 19l4-5-2-2 9-9 4-1-1 5-9 8M5 12l8 7M3 21l3-2'),
  'domain-midnight': glyph('Mezzanotte', 'Midnight', 'Falce lunare sopra un orizzonte.', 'M16 3C6 3 3 11 6 16c3 5 10 6 15 1-6 1-11-3-11-7 0-3 2-6 6-7zM17 7l1 2 2 1-2 1-1 2-1-2-2-1 2-1z'),
  'domain-bone': glyph('Ossa', 'Bone', 'Osso articolato.', 'M6 13l7-7c-1-4 2-5 4-3l1 2c4-1 5 3 3 5-1 1-3 1-4 0l-7 7c1 4-2 6-4 4l-1-2c-4 1-5-3-3-5 1-1 3-1 4-1z'),
  'domain-sage': glyph('Saggezza', 'Sage', 'Germoglio con nervatura centrale.', 'M4 20c8 2 15-2 16-16-9 0-17 5-16 16zM5 19L16 8m-7 7-1-5m4 2 5 1'),
  'domain-splendor': glyph('Splendore', 'Splendor', 'Sole raggiante su un arco.', 'M5 17a7 7 0 0 1 14 0zM3 21h18M12 2v4M3 7l3 3m12 0 3-3M2 14l2 1m16 0 2-1'),
  'domain-valor': glyph('Valore', 'Valor', 'Scudo con motivo a V.', 'M4 3l8 2 8-2v9c0 5-4 8-8 10-4-2-8-5-8-10zM7 9l5 7 5-7'),
  // Gestione delle sessioni.
  'session-campaign': glyph('Campagna', 'Campaign', 'Ambientazione e continuità del tavolo.', 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2zM9 3v16m6-14v16M7 12l3-3 4 2 3-4'),
  'session-session': glyph('Sessione', 'Session', 'Partita corrente del gruppo.', 'M3 8l9-5 9 5-9 5zM5 10v6l7 5 7-5v-6M12 13v8'),
  'session-scene': glyph('Scena', 'Scene', 'Situazione narrativa in gioco.', 'M3 4h18v15H3zM4 5c1 4 3 6 6 7l-5 6m14-13c-1 4-3 6-6 7l5 6M9 21h6'),
  'session-encounter': glyph('Incontro', 'Encounter', 'Elementi riuniti per un incontro.', 'M3 5l6 2 7 10M21 5l-6 2-7 10M4 14l5 5m6 0 5-5M4 20l2-2m12 0 2 2'),
  'session-adversary': glyph('Avversario', 'Adversary', 'Scheda di un avversario.', 'M3 3l5 5 4-2 4 2 5-5-2 12-7 6-7-6zM7 11l3 2m4 0 3-2M10 17h4'),
  'session-environment': glyph('Ambiente', 'Environment', 'Caratteristiche dell’ambiente in scena.', 'M2 19l7-12 4 6 3-9 6 15zM7 11l2 2 2-2M14 9l2 2 2-2'),
  'session-npc': glyph('PNG', 'NPC', 'Personaggio non giocante.', 'M5 21v-3c0-3 3-5 7-5s7 2 7 5v3M8 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0zM8 17l4 3 4-3'),
  'session-faction': glyph('Fazione', 'Faction', 'Gruppo e interessi condivisi.', 'M6 21V3h13l-2 5 2 5H6M10 7h3m-2-1v3'),
  'session-location': glyph('Luogo', 'Location', 'Luogo della campagna.', 'M12 22c-2-3-8-8-8-13a8 8 0 0 1 16 0c0 5-6 10-8 13zM9 9l3-3 3 3-3 3z'),
  'session-countdown': glyph('Conto alla rovescia', 'Countdown', 'Progressione verso un evento.', 'M5 3h14M5 21h14M7 3c0 5 3 6 5 9-2 3-5 4-5 9m10-18c0 5-3 6-5 9 2 3 5 4 5 9M9 7h6m-6 11 3-3 3 3z'),
  'session-gm-move': glyph('Mossa del GM', 'GM move', 'Intervento del GM nella finzione.', 'M4 21l5-8-2-5 6-5 3 4-4 4 1 3 5-4 3 3-8 7-4-1z'),
  'session-spotlight': glyph('Spotlight', 'Spotlight', 'Chi riceve l’attenzione nella scena.', 'M13 3l6 2-2 5-6-2zM10 10l-7 8 12 3 1-9M4 18l1 3h8'),
  'session-consequence': glyph('Conseguenza', 'Consequence', 'Effetto di una scelta o di un tiro.', 'M6 3v7a4 4 0 0 0 4 4h9m-4-4 4 4-4 4M3 4l3-2 3 2'),
  'session-short-rest': glyph('Riposo breve', 'Short rest', 'Momento di recupero breve.', 'M4 19h16M6 15h12l-2-6H8zM9 6l1-3m4 3 1-3M3 21l18-3'),
  'session-long-rest': glyph('Riposo lungo', 'Long rest', 'Momento di recupero lungo.', 'M2 20l8-14 8 14zM8 20l2-6 3 6M19 3c-3 1-4 6 1 7-2 1-5 0-6-2 0-3 2-5 5-5z'),
  'session-downtime': glyph('Interludio', 'Downtime', 'Attività fra due momenti d’azione.', 'M3 17h18M4 13l3-3 4 2 5-4 4 3M12 3v3M5 5l2 2m10 0 2-2M5 21h14'),
  'session-loot': glyph('Bottino', 'Loot', 'Ricompense e tesori acquisiti.', 'M3 10c0-3 2-5 5-5h8c3 0 5 2 5 5v9H3zM3 11h18M10 10h4v4h-4zM6 5v5m12-5v5'),
  // Gestione narrativa.
  'narrative-background': glyph('Background', 'Background', 'Storia che precede la campagna.', 'M6 3h12l2 2v15H7c-2 0-3-1-3-3V6c0-2 1-3 2-3zM8 7h8m-8 4h5M4 17h12'),
  'narrative-bonds': glyph('Legami', 'Connections', 'Legami dichiarati fra personaggi.', 'M4 9l4-4c3-3 7 1 4 4l-4 4M20 15l-4 4c-3 3-7-1-4-4l4-4M8 16l8-8'),
  'narrative-relationships': glyph('Relazioni', 'Relationships', 'Rapporti fra le figure della campagna.', 'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0m14 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 14l5-6m2 0 5 6M8 17h8'),
  'narrative-secrets': glyph('Segreti', 'Secrets', 'Informazione ancora nascosta nella storia.', 'M3 7l9-4 9 4-9 5zM3 7v9l9 5 9-5V7M12 12v4M9 8l3-2 3 2'),
  'narrative-clues': glyph('Indizi', 'Clues', 'Tracce che possono condurre a una scoperta.', 'M4 21l5-6m-1-2c-3-6 5-13 10-8 6 6-3 14-9 9M12 9l2-1'),
  'narrative-revelations': glyph('Rivelazioni', 'Revelations', 'Verità emersa nella narrazione.', 'M3 16c4-5 6-6 9-6s6 1 9 6c-3 4-6 5-9 5s-6-1-9-5zM10 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 3v4M4 6l3 3m10 0 3-3'),
  'narrative-flashback': glyph('Flashback', 'Flashback', 'Scena ambientata nel passato.', 'M3 4v6h6M4 10c3-7 12-8 16-1s-1 12-7 12M12 8v5l4 2'),
  'narrative-timeline': glyph('Cronologia', 'Timeline', 'Sequenza degli avvenimenti registrati.', 'M5 2v20M3 6h4v4H3zm0 9h4v4H3zM10 7h10m-10 3h6m-6 6h9'),
  'narrative-open-threads': glyph('Trame aperte', 'Open threads', 'Fili narrativi ancora da risolvere.', 'M4 20c7 0 3-9 8-10 2-1 5 0 8-4M7 19c4-1 3-6 7-6h5M4 21l-2-2 2-2 2 2z'),
  'narrative-objectives': glyph('Obiettivi', 'Objectives', 'Esito che un personaggio cerca di ottenere.', 'M19 13a8 8 0 1 1-8-9M15 13a4 4 0 1 1-4-4M11 13l9-10m-5 0h5v5'),
  'narrative-promises': glyph('Promesse', 'Promises', 'Impegno dichiarato da un personaggio.', 'M3 10l5-5 4 2 4-2 5 5-7 8-3 1-7-6zM12 7l-3 4 2 1 3-2 4 4'),
  'narrative-memories': glyph('Memorie', 'Memories', 'Ricordi conservati nella storia.', 'M5 6h14v12H9l-4 3zM8 10c2-3 7-3 8 1 0 2-2 4-4 3-1 0-2-1-1-3'),
  'narrative-canon': glyph('Eventi canonici', 'Canonical events', 'Avvenimenti confermati nella campagna.', 'M5 3h13v10m-8 7H5zM8 7h7m-7 4h5M11 17l3 3 7-8'),
  'narrative-hypotheses': glyph('Ipotesi narrative', 'Narrative hypotheses', 'Possibili interpretazioni in attesa di conferma.', 'M4 5h16v11h-8l-5 4v-4H4zM10 9c0-3 5-3 5 0 0 2-3 2-3 4m0 1h.01'),
  'narrative-gm-only': glyph('Informazioni riservate al GM', 'GM only', 'Visibilità riservata al GM.', 'M4 12c5-6 11-6 16 0-5 6-11 6-16 0zM3 21L21 3M12 10a2 2 0 0 1 2 2'),
  // Studio e consultazione.
  'study-golden': glyph('Regole d’oro', 'Golden rules', 'Principi guida al tavolo.', 'M3 5c4-1 7 0 9 2 2-2 5-3 9-2v13c-4-1-7 0-9 2-2-2-5-3-9-2zM12 8v12M5 10l2 2 2-2'),
  'study-fundamentals': glyph('Regole fondamentali', 'Core mechanics', 'Meccaniche di base per giocare.', 'M3 19l9-15 9 15zM7 14h10m-8-4h6M12 14v5'),
  'study-rules': glyph('Regolamento', 'Rules', 'Consultazione del regolamento.', 'M3 4l7 1 2 2 2-2 7-1v14l-7 1-2 2-2-2-7-1zM12 7v13M6 8l3 1m6 0 3-1'),
  'study-advanced': glyph('Regole avanzate', 'Advanced rules', 'Approfondimenti sulle meccaniche.', 'M3 17l9-5 9 5-9 5zM3 12l9-5 9 5M3 7l9-5 9 5'),
  'study-optional': glyph('Regole opzionali', 'Optional rules', 'Varianti che il gruppo può adottare.', 'M3 6h10m4 0h4M3 17h4m4 0h10M13 4h4v4h-4zM7 15h4v4H7z'),
  'study-homebrew': glyph('Homebrew', 'Homebrew', 'Contenuto creato dal tavolo.', 'M8 3h8M10 3v6L4 18c-1 2 0 3 2 3h12c2 0 3-1 2-3l-6-9V3M7 15h10m-7 3h1'),
  'study-glossary': glyph('Glossario', 'Glossary', 'Significato di un termine di gioco.', 'M4 5h16v14H4zM7 15l2-6 3 6m-4-2h3m3-4h3m-3 3h3m-3 3h2'),
  'study-examples': glyph('Esempi', 'Examples', 'Esempi pratici per una regola.', 'M3 4h13v10H8l-3 3v-3H3zM10 18h6l3 3v-3h2V8h-2M6 8h7'),
  'study-quiz': glyph('Quiz', 'Quiz', 'Domande per verificare la comprensione.', 'M5 3h14v18H5zM8 8l1 1 2-3m2 2h3m-8 7 1 1 2-3m2 2h3'),
  'study-simulations': glyph('Simulazioni', 'Simulations', 'Prove guidate di una meccanica.', 'M6 3h7v5l5 7H3l5-7V3M7 11h6M15 16l6 3-6 3z'),
  'study-references': glyph('Riferimenti bibliografici', 'References', 'Fonti dei contenuti consultati.', 'M3 5h4v15H3zm6-2h4v17H9zm6 3 4-1 3 14-4 1z'),
} satisfies Record<string, GameGlyph>

export type GameIconName = keyof typeof GAME_GLYPHS

export function isGameIconName(name: string): name is GameIconName {
  return Object.hasOwn(GAME_GLYPHS, name)
}

export const utilityLabels = {
  dice: 'Dadi', book: 'Libro', screen: 'Schermo', rest: 'Accampamento', import: 'Importa',
  download: 'Scarica', print: 'Stampa', edit: 'Modifica', trash: 'Elimina', copy: 'Copia',
  check: 'Conferma', lock: 'Blocco', archive: 'Archivio', camera: 'Fotografia', text: 'Testo',
  scissors: 'Taglia', external: 'Apri collegamento', gear: 'Impostazioni', chat: 'Conversazione',
  music: 'Musica', play: 'Riproduci', pause: 'Pausa', stop: 'Arresta', next: 'Successivo',
  volume: 'Volume', mute: 'Silenzia', question: 'Domanda', anchor: 'Punto fisso',
  signpost: 'Direzione', eye: 'Osservazione', turn: 'Svolta', swords: 'Scontro',
  optional: 'Facoltativo', coin: 'Moneta', mask: 'Maschera', flame: 'Fiamma', door: 'Porta',
  hourglass: 'Clessidra', cube: 'Cubo', tree: 'Albero', leaf: 'Foglia', flag: 'Bandiera', map: 'Mappa',
  search: 'Cerca', sidebar: 'Barra laterale', expand: 'Espandi', collapse: 'Comprimi',
  list: 'Elenco', grid: 'Griglia', close: 'Chiudi', previous: 'Precedente', forward: 'Avanti',
  star: 'Stella', pending: 'Da fare',
} as const

type Family = keyof typeof ICON_FAMILIES

export const iconCatalog = [
  ...(Object.keys(GAME_GLYPHS) as GameIconName[]).map((name) => {
    const { label, english, description, accent } = GAME_GLYPHS[name]
    return { name, family: name.split('-')[0] as Family, label, english, description, filled: Boolean(accent), source: 'original' as const }
  }),
  ...(Object.keys(utilityLabels) as (keyof typeof utilityLabels)[]).map((name) => ({
    name, family: 'utility' as const, label: utilityLabels[name], english: name,
    description: utilityLabels[name], filled: false, source: 'utility' as const,
  })),
]

/** I domini di regole e carte usano le chiavi inglesi, anche con l'interfaccia italiana. */
export function domainIconName(domain: string): GameIconName | 'book' {
  const name = `domain-${domain.trim().toLowerCase()}`
  return isGameIconName(name) ? name : 'book'
}
