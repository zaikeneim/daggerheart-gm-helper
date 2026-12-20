import type { BuiltinClassId } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Spunti originali per la creazione del personaggio, non testi delle guide ufficiali.
 * Metodo e fonti: docs/background-questions.md. Nessuno spunto assegna capacità o bonus.
 */
export const BACKGROUND_CLASS_QUESTIONS: Record<BuiltinClassId, string[]> = {
  bard: [
    t('Quale esibizione ti ha fatto capire che volevi vivere della tua arte?'),
    t('Quale storia vorresti raccontare attraverso una tua creazione?'),
    t('Quale incontro ha cambiato il tuo modo di rivolgerti al pubblico?'),
    t('Quale parte di te riesci a esprimere soltanto quando ti esibisci?'),
  ],
  druid: [
    t('Quale incontro con il mondo naturale ha segnato la tua vocazione?'),
    t('Quale cambiamento del tuo luogo d’origine vorresti comprendere?'),
    t('Quale abitudine hai imparato osservando una creatura selvatica?'),
    t('Quale confine tra natura e comunità trovi difficile rispettare?'),
  ],
  guardian: [
    t('Come hai deciso che cosa merita la tua protezione?'),
    t('Quale incontro ha cambiato la tua idea di coraggio?'),
    t('Quale responsabilità scegli di portare anche lontano da casa?'),
    t('Quando hai capito che proteggere qualcuno può significare lasciarlo scegliere?'),
  ],
  ranger: [
    t('Quale paesaggio ti ha insegnato a osservare prima di agire?'),
    t('Quale traccia del passato vorresti riuscire a seguire?'),
    t('Come hai imparato a distinguere una minaccia da una presenza innocua?'),
    t('Quale incontro lungo un viaggio ha cambiato la tua meta?'),
  ],
  rogue: [
    t('Quale occasione ti ha insegnato il valore della discrezione?'),
    t('Quale regola personale guida il modo in cui usi la tua astuzia?'),
    t('Quale dettaglio di un luogo noti prima degli altri, e da dove viene questa abitudine?'),
    t('Come decidi chi può conoscere i tuoi veri progetti?'),
  ],
  seraph: [
    t('Quale esperienza ha dato forma alla tua devozione?'),
    t('Quale gesto quotidiano esprime ciò in cui credi?'),
    t('Quale incontro ti ha fatto ripensare al significato di un giuramento?'),
    t('Quale domanda vorresti rivolgere alla fonte della tua fede?'),
  ],
  sorcerer: [
    t('Quale sensazione associ al primo ricordo del tuo potere?'),
    t('Come vorresti che gli altri comprendessero il tuo rapporto con la magia?'),
    t('Quale esperienza ti ha insegnato a riconoscere i tuoi limiti?'),
    t('Quale aspetto del tuo dono vorresti esplorare prima di giudicarlo?'),
  ],
  warrior: [
    t('Quale scelta ti ha portato a dedicarti all’arte del combattimento?'),
    t('Quale lezione del tuo addestramento metti in pratica anche nella vita quotidiana?'),
    t('Come è cambiata nel tempo la tua idea di vittoria?'),
    t('Quale confronto preferiresti risolvere senza ricorrere alle armi?'),
  ],
  wizard: [
    t('Quale curiosità ti ha spinto a iniziare lo studio della magia?'),
    t('Quale metodo di studio ti rappresenta meglio?'),
    t('Quale scoperta ti ha fatto cambiare una convinzione?'),
    t('Quale sapere vorresti condividere, e con chi?'),
  ],
  assassin: [
    t('Quale scelta ti ha condotto verso un mestiere che richiede tanta precisione?'),
    t('Come stabilisci i limiti degli incarichi che puoi accettare?'),
    t('Quale dettaglio della tua preparazione racconta qualcosa del tuo passato?'),
    t('Quale persona vorresti riuscisse a vederti oltre il tuo mestiere?'),
  ],
  brawler: [
    t('Quale esperienza ha dato forma al tuo stile di lotta?'),
    t('Che cosa vorresti comunicare attraverso il modo in cui combatti?'),
    t('Quale limite personale hai imparato a riconoscere durante l’allenamento?'),
    t('Quale lezione porteresti con te anche se smettessi di lottare?'),
  ],
  warlock: [
    t('Quale desiderio ha orientato il tuo rapporto con il patrono?'),
    t('Quale parte di te vuoi preservare nel rapporto con il tuo potere?'),
    t('Come è cambiato il significato delle tue promesse da quando hai stretto il patto?'),
    t('Quale dubbio sul tuo cammino vorresti chiarire prima di fare un’altra promessa?'),
  ],
  witch: [
    t('Quale pratica ha dato inizio al tuo rapporto con la magia?'),
    t('Quale oggetto quotidiano racconta la tua tradizione?'),
    t('Quale incontro ha cambiato il modo in cui interpreti i segni?'),
    t('Quale parte del tuo sapere vorresti tramandare, e a chi?'),
  ],
}

export const BACKGROUND_PERSONAL_QUESTIONS = [
  t('Quale ricordo collega la tua origine, {origine}, alla persona che sei oggi?'),
  t('Quale usanza legata alla tua origine, {origine}, hai scelto di custodire o reinterpretare?'),
  t('Quale valore della comunità {comunita} senti ancora tuo?'),
  t('Quale cambiamento vorresti portare nella comunità {comunita}?'),
  t('Quale episodio ha dato origine all’esperienza «{esperienza}»?'),
  t('Quale persona associa il tuo nome all’esperienza «{esperienza}», e perché?'),
  t('Quale scelta personale si nasconde dietro questo aggancio: «{aggancio}»?'),
  t('Quale conseguenza di «{aggancio}» vorresti affrontare durante il viaggio?'),
  t('Quale ricordo di casa ti aiuta quando devi scegliere una nuova strada?'),
  t('Quale desiderio vorresti comprendere meglio attraverso il viaggio?'),
  t('Quale persona potrebbe raccontare un lato inatteso del tuo passato?'),
  t('Quale promessa vorresti fare alla persona che diventerai?'),
]
