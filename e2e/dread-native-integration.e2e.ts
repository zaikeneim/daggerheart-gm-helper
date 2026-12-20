import { expect, test, type Page } from '@playwright/test'
import { DREAD_ADVANCED_CARDS, type DreadAdvancedMechanic } from '../src/rules/dreadCatalog.ts'

const errors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const list: string[] = []; errors.set(page, list); page.on('pageerror', (e) => list.push(e.message)) })
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))

async function seed(page: Page, keys: DreadAdvancedMechanic[], fear = 4) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ keys, fear, catalog }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const p = { ...base, id: 'p', name: 'Incantatore', classId: 'wizard', subclass: '', coreRules: 'manual', level: 10, proficiency: 1, spellcastTrait: 'knowledge', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, hope: 6, evasion: 10, armor: null, primaryWeapon: null, secondaryWeapon: null, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 2 }, effects: [], resources: [], classState: {}, hf: {}, experiences: [], domainCards: keys.map((key) => { const c = catalog[key]; return { id: key, card: { id: key, name: c.name, domain: 'Dread', level: c.level, type: c.type, recallCost: c.recall, text: 'Testo di prova.', source: 'custom' }, mechanic: key, inLoadout: true, exhausted: false, tokens: 0 } }) }
    const q = { ...p, id: 'q', name: 'Compagno', classId: 'warrior', domainCards: [] }
    const template = { id: 't', name: 'Minaccia', source: 'custom', tier: 1, type: 'Standard', activationLimit: 5, difficulty: 10, major: 10, severe: 20, hp: 10, stress: 4, atk: 0, damage: '21', damageType: 'phy', range: 'Melee', attackName: 'Attacco', description: '', motives: '', features: [], experiences: [] }
    const adversaries = ['a', 'b'].map((id, i) => ({ id, label: i ? 'Stress parziale' : 'Minaccia', template, hpMarked: 0, stressMarked: i ? 3 : 4, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }))
    localStorage.setItem(`${k}pcs`, JSON.stringify([p, q])); localStorage.setItem(`${k}fear`, JSON.stringify(fear))
    localStorage.setItem(`${k}combat`, JSON.stringify({ id: 'c', name: 'Prova', startedAt: 1, environment: null, adversaries }))
  }, { keys, fear, catalog: DREAD_ADVANCED_CARDS })
  await page.reload()
}
const saved = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
async function card(page: Page, key: DreadAdvancedMechanic) {
  await page.goto('/#/pg/p/origini'); await page.getByRole('button', { name: `${DREAD_ADVANCED_CARDS[key].name}…`, exact: true }).click()
  return page.getByRole('dialog', { name: new RegExp(`^${DREAD_ADVANCED_CARDS[key].name}`) })
}
async function enemyAttack(page: Page) {
  await page.goto('/#/scontro')
  await page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Minaccia', exact: true }) }).getByRole('button', { name: 'Attacca', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Minaccia attacca', exact: true })
  await d.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check(); await d.getByLabel('Dado attacco', { exact: true }).fill('13')
  return d
}

test('Folgore: carta, ricarica, attacco nativo, rilanci e consumo soltanto sul colpo confermato', async ({ page }) => {
  await seed(page, ['dread-withering-bolt'])
  const spell = await card(page, 'dread-withering-bolt')
  await spell.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('a')
  await spell.getByLabel('Il GM conferma la portata: Lontana', { exact: true }).check()
  await spell.getByLabel('Dadi Dualità fisici al tavolo', { exact: true }).check()
  await spell.getByLabel('Speranza d12', { exact: true }).fill('8'); await spell.getByLabel('Paura d12', { exact: true }).fill('2')
  await spell.getByLabel('Confermo un nuovo tiro e i presupposti specifici della carta', { exact: true }).check()
  await spell.getByRole('button', { name: 'Paga i costi iniziali e salva il tiro', exact: true }).click()
  await spell.getByRole('textbox', { name: /^Dadi danno fisici/ }).fill('1')
  await spell.getByLabel('Confermo resistenze, reazioni e conseguenze non ancora applicate', { exact: true }).check()
  await spell.getByRole('button', { name: 'Conferma conseguenze dell’incantesimo', exact: true }).click()
  await expect(spell).toContainText('Conseguenza registrata')
  await page.reload()
  const attack = await enemyAttack(page)
  await attack.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  for (let i = 0; i < 2; i++) {
    await attack.getByRole('button', { name: 'Tira danni 21', exact: true }).click()
    await expect(attack.locator('.dice-result .total').last()).toHaveText('11')
    expect((await saved(page)).combat.adversaries[0].effects.some((e: { id: string }) => e.id.startsWith('dread:withering:'))).toBe(true)
  }
  await attack.getByRole('button', { name: 'Applica a Incantatore', exact: true }).click()
  const damage = page.getByRole('dialog', { name: 'Danni a Incantatore', exact: true })
  await damage.getByRole('combobox').filter({ has: page.locator('option[value="immune"]') }).selectOption('immune')
  await damage.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => (await saved(page)).combat.adversaries[0].effects.some((e: { id: string }) => e.id.startsWith('dread:withering:'))).toBe(false)
  expect((await saved(page)).pcs[0].hpMarked).toBe(0)
  await expect(attack.getByRole('button', { name: 'Applicato a Incantatore', exact: true })).toBeDisabled()
  await page.reload(); expect((await saved(page)).combat.adversaries[0].effects).toEqual([])
})

test('Velo: penalità al solo possessore in un attacco condiviso, gettoni conservati dopo ricarica', async ({ page }) => {
  await seed(page, ['dread-liminal-veil'])
  const veil = await card(page, 'dread-liminal-veil')
  await veil.getByLabel('Confermo l’attivazione: 1 Stress, 4 gettoni dalla Paura corrente e utilizzo per riposo', { exact: true }).check()
  await veil.getByRole('button', { name: 'Attiva Velo Liminale', exact: true }).click(); await veil.getByLabel('Chiudi', { exact: true }).click()
  const attack = await enemyAttack(page)
  await attack.getByText('Bersagli multipli o Attacco in Massa', { exact: true }).click()
  await attack.getByLabel('Colpisci anche Compagno', { exact: true }).check()
  await attack.getByLabel('Confermo bersagli, gregari e portata della caratteristica', { exact: true }).check()
  await attack.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await attack.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await reaction.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption('p:liminal-veil')
  await reaction.getByLabel('Gettoni di Velo da spendere', { exact: true }).fill('4')
  await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(attack.getByText('Incantatore: mancato · Evasione 11 · Velo: 13 − 4 = 9', { exact: true })).toBeVisible()
  await expect(attack.getByText('Compagno: colpito · Evasione 11', { exact: true })).toBeVisible()
  await page.reload()
  const state = await saved(page)
  expect(state.pcs[0].resources.find((r: { id: string }) => r.id === 'dread:states:tokens:dread-liminal-veil').current).toBe(0)
  expect(state.pcs.map((p: { hpMarked: number }) => p.hpMarked)).toEqual([0, 0])
})

test('Cooperazione: Padronanza e Avatar pagati una volta, Tormento per autore e bersaglio', async ({ page }, info) => {
  await seed(page, ['dread-dread-mastery', 'dread-liminal-veil', 'dread-dread-avatar', 'dread-invoke-torment'], 2)
  const avatar = await card(page, 'dread-dread-avatar')
  await avatar.getByLabel('Confermo 1 Stress per assumere la forma', { exact: true }).check()
  await avatar.getByRole('button', { name: 'Attiva Avatar del Terrore', exact: true }).click(); await avatar.getByLabel('Chiudi', { exact: true }).click()
  await page.goto('/#/sessione'); await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await d.getByLabel('Modalità', { exact: true }).selectOption('tag'); await d.getByLabel('Difficoltà del tiro', { exact: true }).fill('12')
  await d.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  await d.getByLabel('Padronanza del Terrore 1 · bonus pari alla Paura, una volta per riposo', { exact: true }).check()
  for (const [label, value] of [['Speranza 1', '4'], ['Paura 1', '8'], ['Speranza 2', '2'], ['Paura 2', '8']]) await d.getByLabel(label, { exact: true }).fill(value)
  await d.getByLabel('Confermo collaborazione, portata e presupposti narrativi', { exact: true }).check()
  await d.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  await expect(d.getByText('Leader: 14', { exact: true })).toBeVisible()
  await d.getByRole('checkbox', { name: 'Padronanza · Incantatore: 2 Stress per impedire la propria Paura, solo sul successo con Paura', exact: true }).check()
  await d.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  const state = await saved(page)
  expect(state.fear).toBe(3); expect(state.pcs[0].hope).toBe(2); expect(state.pcs[0].stressMarked).toBe(3)
  expect(state.pcs[0].resources.find((r: { id: string }) => r.id === 'dread:states:use:dread-dread-mastery').current).toBe(0)
  await d.getByLabel('Danni partecipante 1', { exact: true }).fill('10'); await d.getByLabel('Danni partecipante 2', { exact: true }).fill('20')
  await d.getByRole('combobox', { name: 'Bersaglio dei danni · Tormento', exact: true }).selectOption('a')
  await page.evaluate(() => { Math.random = () => 0 })
  await d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()
  await expect(d.getByText('46 danni fisici', { exact: true })).toBeVisible()
  await d.getByRole('combobox', { name: 'Bersaglio dei danni · Tormento', exact: true }).selectOption('b')
  await expect(d.getByText('33 danni fisici', { exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Tira i danni combinati', exact: true }).click()
  await expect(d.getByText('33 danni fisici', { exact: true })).toBeVisible()
  expect(await saved(page)).toEqual(state)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`terrore-cooperativo-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
})
