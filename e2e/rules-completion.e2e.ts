import { expect, test, type Page } from '@playwright/test'
const DREAD_ADVANCED_CARDS = {
  'dread-withering-bolt': { name: 'Folgore Avvizzente', level: 1, type: 'Spell', recall: 1 },
  'dread-liminal-veil': { name: 'Velo Liminale', level: 1, type: 'Spell', recall: 1 },
  'dread-horrid-retribution': { name: 'Castigo Orribile', level: 2, type: 'Spell', recall: 2 },
  'dread-essence-drain': { name: 'Risucchio d’Essenza', level: 2, type: 'Spell', recall: 1 },
  'dread-summon-horror': { name: 'Evocare Orrore', level: 4, type: 'Spell', recall: 2 },
  'dread-spectral-mist': { name: 'Foschia Spettrale', level: 5, type: 'Spell', recall: 0 },
  'dread-dark-fire': { name: 'Fuoco Oscuro', level: 6, type: 'Spell', recall: 2 },
  'dread-fear-jolt': { name: 'Sobbalzo di Paura', level: 6, type: 'Spell', recall: 1 },
  'dread-dread-mastery': { name: 'Padronanza del Terrore', level: 7, type: 'Ability', recall: 2 },
  'dread-hungry-wall': { name: 'Muro della Fame', level: 7, type: 'Spell', recall: 2 },
  'dread-dark-army': { name: 'Armata delle Tenebre', level: 8, type: 'Spell', recall: 2 },
  'dread-savor-anguish': { name: 'Assaporare l’Angoscia', level: 9, type: 'Ability', recall: 1 },
  'dread-damnation': { name: 'Dannazione', level: 9, type: 'Spell', recall: 2 },
  'dread-dread-avatar': { name: 'Avatar del Terrore', level: 10, type: 'Spell', recall: 2 },
  'dread-invoke-torment': { name: 'Invocare il Tormento', level: 10, type: 'Ability', recall: 2 },
} as const
type DreadAdvancedMechanic = keyof typeof DREAD_ADVANCED_CARDS
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, options: { card?: DreadAdvancedMechanic; oneHand?: boolean; fear?: number; hope?: number; otherFrame?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  const cards: DreadAdvancedMechanic[] = options.card ? options.card === 'dread-dread-mastery' ? ['dread-dread-mastery', 'dread-liminal-veil', 'dread-spectral-mist', 'dread-invoke-torment'] : [options.card] : []
  await page.evaluate(({ options, cards, catalog }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const primary = { id: 'primary', name: 'Primaria inventata', category: 'primary', tier: 1, trait: 'Strength', range: 'Very Close', burden: options.oneHand ? 1 : 2, damage: 'd6+2', damageType: 'phy', feature: '', source: 'custom' }
    const p = { ...base, id: 'p', name: 'PG inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 10, proficiency: 1, spellcastTrait: 'knowledge', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, hope: options.hope ?? 6, scars: 0, evasion: 10, primaryWeapon: primary, secondaryWeapon: options.oneHand ? { ...primary, id: 'secondary', category: 'secondary', burden: 1, damage: 'd4' } : null, inventoryWeapons: [], traits: { agility: 0, strength: 2, finesse: 0, instinct: 0, presence: 0, knowledge: 2 }, effects: [], resources: [], classState: {}, hf: {}, dead: false, unconscious: false, beastform: null, companion: null, experiences: [], notes: 'GM_ONLY prova originale', domainCards: cards.map((key) => { const c = catalog[key]; return { id: key, card: { id: `raw-${key}`, name: c.name, domain: 'Terrore', type: c.type, level: c.level, recallCost: c.recall, text: 'Descrizione inventata per la prova.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0, mechanic: key } }) }
    const q = { ...p, id: 'q', name: 'Alleato inventato', level: 1, domainCards: [], classState: {}, effects: [], primaryWeapon: null, secondaryWeapon: null }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: options.otherFrame ? 'other' : 'imp-frame-il-colosso-delle-terre-aride', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    const template = { id: 't', name: 'Minaccia inventata', source: 'custom', tier: 1, type: 'Standard', difficulty: 10, major: 5, severe: 10, hp: 6, stress: 6, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', attackName: 'Attacco inventato', description: '', motives: '', features: [], experiences: [] }
    const combat = { id: 'combat', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [10, 18].map((difficulty, i) => ({ id: `e${i}`, label: `Nemico ${i}`, template: { ...template, id: `t${i}`, difficulty }, hpMarked: 0, stressMarked: 0, conditions: [], effects: [], tokens: 0, notes: 'GM_ONLY Nemico', acted: false, defeated: false })) }
    const lastRoll = { who: p.name, total: 14, hope: 9, fear: 3, kind: 'hope', label: 'Attacco inventato', reaction: false, ts: Date.now() - 100 }
    for (const [key, value] of Object.entries({ pcs: [p, q], campaign, combat, fear: options.fear ?? 3, log: [], lastRoll })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, { options, cards, catalog: DREAD_ADVANCED_CARDS })
  await page.goto('/#/pg/p/equipaggiamento'); await page.reload(); await page.evaluate(() => { Math.random = () => 0 })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'combat', 'fear', 'lastRoll', 'log'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function tools(page: Page) { await page.goto('/#/pg/p/inventario'); await page.getByRole('button', { name: 'Ferri del Mestiere · Dinamite e Lazo…', exact: true }).click(); return page.getByRole('dialog', { name: 'Ferri del Mestiere · Lazo e Dinamite', exact: true }) }
async function card(page: Page, key: DreadAdvancedMechanic) { await page.goto('/#/pg/p/origini'); await page.getByRole('button', { name: `${DREAD_ADVANCED_CARDS[key].name}…`, exact: true }).click(); return page.getByRole('dialog', { name: new RegExp(`^${DREAD_ADVANCED_CARDS[key].name}`) }) }

test('Lazo: conferme senza danno, Legato persistente e rilascio della sola fonte', async ({ page }) => {
  await seed(page, { oneHand: true }); const d = await tools(page), before = await read(page)
  await d.getByRole('combobox', { name: 'Bersaglio dell’attacco del Lazo', exact: true }).selectOption('e0')
  for (const name of ['L’ultimo tiro azione è l’attacco riuscito con questo Lazo contro il bersaglio scelto', 'Il PG è entro distanza Prossima dal bersaglio', 'Rinuncio al danno: non è già stato applicato', 'Confermo identità del Lazo e tutti i presupposti']) await d.getByRole('checkbox', { name, exact: true }).check()
  expect(await read(page)).toEqual(before)
  await d.getByRole('button', { name: 'Applica Legato al posto del danno', exact: true }).click()
  let state = await read(page); expect(state.combat.adversaries[0].hpMarked).toBe(0); expect(state.combat.adversaries[0].effects[0].conditions).toEqual(['restrained', 'vulnerable']); expect(state.pcs[0].hope).toBe(6)
  await page.reload(); const again = await tools(page)
  await again.getByRole('button', { name: 'PG oltre Prossima o lascia la corda · termina legame', exact: true }).click()
  state = await read(page); expect(state.combat.adversaries[0].effects).toEqual([]); expect(state.pcs[0].classState.frontier.lassos).toEqual([])
})

test('Dinamite: scorta pagata, reazioni, danno comune, struttura doppia e ripresa senza altri dadi', async ({ page, context }, info) => {
  await page.clock.install()
  await seed(page); let d = await tools(page); await d.getByRole('button', { name: 'Dinamite', exact: true }).click()
  await d.getByRole('button', { name: 'Registra scorta di Dinamite ottenuta', exact: true }).click()
  const stock = (await read(page)).pcs[0].resources.find((r: { id: string }) => r.id.startsWith('drylands:dynamite:')).id
  await d.getByRole('combobox', { name: 'Scorta da consumare', exact: true }).selectOption(stock)
  await d.getByRole('checkbox', { name: 'Alleato inventato (PG)', exact: true }).check()
  await d.getByRole('checkbox', { name: 'Dadi della reazione tirati al tavolo', exact: true }).check(); await d.getByRole('spinbutton', { name: 'D12 Speranza reazione', exact: true }).fill('12'); await d.getByRole('spinbutton', { name: 'D12 Paura reazione', exact: true }).fill('11')
  await d.getByRole('checkbox', { name: 'Nemico 0', exact: true }).check(); await d.getByRole('spinbutton', { name: 'Totale reazione di Nemico 0 dichiarato dal GM', exact: true }).fill('0')
  await d.getByRole('textbox', { name: 'Nome dell’oggetto o struttura', exact: true }).fill('Struttura inventata'); await d.getByRole('checkbox', { name: 'È una struttura', exact: true }).check(); await d.getByRole('button', { name: 'Aggiungi al danno inanimato', exact: true }).click()
  await d.getByRole('checkbox', { name: 'D20 di danno tirato al tavolo', exact: true }).check(); await d.getByRole('spinbutton', { name: 'D20 di danno della Dinamite (senza +5)', exact: true }).fill('5')
  await d.getByRole('checkbox', { name: 'Confermo lancio entro Ravvicinata, tutte le creature entro Prossima, consenso dei giocatori ed esiti GM dei nemici', exact: true }).check()
  const before = await read(page); await d.getByRole('button', { name: 'Consuma 1 Dinamite e conserva i risultati', exact: true }).click()
  let state = await read(page); expect(state.pcs[0].resources[0].current).toBe(0); expect(state.pcs[0].classState.frontier.pendingDynamite.damage).toBe(10); expect(state.pcs[0].classState.frontier.pendingDynamite.targets.map((t: { amount: number }) => t.amount)).toEqual([0, 10, 20]); expect(state.fear).toBe(before.fear)
  await page.clock.fastForward(20_000)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`dinamite-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.reload(); d = await tools(page); await page.evaluate(() => { Math.random = () => 0.999 })
  for (const name of ['Alleato inventato', 'Nemico 0', 'Struttura inventata']) { await d.getByRole('checkbox', { name: 'Confermo questo bersaglio, resistenze e protezioni; conseguenza non ancora applicata', exact: true }).check(); await d.getByRole('button', { name: `Risolvi ${name}`, exact: true }).click() }
  state = await read(page); expect(state.pcs[1].stressMarked).toBe(1); expect(state.combat.adversaries[0].hpMarked).toBe(3); expect(state.pcs[0].classState.frontier.pendingDynamite).toBeUndefined(); expect(state.pcs[0].hope).toBe(6)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('Cartucce: un tiro per nemici e alleato, danno conservato e consumo unico di Speranza', async ({ page }) => {
  await seed(page); await page.getByRole('button', { name: 'Fucile a Pompa · Cartucce…', exact: true }).click(); let d = page.getByRole('dialog', { name: 'Cartucce · tutte le creature nell’area', exact: true })
  for (const name of ['Nemico 0', 'Nemico 1', 'Alleato inventato · alleato coinvolto']) await d.getByRole('checkbox', { name, exact: true }).check()
  await d.getByRole('checkbox', { name: 'Dualità tirati al tavolo', exact: true }).check(); await d.getByRole('spinbutton', { name: 'Speranza', exact: true }).fill('8'); await d.getByRole('spinbutton', { name: 'Paura', exact: true }).fill('2')
  await d.getByRole('checkbox', { name: 'Dadi di danno tirati al tavolo', exact: true }).check(); await d.getByRole('textbox', { name: 'Dadi di danno in ordine, separati da spazi (senza bonus fissi o massimo critico)', exact: true }).fill('4')
  await d.getByRole('checkbox', { name: 'Confermo identità di Cartucce, fronte, distanza Prossima, tutte le creature nell’area e consenso dei giocatori coinvolti', exact: true }).check()
  await d.getByRole('button', { name: 'Paga e tira Cartucce · conserva tutti gli esiti', exact: true }).click()
  let state = await read(page); expect(state.pcs[0].classState.shotgun.pending.targets.map((t: { hit: boolean }) => t.hit)).toEqual([true, false, true]); expect(state.pcs[0].classState.shotgun.pending.damage.total).toBe(6)
  await page.reload(); await page.getByRole('button', { name: 'Fucile a Pompa · Cartucce…', exact: true }).click(); d = page.getByRole('dialog'); const hope = (await read(page)).pcs[0].hope
  for (const name of ['Nemico 0', 'Alleato inventato']) { await d.getByRole('checkbox', { name: 'Confermo resistenze, armatura e protezioni del bersaglio; danno non ancora applicato', exact: true }).check(); await d.getByRole('button', { name: `Applica il danno conservato a ${name}`, exact: true }).click() }
  state = await read(page); expect(state.pcs[0].hope).toBe(hope); expect(state.combat.adversaries[1].hpMarked).toBe(0); expect(state.combat.adversaries[0].hpMarked).toBe(2); expect(state.pcs[1].hpMarked).toBeGreaterThan(0); expect(state.pcs[0].classState.shotgun.pending).toBeUndefined()
})

test('Ferri del Mestiere non compaiono in un altro modello', async ({ page }) => {
  await seed(page, { otherFrame: true }); await expect(page.getByRole('button', { name: 'Fucile a Pompa · Cartucce…', exact: true })).toHaveCount(0)
  await page.goto('/#/pg/p/inventario'); await expect(page.getByRole('button', { name: 'Ferri del Mestiere · Dinamite e Lazo…', exact: true })).toHaveCount(0)
})

for (const key of Object.keys(DREAD_ADVANCED_CARDS) as DreadAdvancedMechanic[]) test(`Carta Terrore: comando accessibile ${DREAD_ADVANCED_CARDS[key].name}`, async ({ page }) => {
  await seed(page, { card: key }); const before = await read(page), dialog = await card(page, key)
  await expect(dialog).toBeVisible(); await expect(dialog).not.toContainText('Personaggio non più disponibile'); expect(await read(page)).toEqual(before)
})

test('Avatar: costo prima del tiro, Paura corrente al danno e termine senza Speranza', async ({ page }) => {
  await seed(page, { card: 'dread-dread-avatar', hope: 1, fear: 2 }); const dialog = await card(page, 'dread-dread-avatar')
  await dialog.getByRole('checkbox', { name: 'Confermo 1 Stress per assumere la forma', exact: true }).check(); await dialog.getByRole('button', { name: 'Attiva Avatar del Terrore', exact: true }).click(); await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p'); await d.getByRole('combobox', { name: 'Attacco con arma', exact: true }).selectOption('primary'); await d.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check()
  await d.getByRole('spinbutton', { name: 'Difficoltà', exact: true }).fill('5')
  for (let i = 0; i < 2; i++) {
    await d.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill('2'); await d.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill('8'); await d.getByRole('button', { name: /^Registra il tiro/ }).click()
    const state = await read(page); expect(state.pcs[0].hope).toBe(0)
    if (i === 0) {
      expect(state.pcs[0].effects.some((e: { id: string }) => e.id.includes('active:dread-dread-avatar:'))).toBe(true)
      await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '9')); const changed = await read(page)
      await d.getByRole('button', { name: /^Tira danni/ }).click(); await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(changed)
      await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '3'))
      await d.getByRole('button', { name: /^Tira danni/ }).click(); expect((await read(page)).log.some((e: { text: string }) => e.text.includes('3d6'))).toBe(true)
    } else expect(state.pcs[0].effects.some((e: { id: string }) => e.id.includes('active:dread-dread-avatar:'))).toBe(false)
  }
})

test('Padronanza: bonus prima dell’azione e uso per riposo senza sottrarre Paura', async ({ page }) => {
  await seed(page, { card: 'dread-dread-mastery', fear: 4 }); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p'); await d.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check(); await d.getByRole('checkbox', { name: 'Padronanza del Terrore · bonus pari alla Paura prima di questo tiro azione, 1/riposo', exact: true }).check()
  await d.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill('8'); await d.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill('2'); await d.getByRole('button', { name: /^Registra il tiro/ }).click()
  const state = await read(page); expect(state.lastRoll.total).toBe(14); expect(state.fear).toBe(4); expect(state.pcs[0].resources.find((r: { id: string }) => r.id.endsWith('use:dread-dread-mastery')).current).toBe(0)
})

test('Folgore: dadi salvati, ripresa dopo ricarica e premio ordinario una sola volta', async ({ page }, info) => {
  await seed(page, { card: 'dread-withering-bolt', hope: 3 }); let d = await card(page, 'dread-withering-bolt')
  await d.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('e0'); await d.getByRole('checkbox', { name: 'Il GM conferma la portata: Lontana', exact: true }).check(); await d.getByRole('checkbox', { name: 'Dadi Dualità fisici al tavolo', exact: true }).check()
  await d.getByRole('spinbutton', { name: 'Speranza d12', exact: true }).fill('8'); await d.getByRole('spinbutton', { name: 'Paura d12', exact: true }).fill('2'); await d.getByRole('checkbox', { name: 'Confermo un nuovo tiro e i presupposti specifici della carta', exact: true }).check()
  await d.getByRole('button', { name: 'Paga i costi iniziali e salva il tiro', exact: true }).click()
  let state = await read(page); expect(state.pcs[0].hope).toBe(3); expect(state.pcs[0].classState.dreadSpells.pending.roll.total).toBe(12)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`terrore-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await page.reload(); d = await card(page, 'dread-withering-bolt'); await page.evaluate(() => { Math.random = () => 0.999 })
  await d.getByRole('textbox', { name: /^Dadi danno fisici/ }).fill('5'); await d.getByRole('checkbox', { name: 'Confermo resistenze, reazioni e conseguenze non ancora applicate', exact: true }).check(); await d.getByRole('button', { name: 'Conferma conseguenze dell’incantesimo', exact: true }).click()
  await expect(d).toContainText('Conseguenza registrata'); state = await read(page)
  expect(state.pcs[0].hope).toBe(4); expect(state.pcs[0].classState.dreadSpells.pending).toBeUndefined(); expect(state.combat.adversaries[0].hpMarked).toBe(2); expect(state.combat.adversaries[0].effects.some((e: { id: string }) => e.id.startsWith('dread:withering:'))).toBe(true)
})

test('Foschia: alleato immune al danno fisico, il tiratore termina soltanto la propria incorporeità', async ({ page }) => {
  await seed(page, { card: 'dread-spectral-mist', hope: 3 }); const mist = await card(page, 'dread-spectral-mist')
  await mist.getByRole('checkbox', { name: 'Alleato inventato', exact: true }).check(); await mist.getByRole('checkbox', { name: 'Confermo alleati entro Ravvicinata e costo di 2 Speranze', exact: true }).check(); await mist.getByRole('button', { name: 'Evoca Foschia Spettrale', exact: true }).click(); await mist.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/pg/p/equipaggiamento'); await page.getByRole('button', { name: 'Fucile a Pompa · Cartucce…', exact: true }).click(); const d = page.getByRole('dialog')
  await d.getByRole('checkbox', { name: 'Alleato inventato · alleato coinvolto', exact: true }).check(); await d.getByRole('checkbox', { name: 'Dualità tirati al tavolo', exact: true }).check(); await d.getByRole('spinbutton', { name: 'Speranza', exact: true }).fill('8'); await d.getByRole('spinbutton', { name: 'Paura', exact: true }).fill('2')
  await d.getByRole('checkbox', { name: 'Dadi di danno tirati al tavolo', exact: true }).check(); await d.getByRole('textbox', { name: 'Dadi di danno in ordine, separati da spazi (senza bonus fissi o massimo critico)', exact: true }).fill('6'); await d.getByRole('checkbox', { name: 'Confermo identità di Cartucce, fronte, distanza Prossima, tutte le creature nell’area e consenso dei giocatori coinvolti', exact: true }).check(); await d.getByRole('button', { name: 'Paga e tira Cartucce · conserva tutti gli esiti', exact: true }).click()
  await d.getByRole('checkbox', { name: 'Confermo resistenze, armatura e protezioni del bersaglio; danno non ancora applicato', exact: true }).check(); await d.getByRole('button', { name: 'Applica il danno conservato a Alleato inventato', exact: true }).click()
  const state = await read(page); expect(state.pcs[1].hpMarked).toBe(0); expect(state.pcs[0].effects.some((e: { id: string }) => e.id.includes('active:dread-spectral-mist:'))).toBe(false); expect(state.pcs[1].effects.some((e: { id: string }) => e.id.includes('active:dread-spectral-mist:'))).toBe(true)
})

test('Tiro Rapido: paga prima dell’attacco, bonus conservato nei danni senza un secondo costo', async ({ page }) => {
  await seed(page, { oneHand: true }); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); const d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p'); await d.getByRole('combobox', { name: 'Attacco con arma', exact: true }).selectOption('primary'); await d.getByRole('checkbox', { name: /Confermo Tiro Rapido/ }).check(); await d.getByRole('checkbox', { name: 'Dadi tirati al tavolo', exact: true }).check(); await d.getByRole('spinbutton', { name: 'Difficoltà', exact: true }).fill('5'); await d.getByRole('spinbutton', { name: 'Dado Speranza', exact: true }).fill('2'); await d.getByRole('spinbutton', { name: 'Dado Paura', exact: true }).fill('8'); await d.getByRole('button', { name: /^Registra il tiro/ }).click()
  expect((await read(page)).pcs[0].hope).toBe(4); await d.getByRole('button', { name: /^Tira danni/ }).click(); let state = await read(page)
  expect(state.pcs[0].hope).toBe(4); expect(state.log.some((e: { text: string }) => e.text.includes('danni con Primaria inventata') && e.text.includes('= 7'))).toBe(true)
  await d.getByRole('button', { name: /^Tira danni/ }).click(); state = await read(page); expect(state.pcs[0].hope).toBe(4)
})
