/// <reference types="vite/client" />
import { expect, type Locator, type Page } from '@playwright/test'
import type { Campaign, Combat, Countdown, LastRoll, LogEntry, PC } from '../src/types.ts'

export interface ClosureSeed { frame?: 'weredragon' | 'journey'; onlyBoss?: boolean; lycanthropy?: number; legacyPaused?: boolean }
export async function seedClosure(page: Page, options: ClosureSeed = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(k + 'pcs')!)[0], c = JSON.parse(localStorage.getItem(k + 'campaign')!)
    const weapon = { id: 'key-weapon', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' }
    const armor = { id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 6, baseSevere: 12, baseScore: 3, feature: '' }
    const p = { ...base, id: 'p', name: 'Ada inventata', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', coreRules: 'manual', level: 8, proficiency: 3, hope: 4, scars: 0, hpMax: 6, hpMarked: 2, stressMax: 6, stressMarked: 3, armor, armorMarked: 1,
      traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: weapon, secondaryWeapon: null, inventoryWeapons: [], items: [{ id: 'loot', name: 'Oggetto inventato', kind: 'item', text: 'Nota sintetica', quantity: 1 }], gold: { handfuls: 5, bags: 0, chests: 2, coins: 3 }, storedGold: undefined, storedArmors: [{ armor: { ...armor, id: 'stored' }, marked: 2 }], effects: [], resources: [], domainCards: [], advancements: [], multiclass: undefined, beastform: null, companion: null, classState: {}, hf: {}, unconscious: false, dead: false }
    const b = { ...p, id: 'b', name: 'Berto inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'foundation', primaryWeapon: null, gold: { handfuls: 0, bags: 0, chests: 0, coins: 0 } }
    const template = { id: 'drake-template', name: 'Dracoide sintetico del GM', tier: 1, type: 'Standard', difficulty: 12, major: 8, severe: 14, hp: 5, stress: 2, atk: 2, attackName: 'Attacco inventato', range: 'Melee', damage: 'd8+3', damageType: 'phy', experiences: [], features: [], motives: '', description: '', source: 'custom' }
    const enemy = (id: string) => ({ id, label: id === 'boss' ? 'Regina inventata' : 'Altro avversario', template: { ...template, id: `template-${id}`, type: 'Solo', tier: 4, hp: 11, stress: 8, features: [{ name: 'Nutrirsi di Paure', kind: 'Passive', text: 'Effetto sintetico non eseguibile.', fearCost: 1 }, { name: 'Terrificante', kind: 'Reaction', text: 'Effetto sintetico non eseguibile.', fearCost: 1 }] }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })
    c.frame = { id: options.frame === 'journey' ? 'journey-to-horizon' : 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Modello sintetico', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }
    c.adventures = [{ adventureId: 'synthetic', title: 'Prova inventata', status: 'active', pcIds: ['p', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    c.weredragon = { version: 1, revision: 1, weapons: [{ pcId: 'p', weaponId: 'key-weapon' }], scene: { id: 'scene', combatId: 'fight', bossIds: ['boss'], allyHope: 3, allyReady: true, appearance: 1, rewarded: [] } }
    c.tables = []; c.trackers = []
    const countdowns = options.lycanthropy === undefined ? [] : [{ id: 'lycanthropy', name: 'Licantropia di Ada inventata', start: 6, current: options.lycanthropy, mode: 'standard', kind: 'normal', longTerm: true, trigger: 'Trasformazione concordata al tavolo.', beats: {}, triggeredTimes: 0, ...(options.legacyPaused ? { paused: true } : { lycanthropyOwnerId: 'p' }) }]
    const settings = JSON.parse(localStorage.getItem(k + 'settings')!); settings.goldCoins = true
    for (const [key, value] of Object.entries({ campaign: c, pcs: [p, b], adversaries: [template], combat: { id: 'fight', name: 'Prova inventata', adversaries: options.onlyBoss ? [enemy('boss')] : [enemy('boss'), enemy('other')], environment: null, startedAt: 1 }, fear: 3, log: [], lastRoll: null, countdowns, settings })) localStorage.setItem(k + key, JSON.stringify(value))
  }, options)
  await page.goto('/#/campagna/strumenti'); await page.reload()
}

export const readClosure = (page: Page): Promise<{ campaign: Campaign; pcs: PC[]; combat: Combat; fear: number; log: LogEntry[]; lastRoll: LastRoll | null; countdowns: Countdown[] }> => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:', read = (key: string) => JSON.parse(localStorage.getItem(k + key)!)
  return { campaign: read('campaign'), pcs: read('pcs'), combat: read('combat'), fear: read('fear'), log: read('log'), lastRoll: read('lastRoll'), countdowns: read('countdowns') }
})
export async function inventoryClosure(page: Page) {
  await page.goto('/#/pg/p')
  await page.getByRole('group', { name: 'Sezioni della scheda di Ada inventata', exact: true }).getByRole('button', { name: 'Inventario', exact: true }).click()
  await page.getByText(/^Oro custodito:/).click()
  return page.locator('details').filter({ has: page.locator('summary').filter({ hasText: /^Oro custodito:/ }) })
}
export async function transferClosure(d: Locator, amount: number, direction = 'deposit') {
  await d.getByLabel('Trasferimento oro', { exact: true }).selectOption(direction)
  await d.getByLabel('Quantità oro da trasferire', { exact: true }).fill(String(amount))
  await d.getByLabel('Unità oro da trasferire', { exact: true }).selectOption('chests')
  await d.getByRole('checkbox', { name: 'Confermo custodia e accesso al deposito per questo trasferimento', exact: true }).check()
  await d.getByRole('button', { name: 'Trasferisci oro', exact: true }).click()
}
export async function curseClosure(page: Page, kind: 'petrify' | 'weredrake' | 'cure' | 'recover') {
  await page.goto('/#/campagna/strumenti')
  await page.getByRole('button', { name: 'Gestisci maledizioni e recupero equipaggiamento', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Maledizioni del Regno', exact: true })
  await d.getByLabel('Procedura della maledizione', { exact: true }).selectOption(kind)
  return d
}
export async function confirmCurseClosure(d: Locator) {
  await d.getByRole('checkbox', { name: 'Confermo presupposti e conseguenza non ancora applicata', exact: true }).check()
  await d.getByRole('button', { name: 'Applica la conseguenza una volta', exact: true }).click()
}
export async function applyCurseClosure(page: Page, kind: 'petrify' | 'weredrake') {
  const d = await curseClosure(page, kind)
  await d.getByRole('checkbox', { name: 'Confermo la reazione fallita richiesta dalla caratteristica', exact: true }).check()
  await d.getByLabel('Luogo della conseguenza', { exact: true }).fill('Luogo privato del bottino')
  if (kind === 'weredrake') await d.getByLabel('Scheda del Dracoide', { exact: true }).selectOption('drake-template')
  await confirmCurseClosure(d); await expect(d).toHaveCount(0)
}
export async function cureClosure(page: Page) {
  const d = await curseClosure(page, 'cure')
  await d.getByLabel('Fonte della cura', { exact: true }).selectOption('magic')
  await d.getByRole('checkbox', { name: 'Cura Ada inventata', exact: true }).check()
  await d.getByRole('checkbox', { name: 'Magia capace di rimuovere questa maledizione', exact: true }).check()
  await d.getByRole('checkbox', { name: 'Portata e presupposti della magia rispettati', exact: true }).check()
  await confirmCurseClosure(d); await expect(d).toHaveCount(0)
}
export async function restClosure(page: Page, type: 'short' | 'long' = 'short', journey = false) {
  await page.goto('/#/sessione'); await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await d.getByRole('button', { name: type === 'short' ? journey ? 'Riposo breve (1 giorno)' : 'Riposo breve (~1 ora)' : journey ? 'Riposo lungo (diversi giorni, santuario)' : 'Riposo lungo (alcune ore)', exact: true }).click()
  for (const name of ['Ada inventata', 'Berto inventato']) for (const move of ['Prima', 'Seconda']) await d.getByLabel(`${move} mossa di ${name}`, { exact: true }).selectOption('none')
  return d
}
export async function finaleClosure(page: Page) {
  await page.goto('/#/campagna/strumenti'); await page.getByRole('button', { name: 'Gestisci alleato potente e Chiavi', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Alleato potente e Chiavi della Vittoria', exact: true })
  await d.getByLabel('Procedura del Regno', { exact: true }).selectOption('finale')
  await d.getByRole('checkbox', { name: 'Forlorne si trova nel luogo finale', exact: true }).check()
  return d
}
export async function confirmFinaleClosure(d: Locator) {
  await d.getByRole('checkbox', { name: 'Confermo presupposti, momento e risoluzione non ancora applicata', exact: true }).check()
  await d.getByRole('button', { name: 'Conferma procedura del Regno', exact: true }).click()
}
export async function keysClosure(d: Locator) {
  for (const name of ['Segreto di Forlorne svelato', 'Alleato potente ottenuto', 'Chiave difensiva ottenuta', 'Arma Chiave offensiva ottenuta']) await d.getByRole('checkbox', { name, exact: true }).check()
}
