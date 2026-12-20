import type { AdversaryInstance, AdversaryTemplate, Armor, Combat, InventoryItem, PC, Weapon } from '../types.ts'
import { spendPcCosts } from './effects.ts'
import { parseDice } from './dice.ts'
import { syncStage } from './stage.ts'
import { t } from '../i18n/i18n.ts'

export { cursedActionProblem } from './pcAction.ts'

export type DroppedEquipment = Pick<PC, 'primaryWeapon' | 'secondaryWeapon' | 'armor' | 'armorMarked' | 'inventoryWeapons' | 'items' | 'gold'> & { location: string }
export type WeredragonCurseRequest =
  | { kind: 'petrify'; pcId: string; choice: 'hope' | 'curse'; reactionFailed: true; confirmed: boolean; location: string }
  | { kind: 'weredrake'; pcId: string; choice: 'stress' | 'curse'; reactionFailed: true; confirmed: boolean; location: string; template?: AdversaryTemplate; adversaryId?: string }
  | { kind: 'cure'; pcIds: string[]; method: 'sword' | 'zoetrope' | 'magic'; confirmed: boolean; rangeConfirmed: boolean; sourceConfirmed: boolean }
  | { kind: 'recover'; pcId: string; confirmed: boolean; atLocation: true }
export interface WeredragonCurseResult { pcs?: PC[]; combat?: Combat | null; note?: string; problem?: string }

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.length <= 500
const integer = (v: unknown, minimum = 0): v is number => Number.isSafeInteger(v) && (v as number) >= minimum
const source = (v: unknown) => v === 'custom' || v === 'import'
const tier = (v: unknown) => integer(v, 1) && v <= 4
const expression = (v: unknown) => {
  if (typeof v !== 'string' || !v.trim() || v.length > 120) return false
  const parsed = parseDice(v)
  return !!parsed && Number.isSafeInteger(parsed.modifier) && parsed.dice.every((die) => Math.abs(die.count) <= 100 && die.sides <= 1000)
}
function weapon(v: unknown): v is Weapon {
  return record(v) && text(v.id) && text(v.name) && ['primary', 'secondary'].includes(String(v.category)) && tier(v.tier)
    && text(v.trait) && text(v.range) && expression(v.damage) && text(v.damageType) && (v.burden === 1 || v.burden === 2)
    && typeof v.feature === 'string' && source(v.source)
}
function armor(v: unknown): v is Armor {
  return record(v) && text(v.id) && text(v.name) && tier(v.tier) && integer(v.baseMajor) && integer(v.baseSevere) && v.baseSevere >= v.baseMajor
    && integer(v.baseScore) && typeof v.feature === 'string' && source(v.source)
}
function item(v: unknown): v is InventoryItem {
  return record(v) && text(v.id) && text(v.name) && ['item', 'consumable'].includes(String(v.kind)) && typeof v.text === 'string' && integer(v.quantity)
}
function equipment(v: unknown): v is Omit<DroppedEquipment, 'location'> {
  if (!record(v) || !(v.primaryWeapon === null || weapon(v.primaryWeapon)) || !(v.secondaryWeapon === null || weapon(v.secondaryWeapon))
    || !(v.armor === null || armor(v.armor)) || !integer(v.armorMarked)
    || !Array.isArray(v.inventoryWeapons) || v.inventoryWeapons.length > 2 || !v.inventoryWeapons.every(weapon)
    || !Array.isArray(v.items) || !v.items.every(item) || !record(v.gold)
    || !['handfuls', 'bags', 'chests'].every((key) => integer((v.gold as Record<string, unknown>)[key]))
    || (v.gold.coins !== undefined && !integer(v.gold.coins))) return false
  const weapons = [v.primaryWeapon, v.secondaryWeapon, ...v.inventoryWeapons].filter((w): w is Weapon => w !== null)
  return new Set(weapons.map((w) => w.id)).size === weapons.length && new Set(v.items.map((i) => i.id)).size === v.items.length
}
const dropped = (v: unknown): v is DroppedEquipment => record(v) && text(v.location) && equipment(v)
function equipmentOnly(pc: Omit<DroppedEquipment, 'location'>): Omit<DroppedEquipment, 'location'> {
  const { primaryWeapon, secondaryWeapon, armor, armorMarked, inventoryWeapons, items, gold } = pc
  return { primaryWeapon, secondaryWeapon, armor, armorMarked, inventoryWeapons, items, gold }
}
const bodyEmpty = (pc: PC) => equipment(pc) && !pc.primaryWeapon && !pc.secondaryWeapon && !pc.armor && pc.armorMarked === 0
  && pc.inventoryWeapons.length === 0 && pc.items.length === 0 && Object.values(pc.gold).every((n) => n === 0 || n === undefined)
function template(v: unknown): v is AdversaryTemplate {
  return record(v) && text(v.id) && text(v.name) && tier(v.tier) && ['Bruiser', 'Horde', 'Leader', 'Minion', 'Ranged', 'Skulk', 'Social', 'Solo', 'Standard', 'Support'].includes(String(v.type))
    && integer(v.difficulty, 1) && (v.major === null || integer(v.major)) && (v.severe === null || integer(v.severe))
    && (v.major === null || v.severe === null || (v.severe as number) >= (v.major as number)) && integer(v.hp, 1) && integer(v.stress)
    && Number.isSafeInteger(v.atk) && (v.atkDice === undefined || expression(v.atkDice)) && text(v.attackName) && text(v.range) && expression(v.damage) && text(v.damageType)
    && typeof v.description === 'string' && typeof v.motives === 'string' && source(v.source)
    && Array.isArray(v.experiences) && v.experiences.every((e) => record(e) && text(e.name) && Number.isSafeInteger(e.bonus))
    && Array.isArray(v.features) && v.features.every((f) => record(f) && text(f.name) && ['Passive', 'Action', 'Reaction'].includes(String(f.kind)) && typeof f.text === 'string'
      && (f.fearCost === undefined || integer(f.fearCost)) && (f.stressCost === undefined || integer(f.stressCost)))
}
function curseProblem(pc: PC): string | undefined {
  if (pc.hf !== undefined && !record(pc.hf) || pc.hf?.curse !== undefined && pc.hf.curse !== null && !['petrified', 'weredrake'].includes(pc.hf.curse)) return t('Maledizione del PG non valida: correggi i dati.')
  if (pc.curseEquipment !== undefined && !dropped(pc.curseEquipment)) return t('Equipaggiamento lasciato a terra non valido: ripristina dati coerenti.')
  if (pc.hf?.curse === 'petrified' && pc.curseEquipment !== undefined) return t('Pietrificazione ed equipaggiamento del Dracoide sovrapposti: correggi i dati.')
}

/** HF IT pp.148–149: il GM conferma origine magica e geometria; nessun riconoscimento dai nomi. */
export function resolveWeredragonCurse(pcs: PC[], combat: Combat | null, request: WeredragonCurseRequest): WeredragonCurseResult {
  const fail = (problem: string): WeredragonCurseResult => ({ problem })
  if (!Array.isArray(pcs) || pcs.some((pc) => !record(pc) || !text(pc.id)) || new Set(pcs.map((pc) => pc.id)).size !== pcs.length) return fail(t('Personaggi assenti o identificativi duplicati.'))
  if (!record(request) || request.confirmed !== true) return fail(t('Conferma i presupposti della maledizione e della risoluzione.'))
  if (combat !== null && (!record(combat) || !text(combat.id) || !Array.isArray(combat.adversaries) || combat.adversaries.some((a) => !record(a) || !text(a.id)) || new Set(combat.adversaries.map((a) => a.id)).size !== combat.adversaries.length)) return fail(t('Scontro o avversari non validi.'))
  const linked = combat?.adversaries.filter((a) => a.cursedPcId !== undefined) ?? []
  if (linked.some((a) => !text(a.cursedPcId) || !pcs.some((pc) => pc.id === a.cursedPcId && pc.hf?.curse === 'weredrake')) || new Set(linked.map((a) => a.cursedPcId)).size !== linked.length) return fail(t('Collegamenti dei Dracoidi incoerenti: correggi lo scontro.'))
  if (request.kind === 'cure') {
    if (!['sword', 'zoetrope', 'magic'].includes(request.method) || request.rangeConfirmed !== true || request.sourceConfirmed !== true
      || !Array.isArray(request.pcIds) || !request.pcIds.length || request.pcIds.some((id) => !text(id)) || new Set(request.pcIds).size !== request.pcIds.length) return fail(t('Conferma la fonte magica e la portata: contatto della Spada, Zootropio acceso in rotazione entro Ravvicinata, o altra magia pertinente.'))
    const targets = request.pcIds.map((id) => pcs.find((pc) => pc.id === id))
    if (targets.some((pc) => !pc || !pc.hf?.curse)) return fail(t('Ogni destinatario deve essere presente e avere una maledizione da rimuovere.'))
    for (const pc of targets) { const problem = curseProblem(pc!); if (problem) return fail(problem) }
    const removedIds = new Set(linked.filter((a) => request.pcIds.includes(a.cursedPcId!)).map((a) => a.id))
    let nextCombat = combat
    if (combat && removedIds.size) {
      if (combat.colossi !== undefined && (!Array.isArray(combat.colossi) || combat.colossi.some((g) => !g || !Array.isArray(g.segmentIds)))) return fail(t('Legami dei Colossi incoerenti: correggili prima della cura.'))
      if (combat.colossi?.some((g) => g.segmentIds.some((id) => removedIds.has(id)))) return fail(t('Scollega il Dracoide dal gruppo Colosso prima della cura; il legame richiede una scelta esplicita del GM.'))
      if (combat.pools !== undefined && (!Array.isArray(combat.pools) || combat.pools.some((p) => !p || !Array.isArray(p.memberIds)))) return fail(t('Accumuli incoerenti: correggili prima della cura.'))
      const stage = combat.stage
      if (stage && (!Array.isArray(stage.zones) || !record(stage.where) || !Array.isArray(stage.engaged) || stage.engaged.some((pair) => !Array.isArray(pair) || pair.length !== 2))) return fail(t('Posizioni del Teatro incoerenti: correggile prima della cura.'))
      const adversaries = combat.adversaries.filter((a) => !removedIds.has(a.id))
      nextCombat = { ...combat, adversaries,
        ...(combat.pools ? { pools: combat.pools.map((p) => ({ ...p, memberIds: p.memberIds.filter((id) => !removedIds.has(id)) })) } : {}),
        ...(removedIds.has(combat.spotlightOwnerId ?? '') ? { spotlightOwnerId: null } : {}),
        ...(stage ? { stage: syncStage(stage, Object.keys(stage.where).filter((id) => pcs.some((p) => p.id === id)), adversaries.map((a) => a.id)) } : {}),
      }
    }
    return { pcs: pcs.map((pc) => request.pcIds.includes(pc.id) ? { ...pc, hf: { ...pc.hf, curse: null } } : pc), combat: nextCombat, note: t('Cura magica confermata: maledizioni rimosse e Dracoidi collegati terminati. L’equipaggiamento lasciato a terra resta da recuperare.') }
  }
  if (!['petrify', 'weredrake', 'recover'].includes(request.kind)) return fail(t('Procedura della maledizione non valida.'))
  const pc = pcs.find((entry) => entry.id === request.pcId)
  if (!pc) return fail(t('Il personaggio non è più disponibile.'))
  const problem = curseProblem(pc)
  if (problem) return fail(problem)
  const replace = (next: PC, nextCombat = combat, note = ''): WeredragonCurseResult => ({ pcs: pcs.map((entry) => entry.id === pc.id ? next : entry), combat: nextCombat, note })
  if (request.kind === 'recover') {
    if (pc.hf?.curse || request.atLocation !== true || !pc.curseEquipment || !bodyEmpty(pc)) return fail(t('Recupera solo dopo la cura, presso il luogo confermato e con equipaggiamento, zaino e oro attuali vuoti.'))
    const next = { ...pc, ...structuredClone(equipmentOnly(pc.curseEquipment)) }
    delete next.curseEquipment
    return replace(next, combat, t('Equipaggiamento e bottino recuperati nel luogo confermato, senza duplicazioni.'))
  }
  if (request.reactionFailed !== true || !text(request.location)) return fail(t('Conferma la reazione fallita e il luogo prima di scegliere costo o maledizione.'))
  if (pc.dead || pc.hf?.curse || pc.curseEquipment !== undefined) return fail(t('Il PG è morto, già maledetto o ha ancora equipaggiamento da recuperare: nessuna sovrapposizione applicata.'))
  if (request.kind === 'petrify' && request.choice === 'hope' || request.kind === 'weredrake' && request.choice === 'stress') {
    const paid = spendPcCosts(pc, request.kind === 'petrify' ? { hope: 3 } : { stress: 3 }, 0)
    return paid.pc ? replace(paid.pc, combat, request.kind === 'petrify' ? t('Pietrificazione evitata: spese 3 Speranze.') : t('Trasformazione in Dracoide evitata: segnati 3 Stress.')) : fail(paid.problem)
  }
  if (request.choice !== 'curse') return fail(t('Scegli il costo previsto oppure la maledizione.'))
  if (!equipment(pc)) return fail(t('Equipaggiamento o bottino del personaggio non validi: nessuno spostamento applicato.'))
  if (request.kind === 'petrify') return replace({ ...pc, hf: { ...pc.hf, curse: 'petrified' } }, combat, t('Pietrificazione applicata: PG ed equipaggiamento restano insieme; il PG non può agire fino alla cura magica.'))
  if (!combat || !template(request.template) || !text(request.adversaryId) || combat.adversaries.some((a) => a.id === request.adversaryId)) return fail(t('Scegli un modello GM valido, lo scontro corrente e un identificativo avversario nuovo.'))
  const snapshot: DroppedEquipment = { ...structuredClone(equipmentOnly(pc)), location: request.location.trim() }
  const instance: AdversaryInstance = { id: request.adversaryId, label: pc.name, template: structuredClone(request.template), hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '', cursedPcId: pc.id }
  const next: PC = { ...pc, hf: { ...pc.hf, curse: 'weredrake' }, curseEquipment: snapshot, primaryWeapon: null, secondaryWeapon: null, armor: null, armorMarked: 0, inventoryWeapons: [], items: [], gold: { handfuls: 0, bags: 0, chests: 0, ...(pc.gold.coins !== undefined ? { coins: 0 } : {}) } }
  return replace(next, { ...combat, adversaries: [...combat.adversaries, instance] }, t('PG trasformato in Dracoide sotto il controllo del GM; equipaggiamento e bottino lasciati a terra. La cura non li recupera automaticamente.'))
}
