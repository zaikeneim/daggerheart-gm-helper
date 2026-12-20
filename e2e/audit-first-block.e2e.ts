import { expect, test, type Page } from '@playwright/test'
import type { ClassId } from '../src/types.ts'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

interface SeedCard { name: string; level: number; type: 'Spell' | 'Ability'; domain?: string; mechanic?: string }
async function seed(page: Page, options: { armor?: string; answers?: number; cards?: SeedCard[]; level?: number; classId?: ClassId; partner?: boolean } = {}) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const key = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${key}pcs`)!)[0]
    const pc = { ...base, id: 'audit-p', name: 'Eroe di prova', classId: options.classId ?? 'wizard', subclass: '', coreRules: 'manual', level: options.level ?? 1, proficiency: 2, spellcastTrait: 'knowledge', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, armorMarked: 0, hope: 5, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 2 }, classState: {}, hf: {}, effects: [], experiences: [], dead: false, unconscious: false, notes: 'NOTA_RISERVATA_AUDIT', armor: { id: 'audit-armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 4, feature: options.armor ?? '' }, resources: [{ id: 'audit-use', name: 'Uso di prova', source: 'Prova', max: 1, current: 0, refresh: 'rest' }], domainCards: (options.cards ?? []).map((card, i) => ({ id: `audit-card-${i}`, card: { id: `raw-${i}`, name: card.name, domain: card.domain ?? 'Dread', level: card.level, type: card.type, recallCost: 1, source: 'import', text: 'Testo importato inventato.' }, inLoadout: true, exhausted: false, tokens: 2, mechanic: card.mechanic })), background: Array.from({ length: options.answers ?? 0 }, (_, i) => ({ id: `manual-${i}`, classId: 'bard', question: `Domanda di prova ${i + 1}`, answer: `Risposta da conservare ${i + 1}` })) }
    const pcs = options.partner ? [pc, { ...pc, id: 'audit-q', name: 'Compagno di prova', domainCards: [], resources: [] }] : [pc]
    const template = { id: 'audit-template', name: 'Minaccia inventata', tier: 1, type: 'Standard', difficulty: 10, major: 5, severe: 10, hp: 8, stress: 6, atk: 0, damage: 'd6', damageType: 'phy', range: 'Melee', attackName: 'Attacco inventato', description: '', motives: '', features: [], experiences: [], source: 'custom' }
    localStorage.setItem(`${key}pcs`, JSON.stringify(pcs))
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'audit-combat', name: 'Scontro di prova', startedAt: 1, environment: null, adversaries: [{ id: 'audit-enemy', label: 'Nemico di prova', template, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] }))
  }, options)
  await page.reload()
}
const read = (page: Page) => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!), log: JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!) }))

test('background oltre 200: modifica, ricarica e PDF conservano l’ultima risposta', async ({ page }) => {
  await seed(page, { answers: 201, classId: 'bard' })
  await page.goto('/#/pg/audit-p/storia')
  await expect(page.getByRole('textbox', { name: 'Risposta 201 · Bardo', exact: true })).toHaveValue('Risposta da conservare 201')
  await page.getByRole('textbox', { name: 'Risposta 1 · Bardo', exact: true }).fill('Risposta modificata')
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Risposta 201 · Bardo', exact: true })).toHaveValue('Risposta da conservare 201')
  expect((await read(page)).pcs[0].background).toHaveLength(201)
  await page.evaluate(() => { window.print = () => { (window as Window & { auditPrint?: string }).auditPrint = document.querySelector('.pc-print')?.textContent ?? '' } })
  await page.getByRole('button', { name: 'Esporta background in PDF…', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stampa', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { auditPrint?: string }).auditPrint)).toContain('Risposta da conservare 201')
  expect(await page.evaluate(() => (window as Window & { auditPrint?: string }).auditPrint)).not.toContain('NOTA_RISERVATA_AUDIT')
})

for (const scenario of [
  { property: 'Fisico', type: 'mag', hp: 3, armor: 0 },
  { property: 'Magico', type: 'phy', hp: 3, armor: 0 },
  { property: 'Rinforzata', type: 'phy', hp: 1, armor: 1 },
]) test(`armatura ${scenario.property}: anteprima e applicazione rispettano la proprietà`, async ({ page }) => {
  await seed(page, { armor: `${scenario.property}: testo inventato.` })
  await page.goto('/#/sessione')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Eroe di prova', exact: true }) })
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Danni a Eroe di prova', exact: true })
  await dialog.getByRole('spinbutton', { name: 'Danno', exact: true }).fill('20')
  await dialog.getByRole('combobox', { name: 'Tipo di danno', exact: true }).selectOption(scenario.type)
  const armor = dialog.getByRole('checkbox', { name: /Segna una Casella Armatura/ })
  if (!scenario.armor) { await expect(armor).toBeDisabled(); await expect(armor).not.toBeChecked() }
  await expect(dialog.getByText(`${scenario.hp} PF`, { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect.poll(async () => { const pc = (await read(page)).pcs[0]; return [pc.hpMarked, pc.armorMarked] }).toEqual([scenario.hp, scenario.armor])
  await page.reload()
  const pc = (await read(page)).pcs[0]
  expect([pc.hpMarked, pc.armorMarked]).toEqual([scenario.hp, scenario.armor])
})

for (const immune of [false, true]) test(`Evocare Orrore in inglese: ${immune ? 'immunità senza reazione' : 'Stress dai PF effettivi'}`, async ({ page }) => {
  await seed(page, { classId: 'witch', level: 9, cards: [{ name: 'Summon Horror', level: 4, type: 'Spell', mechanic: 'dread-summon-horror' }] })
  await page.goto('/#/pg/audit-p/origini')
  await page.getByRole('button', { name: 'Evocare Orrore…', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: /^Evocare Orrore/ })
  await dialog.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('audit-enemy')
  await dialog.getByRole('checkbox', { name: 'Il GM conferma la portata: Lontana', exact: true }).check()
  await dialog.getByRole('checkbox', { name: 'Dadi Dualità fisici al tavolo', exact: true }).check()
  await dialog.getByRole('spinbutton', { name: 'Speranza d12', exact: true }).fill('8')
  await dialog.getByRole('spinbutton', { name: 'Paura d12', exact: true }).fill('4')
  await dialog.getByRole('checkbox', { name: 'Confermo un nuovo tiro e i presupposti specifici della carta', exact: true }).check()
  await dialog.getByRole('button', { name: 'Paga i costi iniziali e salva il tiro', exact: true }).click()
  expect((await read(page)).pcs[0].stressMarked).toBe(1)
  await page.reload()
  await page.getByRole('button', { name: 'Evocare Orrore…', exact: true }).click()
  dialog = page.getByRole('dialog', { name: /^Evocare Orrore/ })
  await dialog.getByRole('textbox', { name: /^Dadi danno fisici/ }).fill('1 1')
  if (immune) {
    await dialog.getByRole('combobox', { name: 'Resistenza ai danni magici', exact: true }).selectOption('immune')
    await expect(dialog.getByRole('combobox', { name: 'Reazione del bersaglio (12)', exact: true })).toBeDisabled()
  } else await dialog.getByRole('combobox', { name: 'Reazione del bersaglio (12)', exact: true }).selectOption('fail')
  await expect(dialog.getByRole('spinbutton', { name: 'Stress se fallisce la Reazione 12', exact: true })).toHaveCount(0)
  await dialog.getByRole('checkbox', { name: 'Confermo resistenze, reazioni e conseguenze non ancora applicate', exact: true }).check()
  await dialog.getByRole('button', { name: 'Conferma conseguenze dell’incantesimo', exact: true }).click()
  await expect.poll(async () => { const enemy = (await read(page)).combat.adversaries[0]; return [enemy.hpMarked, enemy.stressMarked] }).toEqual(immune ? [0, 0] : [1, 1])
  const state = await read(page)
  expect([state.pcs[0].stressMarked, state.pcs[0].hope]).toEqual([1, 6])
  expect(state.pcs[0].classState.dreadSpells.pending).toBeUndefined()
})

test('Tattiche: scelta d20, risultati fisici e conferma unica del Combinato', async ({ page }) => {
  await seed(page, { classId: 'warrior', level: 5, partner: true, cards: [{ name: 'Tactician', domain: 'Bone', level: 3, type: 'Ability' }] })
  await page.goto('/#/sessione')
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  await page.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /Cooperazione/ })
  await dialog.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await dialog.getByRole('checkbox', { name: 'Dadi della Dualità al tavolo', exact: true }).check()
  await expect(dialog.getByRole('spinbutton', { name: 'Speranza 1', exact: true })).toHaveAttribute('max', '12')
  await dialog.getByRole('checkbox', { name: 'Tattiche 1 · Dado Speranza d20 nel Combinato', exact: true }).check()
  await expect(dialog.getByRole('spinbutton', { name: 'Speranza 1', exact: true })).toHaveAttribute('max', '20')
  for (const [name, value] of [['Speranza 1', '19'], ['Paura 1', '2'], ['Speranza 2', '8'], ['Paura 2', '3']]) await dialog.getByRole('spinbutton', { name, exact: true }).fill(value)
  await dialog.getByRole('checkbox', { name: 'Confermo collaborazione, portata e presupposti narrativi', exact: true }).check()
  await dialog.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata', exact: true }).click()
  expect((await read(page)).pcs.map((pc: { hope: number }) => pc.hope)).toEqual([5, 5])
  await expect(dialog.getByText('Eroe di prova: Tattiche · Dado Speranza d20 nel Combinato', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Esito applicato una sola volta', exact: true })).toBeDisabled()
  expect((await read(page)).pcs.map((pc: { hope: number }) => pc.hope)).toEqual([3, 6])
})

test('carte inglesi e tipo vecchio: opt-in esplicito, avviso dell’errata e dati conservati', async ({ page }) => {
  await seed(page, { classId: 'witch', level: 9, cards: [{ name: 'Eldritch Flesh', level: 8, type: 'Spell' }, { name: 'Savor the Anguish', level: 9, type: 'Spell' }] })
  await page.goto('/#/pg/audit-p/origini')
  await expect(page.getByText('Errata: questa carta è una capacità. Gli automatismi seguono il tipo corretto.', { exact: true })).toBeVisible()
  for (const name of ['Carni Innaturali', 'Assaporare l’Angoscia']) {
    const checkbox = page.getByRole('checkbox', { name: `Automatismi verificati · ${name}`, exact: true })
    await expect(checkbox).not.toBeChecked()
    await checkbox.click()
    await page.getByRole('alertdialog', { name: `Attivare gli automatismi di ${name}?`, exact: true }).getByRole('button', { name: 'Attiva automatismi', exact: true }).click()
    await expect(checkbox).toBeChecked()
  }
  await page.reload()
  const pc = (await read(page)).pcs[0]
  expect(pc.domainCards.map((entry: { mechanic: string; tokens: number }) => [entry.mechanic, entry.tokens])).toEqual([['dread-unnatural-flesh', 2], ['dread-savor-anguish', 2]])
  expect(pc.domainCards[1].card).toMatchObject({ name: 'Savor the Anguish', type: 'Spell', text: 'Testo importato inventato.' })
  expect(pc.resources[0].current).toBe(0)
  await expect(page.getByRole('checkbox', { name: 'Automatismi verificati · Assaporare l’Angoscia', exact: true })).toBeChecked()
})
