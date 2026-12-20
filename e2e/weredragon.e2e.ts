import { expect, test, type Locator, type Page } from '@playwright/test'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (e) => errors.push(e.message)); await page.clock.install() })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))
async function seed(page: Page, options: { active?: boolean; linked?: boolean; otherFrame?: boolean; scars?: number; wolf?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ active, linked, otherFrame, scars = 0, wolf }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(k + 'pcs')!)[0], c = JSON.parse(localStorage.getItem(k + 'campaign')!)
    const weapon = { id: 'key-weapon', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '' }
    const p = { ...base, id: 'p', name: 'Portatore inventato', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', coreRules: 'manual', level: 8, proficiency: 3, hope: 4, scars, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 3,
      traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: weapon, secondaryWeapon: null, effects: [], resources: [], domainCards: [], advancements: [], multiclass: undefined, beastform: null, companion: null, classState: {}, hf: wolf ? { transformation: 'werewolf', wolfForm: true } : {} }
    const b = { ...p, id: 'b', name: 'Alleato inventato', classId: 'wizard', subclass: '', hope: 0, scars: 0, hf: {}, primaryWeapon: { ...weapon, id: 'other-weapon' } }
    const enemy = (id: string) => ({ id, label: id === 'boss' ? 'Regina inventata' : 'Altro avversario', template: { id: 'template-' + id, name: 'Omonimo inventato', tier: 4, type: 'Solo', difficulty: 5, major: 20, severe: 40, hp: 11, stress: 8, atk: 0, attackName: 'Attacco', range: 'Melee', damage: 'd8', damageType: 'phy', experiences: [], features: [], motives: '', description: '', source: 'custom' }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })
    c.frame = { id: otherFrame ? 'unrelated' : 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Il Regno del Drago Mannaro', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: { mechanics: 'BOOK_PRIVATE' }, sessionZeroQuestions: [] }
    c.adventures = [{ adventureId: 'synthetic', title: 'Prova inventata', status: 'active', pcIds: ['p', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    c.notes = 'GM_PRIVATE'; if (active || linked) c.weredragon = { version: 1, revision: 1, weapons: linked ? [{ pcId: 'p', weaponId: 'key-weapon' }] : [], scene: active ? { id: 'scene', combatId: 'fight', bossIds: ['boss'], allyHope: 3, allyReady: true, appearance: 1, rewarded: [] } : null }
    localStorage.setItem(k + 'campaign', JSON.stringify(c)); localStorage.setItem(k + 'pcs', JSON.stringify([p, b]))
    localStorage.setItem(k + 'combat', JSON.stringify({ id: 'fight', name: 'Prova inventata', adversaries: [enemy('boss'), enemy('other')], environment: null, startedAt: 1 }))
    localStorage.setItem(k + 'fear', '3'); localStorage.setItem(k + 'log', '[]'); localStorage.setItem(k + 'lastRoll', 'null')
  }, options)
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { campaign: JSON.parse(localStorage.getItem(k + 'campaign')!), pcs: JSON.parse(localStorage.getItem(k + 'pcs')!), combat: JSON.parse(localStorage.getItem(k + 'combat')!), fear: Number(localStorage.getItem(k + 'fear')), log: JSON.parse(localStorage.getItem(k + 'log')!), lastRoll: JSON.parse(localStorage.getItem(k + 'lastRoll')!) }
})
async function open(page: Page) { await page.getByRole('button', { name: 'Gestisci alleato potente e Chiavi', exact: true }).click(); return page.getByRole('dialog', { name: 'Alleato potente e Chiavi della Vittoria', exact: true }) }
const mode = (d: Locator, value: string) => d.getByRole('combobox', { name: 'Procedura del Regno', exact: true }).selectOption(value)
const close = (d: Locator) => d.getByRole('button', { name: 'Chiudi · conserva soltanto le conferme applicate', exact: true }).click()
async function confirm(d: Locator) { await d.getByRole('checkbox', { name: 'Confermo presupposti, momento e risoluzione non ancora applicata', exact: true }).check(); await d.getByRole('button', { name: 'Conferma procedura del Regno', exact: true }).click() }
async function begin(d: Locator) { await mode(d, 'scene'); await d.getByRole('checkbox', { name: 'Collega Forlorne: Regina inventata', exact: true }).check(); await confirm(d) }
async function pay(d: Locator, amount = 3, ally = 2) {
  await mode(d, 'pay'); await d.getByLabel('Costo totale in Speranza', { exact: true }).fill(String(amount)); await d.getByLabel('Speranze dell’alleato da spendere', { exact: true }).fill(String(ally))
  await d.getByLabel('Causale del costo', { exact: true }).fill('PRIVATE_PURPOSE: costo originale non ancora applicato')
  await d.getByRole('checkbox', { name: 'PG entro Lontana dall’alleato', exact: true }).check(); await confirm(d)
}

test('alleato: avvio esplicito, due riserve, annullamento, Undo, ricarica e riservatezza', async ({ page }, info) => {
  await seed(page); let d = await open(page); const before = await read(page)
  await close(d); expect(await read(page)).toEqual(before)
  d = await open(page); await begin(d); expect((await read(page)).campaign.weredragon.scene.allyHope).toBe(3)
  await pay(d); const saved = await read(page)
  expect(saved.pcs[0].hope).toBe(3); expect(saved.campaign.weredragon.scene.allyHope).toBe(1)
  expect(saved.fear).toBe(3); expect(saved.lastRoll).toBeNull(); expect(saved.pcs[0].stressMarked).toBe(3)
  expect(saved.log.map((l: { text: string }) => l.text).join(' ')).not.toContain('PRIVATE_PURPOSE')
  await page.clock.fastForward(20_000)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`alleato-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await close(d); await page.keyboard.press('Control+z')
  expect((await read(page)).pcs[0].hope).toBe(4); expect((await read(page)).campaign.weredragon.scene.allyHope).toBe(3)
  d = await open(page); await pay(d); await close(d); await page.reload()
  expect((await read(page)).campaign.weredragon.scene.allyHope).toBe(1)
  const players = await page.context().newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).toContainText(/Paura\s*3/)
  for (const hidden of ['PRIVATE_PURPOSE', 'BOOK_PRIVATE', 'GM_PRIVATE', 'Speranze dell’alleato']) await expect(players.locator('body')).not.toContainText(hidden)
})

test('riserva esaurita, quota PG e distanza insufficiente non pagano parzialmente', async ({ page }) => {
  await seed(page, { active: true }); const d = await open(page)
  await pay(d, 3, 3); expect((await read(page)).pcs[0].hope).toBe(4)
  const saved = await read(page); await pay(d, 1, 1)
  await expect(d.getByRole('alert')).toContainText('non validi'); expect(await read(page)).toEqual(saved)
})

test('alleato privo di sensi e ritorno cosciente non ricaricano; nuova scena richiede motivo', async ({ page }) => {
  await seed(page, { active: true }); const d = await open(page); await pay(d, 1, 1)
  await mode(d, 'ally'); await d.getByRole('checkbox', { name: /^Alleato cosciente e vivo/ }).uncheck(); await confirm(d)
  const paused = await read(page); await pay(d, 1, 1); await expect(d.getByRole('alert')).toContainText('cosciente'); expect(await read(page)).toEqual(paused)
  await mode(d, 'ally'); await d.getByRole('checkbox', { name: /^Alleato cosciente e vivo/ }).check(); await confirm(d)
  expect((await read(page)).campaign.weredragon.scene.allyHope).toBe(2)
  await mode(d, 'scene'); await confirm(d); await expect(d.getByRole('alert')).toContainText('motivo')
  await d.getByLabel('Motivazione della nuova scena', { exact: true }).fill('Nuova scena effettiva dopo il ritorno di Forlorne'); await confirm(d)
  expect((await read(page)).campaign.weredragon.scene.allyHope).toBe(3)
})

test('premio d4 per portatore, limiti, Lupo, uso unico e nuova apparizione senza ricarica', async ({ page }) => {
  await seed(page, { active: true, scars: 2, wolf: true }); const d = await open(page); await pay(d, 1, 1)
  await mode(d, 'reward')
  for (const name of ['Portatore inventato', 'Alleato inventato']) { await d.getByRole('checkbox', { name: `Portatore: ${name}`, exact: true }).check(); await d.getByLabel(`D4 al tavolo di ${name}`, { exact: true }).fill('4') }
  await d.getByRole('checkbox', { name: 'Confermo presenza dei portatori e possesso delle Chiavi difensive quando Forlorne appare', exact: true }).check(); await confirm(d)
  const saved = await read(page)
  expect(saved.pcs.map((p: { hope: number }) => p.hope)).toEqual([4, 4]); expect(saved.pcs[0].stressMarked).toBe(3)
  expect(saved.campaign.weredragon.scene.rewarded).toEqual(['p', 'b'])
  await expect(d.getByRole('checkbox', { name: /^Portatore: Portatore inventato/ })).toBeDisabled()
  await mode(d, 'appearance'); await d.getByLabel('Motivo della nuova apparizione', { exact: true }).fill('Forlorne è tornata dopo essere sparita'); await confirm(d)
  expect((await read(page)).campaign.weredragon.scene).toMatchObject({ allyHope: 2, appearance: 2, rewarded: [] })
})

test('collegamento dell’arma da UI non modifica Competenza permanente', async ({ page }) => {
  await seed(page, { active: true }); const d = await open(page); await mode(d, 'weapons')
  await d.getByRole('combobox', { name: 'Arma Chiave di Portatore inventato', exact: true }).selectOption('key-weapon'); await confirm(d)
  expect((await read(page)).campaign.weredragon.weapons).toEqual([{ pcId: 'p', weaponId: 'key-weapon' }]); expect((await read(page)).pcs[0].proficiency).toBe(3)
})

async function dice(page: Page) {
  await page.goto('/#/sessione'); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p'); await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  return d
}
async function attack(d: Locator, target = 'boss', crit = false) {
  await d.getByRole('combobox', { name: 'Forlorne · bersaglio dell’arma Chiave', exact: true }).selectOption(target)
  await d.getByLabel('Difficoltà', { exact: true }).fill('5')
  await d.getByLabel('Dado Speranza', { exact: true }).fill(crit ? '6' : '10'); await d.getByLabel('Dado Paura', { exact: true }).fill(crit ? '6' : '2')
  await d.getByRole('button', { name: 'Registra il tiro', exact: true }).click()
}
for (const target of ['boss', 'other']) test(`arma Chiave: bonus soltanto contro ${target}, base e rilanci conservati`, async ({ page }) => {
  await seed(page, { active: true, linked: true }); const d = await dice(page); await attack(d, target)
  const button = d.getByRole('button', { name: /^Tira danni/ })
  await expect(button).toContainText(target === 'boss' ? '4d8+2' : '3d8+2')
  const saved = await read(page); await page.evaluate(() => { Math.random = () => 0 })
  await button.click(); await button.click(); const after = await read(page)
  for (const key of ['pcs', 'fear', 'combat', 'lastRoll', 'campaign'] as const) expect(after[key]).toEqual(saved[key])
})
test('Chiave ed Ebrezza sommano i due bonus di Competenza nel solo critico', async ({ page }) => {
  await seed(page, { active: true, linked: true }); const d = await dice(page); await attack(d, 'boss', true)
  await expect(d.getByRole('button', { name: /^Tira danni/ })).toContainText('5d8+2')
  expect((await read(page)).pcs[0]).toMatchObject({ proficiency: 3, hope: 6, stressMarked: 1 })
})
test('Combinato: base Chiave ed Ebrezza congelate, nessun bonus al partner senza arma collegata', async ({ page }) => {
  await seed(page, { active: true, linked: true }); const panel = await dice(page)
  await panel.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await d.getByRole('combobox', { name: 'Arma Chiave contro Forlorne 1', exact: true }).selectOption('boss')
  await d.getByRole('combobox', { name: 'Ebrezza della Lotta · attacco 1', exact: true }).selectOption('primary')
  await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('5'); await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) { await d.getByLabel(`Speranza ${i}`, { exact: true }).fill('6'); await d.getByLabel(`Paura ${i}`, { exact: true }).fill('6') }
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  await expect(d.getByLabel('Danni partecipante 1', { exact: true })).toHaveValue('5d8+2')
  await expect(d.getByLabel('Danni partecipante 2', { exact: true })).toBeEditable()
  expect((await read(page)).pcs.map((p: { proficiency: number }) => p.proficiency)).toEqual([3, 3])
})
for (const phase of ['pay', 'reward', 'attack', 'damage']) test(`salvataggio concorrente blocca ${phase} senza risorse o risultati parziali`, async ({ page }) => {
  await seed(page, { active: true, linked: true }); let d: Locator
  if (phase === 'attack' || phase === 'damage') { d = await dice(page); if (phase === 'damage') await attack(d) }
  else { d = await open(page); if (phase === 'reward') { await mode(d, 'reward'); await d.getByRole('checkbox', { name: 'Portatore: Portatore inventato', exact: true }).check(); await d.getByRole('checkbox', { name: /^Confermo presenza dei portatori/ }).check() } }
  await page.evaluate(() => { localStorage.setItem('daggerheart-gm-helper:fear', '7') }); const saved = await read(page)
  if (phase === 'attack') await attack(d)
  else if (phase === 'damage') await d.getByRole('button', { name: /^Tira danni/ }).click()
  else if (phase === 'pay') await pay(d)
  else await confirm(d)
  await expect(d.getByRole('alert').first()).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(saved)
})
test('nome del modello omonimo non attiva alleato o Chiavi', async ({ page }) => {
  await seed(page, { otherFrame: true }); await expect(page.getByRole('button', { name: 'Gestisci alleato potente e Chiavi', exact: true })).toHaveCount(0)
})
