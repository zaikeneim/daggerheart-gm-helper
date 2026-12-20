import { expect, test, type Locator, type Page } from '@playwright/test'

const pay = 'L’attaccante segna 1 Stress per ignorare Difensiva'
const melee = 'L’attacco è in Mischia con i bersagli scelti'
const attack = 'Tira attacco (d20)'
const multiProblem = 'Difensiva richiede una risoluzione assistita per bersagli multipli: risolvi i tiri al tavolo.'
const defenderName = 'Artista inventato'
const allyName = 'Alleato inventato'

interface SeedOptions {
  outsideMelee?: boolean
  known?: boolean
  active?: boolean
  lowRank?: boolean
  wrongSubclass?: boolean
  multiclass?: boolean
  magic?: boolean
  enemyStress?: number
  wizard?: boolean
}

async function seed(page: Page, options: SeedOptions = {}) {
  await page.goto('/#/pg'); await page.reload()
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ known = true, active = true, lowRank = false, wrongSubclass = false, multiclass = false, magic = false, enemyStress = 0, wizard = false }) => {
    const key = 'daggerheart-gm-helper:', existing = JSON.parse(localStorage.getItem(`${key}pcs`)!), base = existing[existing.length - 1]
    const weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
    const resource = { id: 'manual', name: 'Risorsa inventata', source: 'GM', max: 3, current: 2, refresh: 'manual' }
    const defender = {
      ...base, id: 'p', name: 'Artista inventato', classId: multiclass ? 'wizard' : 'brawler', subclass: multiclass ? 'Scuola della Conoscenza' : wrongSubclass ? 'Juggernaut' : 'Artista Marziale',
      subclassStage: multiclass ? 'mastery' : 'foundation', level: lowRank ? 1 : multiclass ? 8 : 3, coreRules: 'manual', hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 1, hope: 4, scars: 0,
      evasionBonus: 0, armor: null, armorMarked: 0, conditions: [], effects: [], resources: [resource], classState: {}, domainCards: [], beastform: null, companion: null,
      primaryWeapon: weapon, secondaryWeapon: null, hf: { focus: 3, stances: ['reliable', 'invigorating', ...(known ? ['defensive'] : [])], activeStance: active ? 'defensive' : 'reliable' },
      multiclass: multiclass ? { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: '' } : undefined, advancements: multiclass ? [{ id: 'multiclass', level: 5 }] : [],
      dead: false, unconscious: false, notes: 'Nota originale inventata',
    }
    const ally = { ...base, id: 'q', name: 'Alleato inventato', classId: wizard ? 'wizard' : 'bard', subclass: wizard ? 'Scuola della Conoscenza' : 'Trovatore', coreRules: 'manual', level: 3, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, hope: 4, evasionBonus: 0, armor: null, armorMarked: 0, conditions: [], effects: [], resources: [{ ...resource, id: 'ally-manual' }], classState: {}, hf: {}, domainCards: [], primaryWeapon: weapon, secondaryWeapon: null, beastform: null, companion: null, multiclass: undefined, dead: false, unconscious: false }
    const outside = { ...ally, id: 'outside', name: 'Assente inventato', hope: 1 }
    localStorage.setItem(`${key}pcs`, JSON.stringify([defender, ally, outside]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova inventata', status: 'active', pcIds: ['p', 'q'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    campaign.trackers = []
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 4, difficulty: 12, major: 5, severe: 10, hp: 5, stress: 4, atk: 0, damage: '8', damageType: magic ? 'mag' : 'phy', range: 'Melee', description: 'Descrizione originale inventata', motives: '', attackName: 'Attacco inventato', experiences: [], features: [{ name: 'Azione inventata', kind: 'Action', text: 'Descrizione originale di una caratteristica.', fearCost: 1, stressCost: 1 }, { name: 'Reazione inventata', kind: 'Reaction', text: 'Descrizione originale di una reazione.', fearCost: 0, stressCost: 0 }] }
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, gmActivations: 0, spotlightOwnerId: null, adversaries: [{ id: 'a', label: 'Avversario inventato', template, hpMarked: 1, stressMarked: enemyStress, acted: false, activations: 0, activationOpen: false, defeated: false, tokens: 9, conditions: [], notes: 'Nota originale inventata' }] }))
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
  }, options)
  await page.goto('/#/scontro'); await page.reload()
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Avversario inventato', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Avversario inventato attacca', exact: true })
  await modal.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('p')
  await modal.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  return modal
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), log: JSON.parse(localStorage.getItem(`${key}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
async function dice(modal: Locator, first = '18', second?: string) {
  await modal.getByLabel('Dado attacco', { exact: true }).fill(first)
  if (second !== undefined) await modal.getByLabel('Secondo dado attacco', { exact: true }).fill(second)
}
async function feature(modal: Locator, index: '0' | '1') {
  await modal.getByText('Caratteristica, costi e danni', { exact: true }).click()
  await modal.getByRole('combobox', { name: 'Caratteristica dell’attacco', exact: true }).selectOption(index)
  await modal.getByLabel('Confermo i costi di attivazione della caratteristica', { exact: true }).check()
}
function unchangedPcs(after: Saved, before: Saved) {
  expect(after.pcs).toEqual(before.pcs)
  expect(after.lastRoll).toEqual(before.lastRoll)
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toEqual(before.log.filter((entry: { kind: string }) => entry.kind === 'roll'))
}

test('Difensiva attiva in Mischia impone due d20 e tiene il minore senza costi al difensore', async ({ page }, info) => {
  const modal = await seed(page), before = await read(page)
  await expect(modal.getByLabel(pay, { exact: true })).not.toBeChecked()
  await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toBeVisible()
  await dice(modal, '18', '4')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await modal.screenshot({ path: info.outputPath(`posa-difensiva-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  expect(await read(page)).toEqual(before)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.locator('.dice-result .total').first()).toHaveText('4')
  await expect(modal.getByText(`${defenderName}: mancato · Evasione 10`, { exact: true })).toBeVisible()
  await expect(modal.getByRole('button', { name: 'Tira danni 8', exact: true })).toHaveCount(0)
  const after = await read(page)
  unchangedPcs(after, before)
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 0, hpMarked: 1, tokens: 9, activations: 1 })
  expect(after.fear).toBe(before.fear)
})

test('un vantaggio già scelto annulla Difensiva: un solo d20 e nessuno Stress pagato', async ({ page }) => {
  const modal = await seed(page), before = await read(page)
  await modal.getByRole('button', { name: 'Vantaggio', exact: true }).click()
  await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toHaveCount(0)
  await dice(modal)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.locator('.dice-result .total').first()).toHaveText('18')
  await expect(modal.getByText(`${defenderName}: colpito · Evasione 10`, { exact: true })).toBeVisible()
  const after = await read(page)
  unchangedPcs(after, before)
  expect(after.combat.adversaries[0].stressMarked).toBe(0)
  expect(after.fear).toBe(before.fear)
})

test('lo Stress per ignorare Difensiva si somma al costo della caratteristica nella stessa attivazione', async ({ page }) => {
  const modal = await seed(page), before = await read(page)
  await modal.getByLabel(pay, { exact: true }).check()
  await feature(modal, '0')
  await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toHaveCount(0)
  await dice(modal)
  expect(await read(page)).toEqual(before)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  const after = await read(page)
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 2, hpMarked: 1, tokens: 9, activations: 1 })
  expect(after.combat.gmActivations).toBe(1)
  expect(after.fear).toBe(before.fear - 1)
  unchangedPcs(after, before)
  await expect(modal.locator('.dice-result .total').first()).toHaveText('18')
})

test('saldo insufficiente per i due Stress rifiuta tutto senza PF da traboccamento o Riflettori consumati', async ({ page }) => {
  const modal = await seed(page, { enemyStress: 3 })
  await modal.getByLabel(pay, { exact: true }).check()
  await feature(modal, '0')
  await dice(modal)
  const before = await read(page)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.getByRole('alert')).toContainText('Stress')
  expect(await read(page)).toEqual(before)
  expect(before.combat.adversaries[0]).toMatchObject({ stressMarked: 3, hpMarked: 1, activations: 0, acted: false })
})

test('fuori Mischia, posa inattiva o sconosciuta, rango insufficiente e altra sottoclasse non applicano Difensiva', async ({ page }) => {
  for (const options of [{ outsideMelee: true }, { active: false }, { known: false }, { lowRank: true }, { wrongSubclass: true }]) {
    const modal = await seed(page, options), before = await read(page)
    if ('outsideMelee' in options) await modal.getByLabel(melee, { exact: true }).uncheck()
    await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toHaveCount(0)
    await dice(modal)
    await modal.getByRole('button', { name: attack, exact: true }).click()
    await expect(modal.locator('.dice-result .total').first()).toHaveText('18')
    const after = await read(page)
    unchangedPcs(after, before)
    expect(after.combat.adversaries[0].stressMarked).toBe(0)
  }
})

test('l’Artista Marziale multiclasse conserva Difensiva anche contro un attacco magico in Mischia', async ({ page }) => {
  const modal = await seed(page, { multiclass: true, magic: true }), before = await read(page)
  await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toBeVisible()
  await dice(modal, '18', '4')
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.getByText(`${defenderName}: mancato · Evasione 11`, { exact: true })).toBeVisible()
  const after = await read(page)
  unchangedPcs(after, before)
  expect(after.combat.adversaries[0].stressMarked).toBe(0)
})

test('anche una reazione dell’avversario può pagare Stress senza aprire una nuova attivazione', async ({ page }) => {
  const modal = await seed(page), before = await read(page)
  await feature(modal, '1')
  await modal.getByLabel(pay, { exact: true }).check()
  await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toHaveCount(0)
  await dice(modal)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  const after = await read(page)
  expect(after.combat.adversaries[0]).toMatchObject({ stressMarked: 1, hpMarked: 1, activations: 0, acted: false })
  expect(after.combat.gmActivations).toBe(0)
  expect(after.fear).toBe(before.fear)
  unchangedPcs(after, before)
  await expect(modal.locator('.dice-result .total').first()).toHaveText('18')
})

test('dadi al tavolo incompleti bloccano ogni costo prima del tiro, sia con svantaggio sia pagando Stress', async ({ page }) => {
  const modal = await seed(page)
  await feature(modal, '0')
  await dice(modal)
  const before = await read(page)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.getByRole('alert')).toBeVisible()
  expect(await read(page)).toEqual(before)
  await modal.getByLabel(pay, { exact: true }).check()
  await modal.getByLabel('Dado attacco', { exact: true }).fill('')
  await modal.getByRole('button', { name: attack, exact: true }).click()
  expect(await read(page)).toEqual(before)
  await dice(modal)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  expect((await read(page)).combat.adversaries[0]).toMatchObject({ stressMarked: 2, activations: 1 })
})

test('Non Questa Volta conserva i dadi effettivi del primo attacco e non paga nuovamente Difensiva', async ({ page }) => {
  for (const paidFirst of [false, true]) {
    const modal = await seed(page, { wizard: true })
    await modal.getByLabel(pay, { exact: true }).setChecked(paidFirst)
    await dice(modal, '18', paidFirst ? undefined : '12')
    await modal.getByRole('button', { name: attack, exact: true }).click()
    const before = await read(page)
    expect(before.combat.adversaries[0]).toMatchObject({ stressMarked: Number(paidFirst), activations: 1 })
    // I controlli preparano il prossimo attacco; il rilancio conserva quello già registrato.
    await modal.getByLabel(pay, { exact: true }).setChecked(!paidFirst)
    await modal.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
    const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
    await reaction.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption('q:wizard-attack')
    await reaction.getByLabel('Dadi attacco del rilancio · vuoto per tirare nell’app', { exact: true }).fill(paidFirst ? '4' : '18 4')
    await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
    await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
    await expect(modal.getByText(`${defenderName}: mancato · Evasione 10`, { exact: true })).toBeVisible()
    const after = await read(page)
    expect(after.combat.adversaries[0]).toEqual(before.combat.adversaries[0])
    expect(after.combat.gmActivations).toBe(before.combat.gmActivations)
    expect(after.fear).toBe(before.fear)
    expect(after.pcs[0]).toEqual(before.pcs[0])
    expect(after.pcs[1].hope).toBe(before.pcs[1].hope - 3)
    expect(after.pcs[2]).toEqual(before.pcs[2])
  }
})

test('bersagli multipli con Difensiva in Mischia restano assistiti e non consumano costi, Paura o attivazioni', async ({ page }) => {
  const modal = await seed(page)
  await modal.getByLabel(pay, { exact: true }).check()
  await feature(modal, '0')
  await modal.getByText('Bersagli multipli o Attacco in Massa', { exact: true }).click()
  await modal.getByLabel(`Colpisci anche ${allyName}`, { exact: true }).check()
  await modal.getByLabel('Confermo bersagli, gregari e portata della caratteristica', { exact: true }).check()
  await modal.getByLabel('Dado attacco', { exact: true }).fill('18')
  const before = await read(page)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.getByRole('alert').filter({ hasText: multiProblem }).first()).toHaveText(multiProblem)
  expect(await read(page)).toEqual(before)
})

test('una posa diventata Difensiva solo nel salvataggio blocca anche l’attacco in Mischia che in memoria non la riconosce', async ({ page }) => {
  const modal = await seed(page, { active: false })
  await expect(modal.getByLabel('Secondo dado attacco', { exact: true })).toHaveCount(0)
  await feature(modal, '0')
  await dice(modal)
  const external = await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hf.activeStance = 'defensive'
    const raw = JSON.stringify(pcs)
    localStorage.setItem(key, raw)
    return raw
  })
  const before = await read(page)
  await modal.getByRole('button', { name: attack, exact: true }).click()
  await expect(modal.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
  expect(await read(page)).toEqual(before)
  expect(await page.evaluate(() => localStorage.getItem('daggerheart-gm-helper:pcs'))).toBe(external)
  expect(before.combat.adversaries[0]).toMatchObject({ stressMarked: 0, activations: 0, acted: false })
  expect(before.pcs[0].hf.activeStance).toBe('defensive')
})
