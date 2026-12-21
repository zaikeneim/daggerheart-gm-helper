import { expect, type Page } from '@playwright/test'

/** Tutti i dati sono inventati. Ogni test usa il proprio profilo browser. */
export async function seedLiveTable(page: Page, stress = false) {
  await page.addInitScript(() => localStorage.setItem('cuore-della-tavola:table-layout', 'compact'))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((stress) => {
    const prefix = 'daggerheart-gm-helper:'
    const base = JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0]
    const pcs = Array.from({ length: stress ? 6 : 4 }, (_, i) => ({ ...base, id: `live-p${i}`, name: `PG sintetico ${i + 1}`, classId: 'bard', subclass: 'Trovatore', coreRules: 'manual', traits: { agility: 2, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: { id: 'live-weapon', name: 'Arma sintetica', category: 'primary', tier: 1, source: 'custom', trait: 'Agility', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }, secondaryWeapon: null, armor: null, armorMarked: 0, effects: stress ? Array.from({ length: 5 }, (_, j) => ({ id: `synthetic-effect-${j}`, name: `Effetto sintetico ${j}`, source: 'Fixture sintetica', expires: 'scene', conditions: [], modifiers: { evasion: 0 } })) : [] }))
    const template = { id: 'live-t', name: 'Creatura sintetica', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: '6', damageType: 'phy', range: 'Melee', description: '', motives: '', attackName: 'Attacco sintetico', experiences: [], features: [] }
    localStorage.setItem(prefix + 'pcs', JSON.stringify(pcs))
    localStorage.setItem(prefix + 'combat', JSON.stringify({ id: 'live-c', name: 'Scontro sintetico', startedAt: 0, environment: null, adversaries: Array.from({ length: stress ? 20 : 8 }, (_, i) => ({ id: `live-a${i}`, label: `Nemico sintetico ${i + 1}`, template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })) }))
    localStorage.setItem(prefix + 'fear', '4')
    if (stress) {
      localStorage.setItem(prefix + 'log', JSON.stringify(Array.from({ length: 200 }, (_, i) => ({ id: `live-log-${i}`, ts: i, kind: 'note', text: `Evento sintetico ${i + 1}` }))))
      localStorage.setItem(prefix + 'countdowns', JSON.stringify(Array.from({ length: 8 }, (_, i) => ({ id: `synthetic-clock-${i}`, name: `Conto sintetico ${i + 1}`, start: 6, current: 6, mode: 'standard', kind: 'normal', trigger: '', beats: {}, visibleToPlayers: false }))))
    }
  }, stress)
  await page.goto('/#/scontro')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Scontro sintetico', exact: true })).toBeVisible()
}

export const liveConsole = (page: Page) => page.getByRole('region', { name: 'Console delle azioni', exact: true })

export async function startPcAttack(page: Page) {
  const row = page.getByRole('region', { name: 'Attori al tavolo' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: /^PG sintetico 1 / }) })
  await row.getByRole('button', { name: 'Attacca', exact: true }).click()
  const console = liveConsole(page)
  await expect(console.getByLabel('Personaggio', { exact: true })).toHaveValue('live-p0')
  await expect(console.getByLabel('Attacco con arma', { exact: true })).toHaveValue('primary')
  await console.getByLabel('Bersaglio dell’attacco', { exact: true }).selectOption('live-a0')
  return console
}

export async function recordPcAttack(page: Page, hope = '10', fear = '3') {
  const console = await startPcAttack(page)
  await console.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await console.getByLabel('Dado Speranza', { exact: true }).fill(hope)
  await console.getByLabel('Dado Paura', { exact: true }).fill(fear)
  await console.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
  return console
}

export const readLiveGame = (page: Page) => page.evaluate(() => ({
  combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!),
  pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!),
  fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!),
  log: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!),
}))
