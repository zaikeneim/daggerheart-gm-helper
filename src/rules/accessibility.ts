import type { AccessNeed, PcAccessibility, Weapon } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export const ACCESS_NEEDS: { id: AccessNeed; label: string; hint: string }[] = [
  { id: 'sight', label: t('Vista'), hint: t('cieco o ipovedente') },
  { id: 'hearing', label: t('Udito'), hint: t('sordo o ipoudente') },
  { id: 'speech', label: t('Parola'), hint: t('muto, comunica a segni o per iscritto') },
  { id: 'mobility', label: t('Mobilità'), hint: t('ausili, protesi, differenze negli arti') },
]

export function emptyAccessibility(): PcAccessibility {
  return { needs: [], perceive: '', aids: '', adaptations: '', visuals: '' }
}

/** Frasi delle carte che presuppongono un senso o una capacità (testi italiani e inglesi) */
const TRIGGERS: Record<AccessNeed, RegExp> = {
  sight: /\b(you can see|can see|see(s|n)?\b|sight|visib|vedere|vedete|vede\b|visto|vista|sguardo|guardare)/i,
  hearing: /\b(hear|hearing|listen|sentire|sentite|udire|udito|ascolt)/i,
  speech: /\b(speak|speech|say|shout|sing|song|command word|parla|parole|pronunci|gridare|urla|cant[ao]|voce)/i,
  mobility: /\b(run|jump|leap|climb|sprint|dash|correre|saltare|balzare|arrampic|scatta|scattare)/i,
}

export interface CardAdaptation {
  need: AccessNeed
  suggestions: string[]
}

/** Idee per adattare il testo di una carta alle differenze del personaggio (manuale pp. 82–86) */
export function cardAdaptations(text: string, access: PcAccessibility | undefined): CardAdaptation[] {
  if (!access || access.needs.length === 0) return []
  const out: CardAdaptation[] = []
  const other = access.perceive.trim()
  const aid = access.aids.trim()
  for (const need of access.needs) {
    if (!TRIGGERS[need].test(text)) continue
    const s: string[] = []
    if (need === 'sight' || need === 'hearing') {
      if (other) s.push(t('Un altro senso: «un bersaglio che puoi percepire ({other})».', { other }))
      else s.push(t('Un altro senso: «un bersaglio che puoi sentire, toccare o percepire».'))
      s.push(t('Una portata precisa al posto del senso: «un bersaglio entro distanza Ravvicinata».'))
      s.push(aid ? t('Un dettaglio narrativo: {aid} ti aiuta a individuare il bersaglio.', { aid }) : t('Un dettaglio narrativo: un ausilio o un mezzo magico ti aiuta a individuare il bersaglio.'))
    }
    if (need === 'speech') {
      s.push(t('Nessun incantesimo richiede parole: segni, gesti, scrittura o musica valgono quanto la voce.'))
      if (aid) s.push(t('Descrivi come usi {aid} per comunicare.', { aid }))
    }
    if (need === 'mobility') {
      s.push(aid ? t('Descrivi il movimento con {aid}: la regola resta la stessa.', { aid }) : t('Descrivi il movimento con il tuo ausilio: la regola resta la stessa.'))
      s.push(t('Se il terreno non è accessibile, il mondo può esserlo: rampe, sollevatori magici, alleati.'))
    }
    out.push({ need, suggestions: s })
  }
  return out
}

/** Armi del compendio pensate come ausili (sedie a rotelle da combattimento, p. 124) */
export function mobilityWeapons(weapons: Weapon[]): Weapon[] {
  return weapons.filter((w) => /rotelle|wheelchair/i.test(w.name))
}

/** Principi per giocare personaggi disabili, riassunti con parole nostre */
export const DISABILITY_GUIDE = [
  t('La disabilità è parte dell’identità del personaggio, non un costume: pensa da quanto tempo la vive, come lo tratta la sua comunità e quali accomodamenti usa.'),
  t('Esistono anche disabilità invisibili: dolore o malattie croniche, neurodivergenza, disturbi dell’apprendimento, trauma.'),
  t('Gli ausili fanno parte del mondo: occhiali, protesi, bastoni, sedie a rotelle, anche fantastiche (una protesi di rampicanti, una sedia che fluttua).'),
  t('Se una carta chiede di vedere, sentire o parlare, cambiatene il requisito: un altro senso, una portata precisa, un ausilio o un mondo costruito per essere accessibile.'),
  t('Alcuni giocatori vogliono effetti meccanici, altri solo colore narrativo: decidetelo insieme.'),
  t('Anche l’aspetto degli effetti si adatta a linee e veli: uno sciame può diventare petali o farfalle.'),
  t('Imparate dalle persone disabili ed evitate gli stereotipi; tutti al tavolo rispettano gli adattamenti concordati.'),
]
