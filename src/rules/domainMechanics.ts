import type { DomainCard, PC, PcDomainCard } from '../types.ts'
import { advancedDomainMechanicFor, DREAD_ADVANCED_INFO } from './dreadCatalog.ts'
import { t } from '../i18n/i18n.ts'

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
/** Identità IT/EN verificata. Mai eseguire il testo libero della carta. */
export function isUnnaturalFleshCard(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false
  const card = raw as Partial<DomainCard>
  return typeof card.name === 'string' && ['carni innaturali', 'eldritch flesh'].includes(fold(card.name)) && typeof card.domain === 'string' && ['dread', 'terrore'].includes(fold(card.domain)) && card.level === 8 && card.type === 'Spell'
}
export function safeDomainMechanic(card: unknown, value: unknown): PcDomainCard['mechanic'] {
  const candidate = domainMechanicFor(card)
  return candidate && value === candidate ? candidate : undefined
}
export function domainMechanicFor(raw: unknown): PcDomainCard['mechanic'] {
  const advanced = advancedDomainMechanicFor(raw)
  if (advanced) return advanced
  if (isUnnaturalFleshCard(raw)) return 'dread-unnatural-flesh'
  if (!raw || typeof raw !== 'object') return undefined
  const card = raw as Partial<DomainCard>
  if (typeof card.name === 'string' && ['colpo crudele', 'dire strike'].includes(fold(card.name)) && typeof card.domain === 'string' && ['dread', 'terrore'].includes(fold(card.domain)) && card.level === 5 && card.type === 'Spell') return 'dread-cruel-strike'
  if (typeof card.name === 'string' && ['trauma condiviso', 'shared trauma'].includes(fold(card.name)) && typeof card.domain === 'string' && ['dread', 'terrore'].includes(fold(card.domain)) && card.level === 3 && card.type === 'Spell') return 'dread-shared-trauma'
  if (typeof card.name === 'string' && ['catene della sofferenza', 'chains of affliction'].includes(fold(card.name)) && typeof card.domain === 'string' && ['dread', 'terrore'].includes(fold(card.domain)) && card.level === 4 && card.type === 'Spell') return 'dread-chains'
  if (typeof card.name === 'string' && ['terrorizzare', 'terrify'].includes(fold(card.name)) && typeof card.domain === 'string' && ['dread', 'terrore'].includes(fold(card.domain)) && card.level === 3 && card.type === 'Spell') return 'dread-terrify'
  return typeof card.name === 'string' && ['voce del terrore', 'voice of dread'].includes(fold(card.name)) && typeof card.domain === 'string' && ['dread', 'terrore'].includes(fold(card.domain)) && card.level === 1 && card.type === 'Spell' ? 'dread-voice-of-terror' : undefined
}
export const DOMAIN_MECHANIC_INFO = {
  ...DREAD_ADVANCED_INFO,
  'dread-chains': {
    name: 'Catene della Sofferenza',
    activate: t('Dalla carta scegli un avversario dello scontro entro Ravvicinata: 2 Stress per Incatenarlo temporaneamente, senza Tiro Incantesimo. Una sola creatura per possessore, anche con più copie della carta; un nuovo lancio sostituisce soltanto le tue Catene guidate. Gli altri tipi di creature restano assistiti al tavolo.'),
    detail: t('Incatenato riduce di uno i PF che il bersaglio del suo attacco deve segnare; non impone Trattenuto. Nel danno guidato ai PG la riduzione segue la fonte effettiva, una sola volta anche con più cause. La durata temporanea si risolve col GM; puoi terminare le tue Catene senza costi. Nessun limite per riposo o premio di Dualità.'),
  },
  'dread-unnatural-flesh': {
    name: 'Carni Innaturali',
    activate: t('Le soglie riceveranno lo Stress segnato quando la carta è in dotazione: verifica che il bonus non sia già incluso a mano nei valori base. Dopo un tiro con Paura il pannello dadi offrirà il recupero Armatura per 2 Speranze.'),
    detail: t('Soglie: bonus pari allo Stress segnato solo in dotazione, senza modificare i valori base. Recupero Armatura dal risultato con Paura nel pannello dadi; nessun limite per riposo aggiuntivo. La carta in riserva non concede questi effetti.'),
  },
  'dread-cruel-strike': {
    name: 'Colpo Crudele',
    activate: t('Dopo il danno di un attacco, il pannello dadi offrirà una conferma dei PF subiti dal bersaglio. Pagherai 1 Speranza per ridurre la Paura del GM di 1, senza ripetere il danno. Nessun costo automatico al solo tiro per colpire.'),
    detail: t('Dal pannello dadi, dopo il danno: conferma i PF realmente subiti da ciascun bersaglio del tuo attacco. Costo e riduzione della Paura si risolvono insieme, una sola volta per bersaglio. Richiede la carta in dotazione; nessun limite per riposo aggiuntivo.'),
  },
  'dread-voice-of-terror': {
    name: 'Voce del Terrore',
    activate: t('Prima del Tiro Incantesimo, seleziona Voce del Terrore e il bersaglio visibile nel pannello dadi. Sul successo, il comando dedicato applica insieme 1 Stress e Trattenuto temporaneo, una sola volta per questo tiro. L’attivazione è gratuita.'),
    detail: t('Richiede la carta in dotazione e il successo di Voce del Terrore contro un avversario visibile. Lo Stress e la causa temporanea di Trattenuto si risolvono insieme; il GM decide quando termina la condizione. Nessun limite per riposo aggiuntivo.'),
  },
  'dread-shared-trauma': {
    name: 'Trauma Condiviso',
    activate: t('Dalla carta scegli due PG distinti del gruppo e conferma che siano entrambi consenzienti e in Mischia con te. I PF subiti dal donatore, la cura e l’utilizzo per riposo si risolvono insieme, senza tiro o altri costi. Gli usi generici segnati su tutte le copie di Trauma Condiviso passano al contatore comune e rimangono consumati. Le vecchie annotazioni d’uso vengono rimosse; le altre copie conservano limiti e costi configurati. Il comando supporta il trasferimento tra PG.'),
    detail: t('Un utilizzo per riposo del possessore, condiviso fra tutte le copie della carta. Metterla in riserva o disattivare gli automatismi non ricarica l’utilizzo. Il donatore può segnare l’ultimo PF; il destinatario privo di sensi si risveglia con la cura. NPC e avversari restano da gestire manualmente.'),
  },
  'dread-terrify': {
    name: 'Terrorizzare',
    activate: t('Prima del Tiro Incantesimo, seleziona Terrorizzare e conferma un bersaglio entro Ravvicinata. Sul successo, il comando dedicato risolve 1d4 Stress e permette di confermare la spinta di una categoria lontano da te. Con Paura aggiunge anche Vulnerabile temporaneo. L’attivazione è gratuita.'),
    detail: t('Richiede la carta in dotazione e il successo di Terrorizzare contro il bersaglio fissato entro Ravvicinata. La spinta resta una conferma del GM; il GM decide quando termina la causa temporanea di Vulnerabile. Nessun limite per riposo aggiuntivo.'),
  },
} satisfies Record<NonNullable<PcDomainCard['mechanic']>, { name: string; activate: string; detail: string }>
export function activeDomainMechanic(pc: Pick<PC, 'domainCards'>, mechanic: NonNullable<PcDomainCard['mechanic']>): PcDomainCard | undefined {
  return pc.domainCards.find((d) => d.inLoadout && !d.permanentVault && !d.usage && safeDomainMechanic(d.card, d.mechanic) === mechanic)
}
export function unnaturalFleshBonus(pc: PC): number {
  if (!activeDomainMechanic(pc, 'dread-unnatural-flesh') || !Number.isSafeInteger(pc.stressMarked) || !Number.isSafeInteger(pc.stressMax)) return 0
  return Math.max(0, Math.min(pc.stressMarked, pc.stressMax))
}
