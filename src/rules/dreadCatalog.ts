import type { DomainCard } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export const DREAD_ADVANCED_CARDS = {
  'dread-withering-bolt': { name: 'Folgore Avvizzente', level: 1, type: 'Spell', recall: 1, group: 'spell', detail: t('Tiro Incantesimo contro un bersaglio Lontano; dado danno diverso con Speranza o Paura, prossimo attacco riuscito dimezzato. Sul fallimento scegli Speranza o Stress.') },
  'dread-liminal-veil': { name: 'Velo Liminale', level: 1, type: 'Spell', recall: 1, group: 'state', detail: t('Una volta per riposo: 1 Stress assegna gettoni pari alla Paura attuale. Dopo l’attacco contro di te, spendili per ridurre il risultato. Residui eliminati a fine scena.') },
  'dread-horrid-retribution': { name: 'Castigo Orribile', level: 2, type: 'Spell', recall: 2, group: 'spell', detail: t('Reazione all’aggressore visibile dopo il danno a un alleato Ravvicinato. Soltanto sul successo paga 1 Stress per il danno magico; nessun premio ordinario di Dualità.') },
  'dread-essence-drain': { name: 'Risucchio d’Essenza', level: 2, type: 'Spell', recall: 1, group: 'spell', detail: t('Attacco entro Prossima, successo una volta per riposo lungo. Con Paura aggiunge un dado danno; la cura dipende dai PF realmente inflitti.') },
  'dread-summon-horror': { name: 'Evocare Orrore', level: 4, type: 'Spell', recall: 2, group: 'spell', detail: t('Una volta per scena: 1 Stress e attacco magico Lontano. Se il bersaglio segna PF, una Reazione 12 fallita gli fa segnare altrettanto Stress.') },
  'dread-spectral-mist': { name: 'Foschia Spettrale', level: 5, type: 'Spell', recall: 0, group: 'state', detail: t('2 Speranze rendono incorporei te e gli alleati scelti Ravvicinati. Immunità fisica fino alla propria azione, attraversamento di un oggetto solido o fine scena.') },
  'dread-dark-fire': { name: 'Fuoco Oscuro', level: 6, type: 'Spell', recall: 2, group: 'spell', detail: t('Una volta per scena: una Speranza per avversario Ravvicinato. Reazione 15 individuale, danni magici pieni o dimezzati; nessun danno periodico automatico.') },
  'dread-fear-jolt': { name: 'Sobbalzo di Paura', level: 6, type: 'Spell', recall: 1, group: 'spell', detail: t('Dopo il danno magico: 1 Stress per teletrasportarti in Mischia con il bersaglio, che resta Vulnerabile finché subisce almeno un PF.') },
  'dread-dread-mastery': { name: 'Padronanza del Terrore', level: 7, type: 'Ability', recall: 2, group: 'state', detail: t('Richiede quattro carte Terrore in dotazione. Successo con Paura: 2 Stress impediscono il guadagno di Paura. Bonus al tiro pari alla Paura, una volta per riposo.') },
  'dread-hungry-wall': { name: 'Muro della Fame', level: 7, type: 'Spell', recall: 2, group: 'spell', detail: t('Tiro Incantesimo 10 e, sul successo, 1 Speranza. Le creature presenti nel muro o che lo attraversano segnano 2 Stress. Termina al tuo PF o al nuovo lancio.') },
  'dread-dark-army': { name: 'Armata delle Tenebre', level: 8, type: 'Spell', recall: 2, group: 'state', detail: t('Tiro Incantesimo 14, successo una volta per riposo lungo: otto gettoni. Ogni gettone aggiunge o riduce 1d8 danni; ogni riposo elimina i residui.') },
  'dread-savor-anguish': { name: 'Assaporare l’Angoscia', level: 9, type: 'Ability', recall: 1, group: 'state', detail: t('Quando un avversario Ravvicinato subisce danno Grave, recuperi 1 Stress. Conferma un evento reale, anche provocato da un altro personaggio.') },
  'dread-damnation': { name: 'Dannazione', level: 9, type: 'Spell', recall: 2, group: 'spell', detail: t('Sul successo del Tiro Incantesimo Lontano, paga N Stress per N d20 magici. Se sconfiggi il bersaglio, gli avversari Lontani da esso segnano 1 Stress.') },
  'dread-dread-avatar': { name: 'Avatar del Terrore', level: 10, type: 'Spell', recall: 2, group: 'state', detail: t('1 Stress attiva la forma. Danni extra in d6 pari alla Paura attuale; 1 Speranza prima di ogni azione, oppure la forma termina. Il premio richiede il protagonismo di un avversario Prossimo.') },
  'dread-invoke-torment': { name: 'Invocare il Tormento', level: 10, type: 'Ability', recall: 2, group: 'state', detail: t('Danni doppi ai bersagli con Stress pieno. La sconfitta di un avversario Ravvicinato con Stress pieno concede 1 Speranza, anche se sconfitto da altri.') },
} as const

export type DreadAdvancedMechanic = keyof typeof DREAD_ADVANCED_CARDS
export type DreadSpellMechanic = { [K in DreadAdvancedMechanic]: typeof DREAD_ADVANCED_CARDS[K]['group'] extends 'spell' ? K : never }[DreadAdvancedMechanic]
export type DreadStateMechanic = Exclude<DreadAdvancedMechanic, DreadSpellMechanic>
const ENGLISH_DREAD_NAMES: Record<DreadAdvancedMechanic, string> = {
  'dread-withering-bolt': 'Blighting Strike',
  'dread-liminal-veil': 'Umbral Veil',
  'dread-horrid-retribution': 'Hideous Retribution',
  'dread-essence-drain': 'Siphon Essence',
  'dread-summon-horror': 'Summon Horror',
  'dread-spectral-mist': 'Spectral Mist',
  'dread-dark-fire': 'Darkfire',
  'dread-fear-jolt': 'Jump Scare',
  'dread-dread-mastery': 'Dread-Touched',
  'dread-hungry-wall': 'Wall of Hunger',
  'dread-dark-army': 'Dark Army',
  'dread-savor-anguish': 'Savor the Anguish',
  'dread-damnation': 'Damnation',
  'dread-dread-avatar': 'Avatar of Terror',
  'dread-invoke-torment': 'Invoke Torment',
}
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()

/** Il testo libero non è codice: identità IT/EN verificata, con i due vecchi tipi corretti dall'errata. */
export function advancedDomainMechanicFor(raw: unknown): DreadAdvancedMechanic | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const card = raw as Partial<DomainCard>
  if (typeof card.name !== 'string' || typeof card.domain !== 'string' || !['dread', 'terrore'].includes(fold(card.domain))) return undefined
  return (Object.keys(DREAD_ADVANCED_CARDS) as DreadAdvancedMechanic[]).find((key) => {
    const known = DREAD_ADVANCED_CARDS[key]
    const name = fold(card.name!).replace(/[‐‑–—]/g, '-')
    const legacyAbility = ['dread-savor-anguish', 'dread-invoke-torment'].includes(key) && card.type === 'Spell'
    return (name === fold(known.name) || name === fold(ENGLISH_DREAD_NAMES[key])) && card.level === known.level && (card.type === known.type || legacyAbility)
  })
}

/** Correzione di metadati mostrata senza riscrivere testo, tipi originali o usi delle vecchie schede. */
export function dreadCardTypeCorrection(raw: unknown): 'Ability' | undefined {
  const mechanic = advancedDomainMechanicFor(raw)
  return mechanic && ['dread-savor-anguish', 'dread-invoke-torment'].includes(mechanic) && (raw as DomainCard).type === 'Spell' ? 'Ability' : undefined
}

export const DREAD_ADVANCED_INFO = Object.fromEntries(Object.entries(DREAD_ADVANCED_CARDS).map(([key, card]) => [key, { name: card.name, activate: card.detail, detail: card.detail }])) as Record<DreadAdvancedMechanic, { name: string; activate: string; detail: string }>
