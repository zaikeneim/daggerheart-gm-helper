import type { ClassId, Combat, PC, PcCosts, PcEffect, PcResource, TraitKey } from '../types.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { companionHopeBonus } from './companion.ts'
import { pcStats } from './equipment.ts'
import { spendPcCosts, withEffects } from './effects.ts'
import { rollDie, type Rng } from './dice.ts'
import { MAX_HOPE } from './constants.ts'
import { withAdversaryEffect } from './adversaryEffects.ts'
import { hasAncestryFeature } from './heritage.ts'
import { canonicalHopeFearName } from './hopeFearNames.ts'
import { cursedActionProblem } from './pcAction.ts'
import { EMBER_BLAZE, endEyeOfStorm, EYE_OF_STORM } from './hfHeritage.ts'
import { t } from '../i18n/i18n.ts'

type Mode = 'hp' | 'stress' | 'hope' | 'armor' | 'attack' | 'dodge' | 'rites' | 'calm' | 'regenerate' | 'protect' | 'channel' | 'channelEnd' | 'aura' | 'flight' | 'carry' | 'vanish' | 'infuse' | 'absorb' | 'transcend' | 'vulnerable' | 'distract' | 'move' | 'transfer' | 'blaze' | 'eye' | 'brave'
export interface CorePower {
  id: string; name: string; classId?: ClassId; subclass?: string; stage?: 'specialization' | 'mastery'; primary?: boolean
  ancestry?: { name: string; feature: 0 | 1 }; community?: string; amount?: number
  mode: Mode; costs?: PcCosts; counter?: string; refresh?: PcResource['refresh']; target?: 'one' | 'party' | 'enemy'; includeSelf?: boolean; hint: string
}
/** Dati meccanici e istruzioni originali, non trascrizioni dei privilegi del manuale. */
export const CORE_POWERS: CorePower[] = [
  { id: 'hf-assassin-hope', name: t('Determinazione Letale'), classId: 'assassin', primary: true, mode: 'stress', costs: { hope: 3 }, hint: t('Libera 2 Stress pagando 3 Speranze; nessuna risorsa spesa se il costo non è disponibile.') },
  { id: 'hf-brawler-hope', name: t('Pronto alla Lotta'), classId: 'brawler', primary: true, mode: 'vulnerable', costs: { hope: 3 }, target: 'enemy', hint: t('Conferma l’intimidazione di un avversario Ravvicinato: diventa temporaneamente Vulnerabile. La nuova fonte non cancella condizioni già presenti.') },
  { id: 'hf-beyond-limit', name: t('Oltre il Limite'), classId: 'brawler', subclass: 'Artista Marziale', stage: 'mastery', mode: 'rites', amount: 1, counter: 'hf-beyond-limit', refresh: 'rest', hint: t('Conferma un’impresa atletica straordinaria senza tiro: +1 Speranza e libera 1 Stress, una volta per riposo.') },
  { id: 'hf-gnome-step', name: t('Passo Sfuggente'), ancestry: { name: 'Gnomo', feature: 1 }, mode: 'move', counter: 'hf-gnome-step', refresh: 'scene', hint: t('Conferma una destinazione visibile entro Lontana. Registra l’uso per scena, poi sposta il personaggio al tavolo o nel Teatro della mente; nessuna distanza viene presunta.') },
  { id: 'hf-aether-wings', name: t('Ali Celestiali · volo'), ancestry: { name: 'Aetheris', feature: 1 }, mode: 'flight', hint: t('Attiva o termina il volo. L’alternativa Speranza/Armatura ha un proprio limite per scena e va confermata sul danno, non con questo comando.') },
  { id: 'hf-tide-heal', name: t('Sorgente Vitale'), ancestry: { name: 'Stirpe della Marea', feature: 1 }, mode: 'hp', amount: 1, costs: { stress: 1 }, counter: 'hf-tide-heal', refresh: 'rest', target: 'one', hint: t('Conferma acqua disponibile e te stesso o un alleato Prossimo: 1 Stress del proprietario per liberare 1 PF al destinatario, una volta per riposo.') },
  { id: 'hf-sky-gust', name: t('Forza della Burrasca'), ancestry: { name: 'Stirpe del Cielo', feature: 0 }, mode: 'move', costs: { stress: 1 }, target: 'one', hint: t('Conferma te stesso o un alleato trasportato fino a Remota. Registra il costo, poi scegli la destinazione al tavolo o nel Teatro della mente. Il controllo della caduta è sempre disponibile.') },
  { id: 'hf-ember-blaze', name: t('Avvampare'), ancestry: { name: 'Stirpe della Brace', feature: 1 }, mode: 'blaze', costs: { stress: 1 }, hint: t('L’arma primaria arde fino alla fine della scena: luce intensa e +1d6 ai danni degli attacchi con quell’arma.') },
  { id: 'hf-sky-eye', name: t('Occhio del Ciclone'), ancestry: { name: 'Stirpe del Cielo', feature: 1 }, mode: 'eye', costs: { hope: 2 }, target: 'one', hint: t('Tu o un alleato in Mischia: +1 Evasione finché chi attiva non subisce un danno Grave o non usa di nuovo il privilegio.') },
  { id: 'hf-brave-expression', name: t('Espressione Coraggiosa'), community: 'Marziale', mode: 'brave', costs: { hope: 1 }, counter: 'hf-brave', refresh: 'session', hint: t('Subito dopo uno Stress che eri costretto a segnare: paga 1 Speranza al suo posto e libera quello Stress. Non vale per lo Stress pagato come costo volontario.') },
  { id: 'hf-rustic-transfer', name: t('Coesa'), community: 'Rustica', mode: 'transfer', counter: 'hf-rustic-transfer', refresh: 'longRest', target: 'one', hint: t('Conferma un altro alleato Lontano: trasferisci la Speranza scelta dalla tua riserva alla sua, una volta per riposo lungo. Il destinatario deve poterla ricevere tutta.') },
  { id: 'bard-hope', name: t('Sceneggiata'), classId: 'bard', primary: true, mode: 'distract', costs: { hope: 3 }, target: 'enemy', hint: t('Conferma un avversario Ravvicinato: Difficoltà effettiva −2 finché il GM termina la distrazione. Fonti distinte non moltiplicano la penalità di Distratto.') },
  { id: 'guardian-hope', name: t('Baluardo in Prima Linea'), classId: 'guardian', primary: true, mode: 'armor', costs: { hope: 3 }, hint: t('Libera 2 Caselle Armatura del personaggio.') },
  { id: 'warrior-hope', name: t('Nessuna Tregua'), classId: 'warrior', primary: true, mode: 'attack', costs: { hope: 3 }, hint: t('+1 ai tiri attacco fino al prossimo riposo; non cumulabile con sé stesso.') },
  { id: 'rogue-hope', name: t('Schivata del Fuorilegge'), classId: 'rogue', primary: true, mode: 'dodge', costs: { hope: 3 }, hint: t('+2 Evasione, fino al prossimo attacco che colpisce o al riposo. Conferma l’attacco subito nel pannello della capacità.') },
  { id: 'brave-rites', name: t('Riti di Battaglia'), classId: 'warrior', subclass: 'Chiamata del Coraggio', mode: 'rites', counter: 'rites', refresh: 'longRest', hint: t('Prima di un pericolo eccezionale, conferma i preparativi: −2 Stress e +2 Speranza.') },
  { id: 'bard-speech', name: t('Discorso Ispiratore'), classId: 'bard', subclass: 'Oratore', mode: 'stress', counter: 'speech', refresh: 'longRest', target: 'party', hint: t('Scegli gli alleati entro distanza Lontana: ciascuno libera 2 Stress.') },
  { id: 'song-heal', name: t('Canzone Popolare'), classId: 'bard', subclass: 'Trovatore', mode: 'hp', counter: 'song-heal', refresh: 'longRest', target: 'party', includeSelf: true, hint: t('Tu e gli alleati scelti entro distanza Ravvicinata recuperate 1 PF. Ogni canzone ha i propri usi.') },
  { id: 'song-hope', name: t('Ballata'), classId: 'bard', subclass: 'Trovatore', mode: 'hope', counter: 'song-hope', refresh: 'longRest', target: 'party', includeSelf: true, hint: t('Tu e gli alleati scelti entro distanza Ravvicinata ottenete 1 Speranza.') },
  { id: 'song-vulnerable', name: t('Canto Epico'), classId: 'bard', subclass: 'Trovatore', mode: 'vulnerable', counter: 'song-vulnerable', refresh: 'longRest', target: 'enemy', hint: t('Un avversario entro distanza Ravvicinata diventa temporaneamente Vulnerabile. Il GM decide la fine della condizione.') },
  { id: 'touch-hp', name: t('Tocco Ristoratore · PF'), classId: 'seraph', subclass: 'Emissario Divino', mode: 'hp', counter: 'touch', refresh: 'longRest', target: 'one', hint: t('Con contatto, una creatura recupera 2 PF. Le due versioni condividono gli usi.') },
  { id: 'touch-stress', name: t('Tocco Ristoratore · Stress'), classId: 'seraph', subclass: 'Emissario Divino', mode: 'stress', counter: 'touch', refresh: 'longRest', target: 'one', hint: t('Con contatto, una creatura libera 2 Stress. Le due versioni condividono gli usi.') },
  { id: 'wings', name: t('Ali di Luce · volo'), classId: 'seraph', subclass: 'Sentinella Alata', mode: 'flight', hint: t('Attiva o termina il tuo volo; nessun costo per le sole ali.') },
  { id: 'wings-carry', name: t('Ali di Luce · trasporto'), classId: 'seraph', subclass: 'Sentinella Alata', mode: 'carry', costs: { stress: 1 }, hint: t('Mentre voli, conferma una creatura consenziente e di taglia adatta; il costo è tuo.') },
  { id: 'druid-calm', name: t('Illuminazione della Natura'), classId: 'druid', subclass: 'Custode del Rinnovamento', mode: 'calm', counter: 'calm', refresh: 'longRest', target: 'party', includeSelf: true, hint: t('Dopo qualche minuto di quiete, distribuisci un recupero totale di Stress pari al tuo Istinto, fra te e alleati Ravvicinati.') },
  { id: 'druid-regenerate', name: t('Rigenerazione'), classId: 'druid', subclass: 'Custode del Rinnovamento', mode: 'regenerate', costs: { hope: 3 }, target: 'one', hint: t('Una creatura recupera 1d4 PF. Contatto alla base; distanza Prossima dalla Specializzazione.') },
  { id: 'druid-protect', name: t('Protezione del Guardiano'), classId: 'druid', subclass: 'Custode del Rinnovamento', stage: 'specialization', mode: 'protect', counter: 'protection', refresh: 'longRest', costs: { hope: 2 }, target: 'party', hint: t('Tira un d4 per il numero massimo di alleati Ravvicinati, poi sceglili: ciascuno recupera 2 PF.') },
  ...(['fire', 'earth', 'water', 'air'] as const).map((element) => ({ id: `channel-${element}`, name: t('Incarnazione Elementale · {v}', { v: ({ fire: t('Fuoco'), earth: t('Terra'), water: t('Acqua'), air: t('Aria') })[element] }), classId: 'druid' as const, subclass: 'Custode degli Elementi', mode: 'channel' as const, costs: { stress: 1 }, hint: t('Incanala fino a un danno Grave o al riposo. Sostituisce l’elemento precedente e termina la sua aura.') })),
  { id: 'channel-end', name: t('Termina Incanalamento'), classId: 'druid', subclass: 'Custode degli Elementi', mode: 'channelEnd', hint: t('Conferma la fine dell’elemento e della sua aura; non cancella altri effetti.') },
  { id: 'element-aura', name: t('Aura Elementale'), classId: 'druid', subclass: 'Custode degli Elementi', stage: 'specialization', mode: 'aura', counter: 'aura', refresh: 'rest', target: 'party', hint: t('Richiede Incanalamento. Per Terra, scegli gli alleati Ravvicinati che ricevono +1 Forza. Per altri elementi, gli inneschi si confermano quando avvengono.') },
  { id: 'vanish', name: t('Svanire'), classId: 'rogue', subclass: 'Ombra Notturna', stage: 'mastery', mode: 'vanish', costs: { stress: 1 }, hint: t('Ammantato fino a un tiro con Paura o al riposo, anche attaccando. Elimina le fonti di Trattenuto sulla scheda, non una maledizione di trasformazione.') },
  { id: 'infuse', name: t('Infusione Arcana · 2 Speranze'), classId: 'sorcerer', subclass: 'Potere Primordiale', stage: 'mastery', mode: 'infuse', costs: { hope: 2 }, hint: t('Diventi Infuso fino al riposo lungo o alla spesa su un attacco magico riuscito.') },
  { id: 'absorb', name: t('Infusione Arcana · danno magico'), classId: 'sorcerer', subclass: 'Potere Primordiale', stage: 'mastery', mode: 'absorb', hint: t('Conferma di avere subito un danno magico: ottieni Infusione, senza pagare Speranza.') },
  { id: 'transcend', name: t('Trascendenza'), classId: 'sorcerer', subclass: 'Potere Elementale', stage: 'mastery', mode: 'transcend', counter: 'transcend', refresh: 'longRest', hint: t('Scegli due benefici diversi fino al prossimo riposo. Il tratto, se scelto, richiede una scelta esplicita.') },
]
export interface CorePowerRequest { /** Speranze pagate dalla riserva dell'alleato potente, già verificata dallo store */ allyHope?: number; allyFar?: boolean; powerId: string; targets?: string[]; enemyId?: string; confirmed: boolean; value?: number; allocation?: Record<string, number>; benefits?: ('severe' | 'trait' | 'proficiency' | 'evasion')[]; trait?: TraitKey }
export function availableCorePowers(pc: PC) {
  const stages = ['foundation', 'specialization', 'mastery']
  return CORE_POWERS.filter((p) => (p.classId ? hasClass(pc, p.classId) && (!p.primary || pc.classId === p.classId) && (!p.subclass || subclassOf(pc, p.classId) === p.subclass) && (!p.stage || stages.indexOf(classStage(pc, p.classId)) >= stages.indexOf(p.stage)) : p.ancestry ? hasAncestryFeature(pc, p.ancestry.name, p.ancestry.feature) : !!p.community && pc.heritage?.community.mode !== 'custom' && canonicalHopeFearName(pc.community, 'community') === p.community))
}
export function powerUseMax(pc: PC, power: CorePower) {
  return power.counter?.startsWith('song-') && classStage(pc, 'bard') === 'mastery' ? 2 : power.counter === 'touch' && classStage(pc, 'seraph') !== 'foundation' ? 2 : 1
}
export function powerUses(pc: PC, power: CorePower) {
  if (!power.counter) return Infinity
  const old = pc.resources?.find((r) => r.id === `core:power:${power.counter}`)
  return Math.max(0, powerUseMax(pc, power) - (old ? old.max - old.current : 0))
}
/** Gli alleati non perdono l'aura solo perché riposano: dipende dall'Incanalamento del proprietario. */
export function reconcileElementAuras(pcs: PC[]): PC[] {
  return pcs.map((p) => {
    const effects = (p.effects ?? []).filter((e) => !e.id.startsWith('core:earth-aura:'))
    for (const owner of pcs) if (owner.id !== p.id && subclassOf(owner, 'druid') === 'Custode degli Elementi' && classStage(owner, 'druid') !== 'foundation' && owner.classState?.channel?.element === 'earth' && owner.classState.channel.aura && owner.classState.channel.allies?.includes(p.id)) effects.push({ id: `core:earth-aura:${owner.id}`, name: t('Aura di Terra'), source: owner.name, expires: 'manual', conditions: [], modifiers: { traits: { strength: 1 } } })
    return p.effects || effects.length ? { ...p, effects } : p
  })
}
export function corePower(pcs: PC[], id: string, request: CorePowerRequest, rng: Rng = Math.random, combat?: Combat | null): { pcs?: PC[]; combat?: Combat; problem?: string; note?: string } {
  const owner = pcs.find((p) => p.id === id)
  const power = owner && availableCorePowers(owner).find((p) => p.id === request.powerId)
  const fail = (problem: string) => ({ problem })
  if (!owner || !power) return fail(t('Privilegio non disponibile per questo personaggio.'))
  const ending = power.mode === 'channelEnd' || (power.mode === 'flight' && owner.classState?.flying)
  if ((owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) && !ending) return fail(t('Il personaggio non è in condizioni di attivare questo privilegio.'))
  const blocked = cursedActionProblem(owner)
  if (blocked && !ending) return fail(blocked)
  if (!request.confirmed) return fail(t('Conferma presupposti narrativi, portata e momento del privilegio.'))
  const chosen = [...new Set(request.targets ?? [])]
  if (chosen.length !== (request.targets?.length ?? 0) || chosen.some((key) => !pcs.some((p) => p.id === key && !p.dead))) return fail(t('Destinatari non validi: nessun costo pagato.'))
  if (power.target === 'one' && chosen.length !== 1) return fail(t('Scegli esattamente un destinatario.'))
  if (power.target === 'party' && chosen.includes(id) && !power.includeSelf) return fail(t('Questo beneficio riguarda gli alleati, non chi lo attiva.'))
  if (power.target === 'party' && !power.includeSelf && power.mode !== 'aura' && chosen.length < 1) return fail(t('Scegli almeno un alleato disponibile.'))
  const targetIds = power.includeSelf ? [...new Set([id, ...chosen])] : power.target ? chosen : [id]
  const enemy = combat?.adversaries.find((a) => a.id === request.enemyId && !a.defeated)
  if (power.target === 'enemy' && !enemy) return fail(t('Scegli un avversario disponibile nello scontro.'))
  if (power.mode === 'aura' && !owner.classState?.channel) return fail(t('Devi prima Incanalare un elemento.'))
  if (power.mode === 'carry' && !owner.classState?.flying) return fail(t('Devi essere in volo con le Ali di Luce.'))
  if (power.mode === 'blaze' && !owner.primaryWeapon) return fail(t('Avvampare richiede un’arma primaria equipaggiata.'))
  if (power.mode === 'brave' && !(owner.stressMarked >= 1)) return fail(t('Nessuno Stress appena segnato da sostituire con la Speranza.'))
  if ((power.mode === 'infuse' || power.mode === 'absorb') && owner.classState?.infused) return fail(t('Sei già Infuso.'))
  if (power.mode === 'protect' && (!Number.isInteger(request.value) || request.value! < 1 || request.value! > 4 || chosen.length < 1 || chosen.length > request.value!)) return fail(t('Protezione: inserisci il d4 (1–4) e scegli al massimo quel numero di alleati.'))
  const allocation = request.allocation ?? {}
  if (power.mode === 'calm' && (Object.entries(allocation).some(([key, n]) => !targetIds.includes(key) || !Number.isSafeInteger(n) || n < 0) || Object.values(allocation).reduce((a, b) => a + b, 0) > Math.max(0, pcStats(owner).traits.instinct))) return fail(t('Il recupero totale di Stress non può superare Istinto e richiede destinatari scelti.'))
  if (power.mode === 'transcend' && (request.benefits?.length !== 2 || new Set(request.benefits).size !== 2 || request.benefits.some((b) => !['severe', 'trait', 'proficiency', 'evasion'].includes(b)) || (request.benefits.includes('trait') && !['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'].includes(request.trait ?? '')))) return fail(t('Trascendenza richiede due benefici diversi e, se pertinente, un tratto.'))
  if (power.mode === 'regenerate' && request.value !== undefined && (!Number.isInteger(request.value) || request.value < 1 || request.value > 4)) return fail(t('Inserisci un valore d4 valido.'))
  if (power.mode === 'transfer') {
    const target = pcs.find((p) => p.id === chosen[0])
    if (!target || target.id === id || !Number.isSafeInteger(request.value) || request.value! < 1 || request.value! > owner.hope || request.value! + target.hope > Math.max(0, MAX_HOPE - target.scars) + companionHopeBonus(target)) return fail(t('Scegli un altro alleato e una quantità di Speranza disponibile che possa ricevere interamente.'))
  }
  const ally = request.allyHope ?? 0, ownHope = (power.costs?.hope ?? 0) - ally
  if (!Number.isSafeInteger(ally) || ally < 0 || ownHope < 0 || (ally && power.mode === 'transfer')) return fail(t('Il contributo dell’alleato non può superare la Speranza richiesta dal privilegio.'))
  const max = powerUseMax(owner, power), uses = powerUses(owner, power)
  if (uses < 1) return fail(t('Utilizzi esauriti: attendi la ricarica prevista.'))
  const counterId = `core:power:${power.counter}`
  const resources = power.counter ? [...(owner.resources ?? []).filter((r) => r.id !== counterId), { id: counterId, name: power.counter === 'touch' ? t('Tocco Ristoratore') : power.name, source: power.id.startsWith('hf-') ? 'Privilegio Hope & Fear' : 'Privilegio core', max, current: uses, refresh: power.refresh ?? 'manual' }] : owner.resources
  const paid = spendPcCosts({ ...owner, resources }, { ...power.costs, ...(ally ? { hope: ownHope } : {}), ...(power.mode === 'transfer' ? { hope: request.value! } : {}), ...(power.counter ? { resources: { [counterId]: 1 } } : {}) }, pcStats(owner).armorScore)
  if (!paid.pc) return fail(paid.problem)
  let next = paid.pc
  const editState = (state: Partial<NonNullable<PC['classState']>>) => { next = { ...next, classState: { ...next.classState, ...state } } }
  const effect = (modifiers: PcEffect['modifiers'], expires: PcEffect['expires']) => { next = withEffects(next, [{ id: `core:power:${power.id}:${id}`, name: power.name, source: owner.name, expires, conditions: [], modifiers }]) }
  if (power.mode === 'attack') effect({ attack: 1 }, 'shortRest')
  if (power.mode === 'dodge') effect({ evasion: 2 }, 'hit')
  if (power.mode === 'armor') next = { ...next, armorMarked: Math.max(0, next.armorMarked - 2) }
  if (power.mode === 'blaze') next = withEffects(next, [{ id: `${EMBER_BLAZE}${encodeURIComponent(owner.primaryWeapon!.id)}`, name: t('Avvampare · {name} +1d6', { name: owner.primaryWeapon!.name }), source: owner.name, expires: 'scene', conditions: [] }])
  if (power.mode === 'brave') next = { ...next, stressMarked: next.stressMarked - 1 }
  if (power.mode === 'rites') next = { ...next, stressMarked: Math.max(0, next.stressMarked - (power.amount ?? 2)), hope: Math.min(Math.max(0, MAX_HOPE - next.scars) + companionHopeBonus(next), next.hope + (power.amount ?? 2)) }
  if (power.mode === 'channel') editState({ channel: { element: power.id.replace('channel-', '') as 'fire' | 'earth' | 'water' | 'air' } })
  if (power.mode === 'channelEnd') editState({ channel: null })
  if (power.mode === 'aura') editState({ channel: { ...next.classState!.channel!, aura: true, allies: chosen } })
  if (power.mode === 'flight') editState({ flying: !owner.classState?.flying })
  if (power.mode === 'infuse' || power.mode === 'absorb') editState({ infused: true })
  if (power.mode === 'vanish') {
    editState({ vanished: true, cloaked: true })
    next = { ...next, conditions: next.conditions.filter((c) => c !== 'restrained'), effects: next.effects?.map((e) => ({ ...e, conditions: e.conditions.filter((c) => c !== 'restrained') })) }
  }
  if (power.mode === 'transcend') effect({ ...(request.benefits!.includes('severe') ? { severe: 4 } : {}), ...(request.benefits!.includes('evasion') ? { evasion: 2 } : {}), ...(request.benefits!.includes('proficiency') ? { proficiency: 1 } : {}), ...(request.benefits!.includes('trait') ? { traits: { [request.trait!]: 1 } } : {}) }, 'shortRest')
  const healing = power.mode === 'regenerate' ? request.value ?? rollDie(4, rng) : power.amount ?? (power.mode === 'hp' && power.counter?.startsWith('song-') ? 1 : 2)
  // Occhio del Ciclone: un nuovo uso sposta il beneficio, non lo somma
  const base = power.mode === 'eye' ? endEyeOfStorm(pcs.map((p) => p.id === id ? next : p), id) : pcs.map((p) => p.id === id ? next : p)
  const updated = base.map((p) => {
    let target = p
    if (!targetIds.includes(p.id)) return target
    if (power.mode === 'hp' || power.mode === 'regenerate' || power.mode === 'protect') target = { ...target, hpMarked: Math.max(0, target.hpMarked - healing), ...(healing > 0 && target.hpMarked > 0 ? { unconscious: false } : {}) }
    if (power.mode === 'stress' || power.mode === 'calm') target = { ...target, stressMarked: Math.max(0, target.stressMarked - (power.mode === 'calm' ? allocation[p.id] ?? 0 : 2)) }
    if (power.mode === 'hope') target = { ...target, hope: Math.min(Math.max(0, MAX_HOPE - target.scars) + companionHopeBonus(target), target.hope + 1) }
    if (power.mode === 'transfer') target = { ...target, hope: target.hope + request.value! }
    if (power.mode === 'eye') target = withEffects(target, [{ id: `${EYE_OF_STORM}${encodeURIComponent(id)}`, name: t('Occhio del Ciclone · {name}', { name: owner.name }), source: owner.name, expires: 'manual', conditions: [], modifiers: { evasion: 1 } }])
    return target
  })
  const nextCombat = (power.mode === 'vulnerable' || power.mode === 'distract') && enemy && combat ? { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? withAdversaryEffect(a, { id: `core:${power.mode === 'distract' ? 'distraction' : power.id.startsWith('hf-') ? power.id : 'song-vulnerable'}:${owner.id}`, name: power.name, source: owner.name, conditions: power.mode === 'vulnerable' ? ['vulnerable'] : [], ...(power.mode === 'distract' ? { distracted: true } : {}) }) : a) } : undefined
  return { pcs: reconcileElementAuras(updated), ...(nextCombat ? { combat: nextCombat } : {}), note: t('{name}: {name2}{v}{mode} (presupposti confermati dal GM)', { name: owner.name, name2: power.name, v: targetIds.length && power.target !== 'enemy' ? ` → ${updated.filter((p) => targetIds.includes(p.id)).map((p) => p.name).join(', ')}` : enemy ? ` → ${enemy.label}` : '', mode: power.mode === 'regenerate' ? `, d4 = ${healing}` : power.mode === 'transfer' ? t(', {value} Speranze trasferite, sottratte al proprietario', { value: request.value }) : '' }) }
}
