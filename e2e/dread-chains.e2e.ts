import { expect, test, type Locator, type Page } from '@playwright/test'

const title = 'Catene della Sofferenza'
const command = `${title}…`
const binding = `Automatismi verificati · ${title}`
const near = 'Confermo che il bersaglio è entro Ravvicinata'
const apply = 'Incatenare · 2 Stress'
const end = 'Termina le tue Catene'
const privateText = 'PRIVATO: segreto originale delle Catene'
const managedMark = { kind: 'chained', pcId: 'p', source: 'dread-chains' }

async function seed(page: Page, options: { enabled?: boolean; stress?: number; independentMarks?: boolean } = {}) {
  await page.goto('/#/pg'); await page.reload()
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ enabled, stress, independentMarks }) => {
    const key = 'daggerheart-gm-helper:'
    const all = JSON.parse(localStorage.getItem(`${key}pcs`)!), base = all[all.length - 1]
    const card = { id: 'chains-owned', card: { id: 'import-invented-chains', name: 'Catene della Sofferenza', domain: 'Terrore', level: 4, type: 'Spell', recallCost: 2, source: 'import', text: 'Una descrizione originale inventata per questa prova.' }, inLoadout: true, exhausted: false, tokens: 3, ...(enabled ? { mechanic: 'dread-chains' } : {}) }
    const owner = { ...base, id: 'p', name: 'Incantatore inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', coreRules: 'manual', level: 4, spellcastTrait: 'knowledge', hope: 3, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: stress, armor: null, armorMarked: 0, evasionBonus: 0, primaryWeapon: null, secondaryWeapon: null, beastform: null, companion: null, dead: false, unconscious: false, hf: {}, classState: {}, effects: [], items: [], domainCards: [card], resources: [{ id: 'independent', name: 'Risorsa inventata', source: 'GM', current: 2, max: 3, refresh: 'manual' }] }
    const outside = { ...base, id: 'q', name: 'Assente inventato', hope: 5, hpMarked: 2, domainCards: [], resources: [] }
    localStorage.setItem(`${key}pcs`, JSON.stringify([owner, outside]))
    const campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.notes = 'PRIVATO: segreto originale delle Catene'
    campaign.adventures = [{ adventureId: 'synthetic', title: 'Prova originale', status: 'active', pcIds: ['p'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign))
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', activationLimit: 3, difficulty: 12, major: 5, severe: 10, hp: 6, stress: 6, atk: 0, damage: '12', damageType: 'phy', range: 'Melee', description: 'Descrizione originale inventata.', motives: '', attackName: 'Attacco inventato', experiences: [], features: [] }
    const adversaries = ['a', 'b'].map((id) => ({ id, label: `Bersaglio ${id}`, template, hpMarked: 1, stressMarked: 1, acted: false, defeated: false, tokens: 2, conditions: id === 'a' ? ['vulnerable', 'hidden'] : [], effects: [], notes: 'PRIVATO: segreto originale delle Catene', marks: independentMarks ? id === 'a' ? [{ kind: 'chained', pcId: 'p' }, { kind: 'chained', pcId: 'q', source: 'dread-chains' }] : [{ kind: 'chained' }] : [] }))
    localStorage.setItem(`${key}combat`, JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries }))
    localStorage.setItem(`${key}fear`, '4')
    localStorage.setItem(`${key}log`, '[]')
    localStorage.setItem(`${key}lastRoll`, 'null')
    const settings = JSON.parse(localStorage.getItem(`${key}settings`) ?? '{}')
    localStorage.setItem(`${key}settings`, JSON.stringify({ ...settings, massiveDamage: false }))
  }, { enabled: options.enabled ?? true, stress: options.stress ?? 1, independentMarks: options.independentMarks ?? false })
  await page.goto('/#/pg/p/origini'); await page.reload()
}

const read = (page: Page) => page.evaluate(() => {
  const key = 'daggerheart-gm-helper:'
  return { pcs: JSON.parse(localStorage.getItem(`${key}pcs`)!), combat: JSON.parse(localStorage.getItem(`${key}combat`)!), fear: Number(localStorage.getItem(`${key}fear`)), log: JSON.parse(localStorage.getItem(`${key}log`)!), lastRoll: JSON.parse(localStorage.getItem(`${key}lastRoll`)!) }
})
type Saved = Awaited<ReturnType<typeof read>>
type Mark = { kind: string; pcId?: string; source?: string }
const ownMarks = (saved: Saved, id: string) => saved.combat.adversaries.find((enemy: { id: string }) => enemy.id === id).marks.filter((mark: Mark) => mark.kind === 'chained' && mark.pcId === 'p' && mark.source === 'dread-chains')
function noRollOrRewards(after: Saved, before: Saved) {
  expect(after.fear).toBe(before.fear); expect(after.lastRoll).toEqual(before.lastRoll)
  expect(after.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toEqual(before.log.filter((entry: { kind: string }) => entry.kind === 'roll'))
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope)
  expect(after.pcs[0].hpMarked).toBe(before.pcs[0].hpMarked)
  expect(after.pcs[0].domainCards).toEqual(before.pcs[0].domainCards)
  expect(after.pcs[0].resources).toEqual(before.pcs[0].resources)
  expect(after.pcs[1]).toEqual(before.pcs[1])
}
async function open(page: Page) {
  await page.getByRole('button', { name: command, exact: true }).click()
  return page.getByRole('dialog', { name: title, exact: true })
}
async function choose(dialog: Locator, enemyId = 'a') {
  await dialog.getByRole('combobox', { name: 'Bersaglio delle Catene', exact: true }).selectOption(enemyId)
}
async function cast(page: Page, enemyId = 'a') {
  const dialog = await open(page)
  await choose(dialog, enemyId); await dialog.getByRole('checkbox', { name: near, exact: true }).check()
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText(`Bersaglio ${enemyId}`)
  return dialog
}

test('la carta importata richiede opt-in e conserva metadati, segnalini e risorse al reload', async ({ page }) => {
  await seed(page, { enabled: false })
  const before = await read(page)
  await expect(page.getByRole('button', { name: command, exact: true })).toHaveCount(0)
  await page.getByRole('checkbox', { name: binding, exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: `Attivare gli automatismi di ${title}?`, exact: true })
  await expect(confirm).toContainText('senza Tiro Incantesimo')
  await confirm.getByRole('button', { name: 'Attiva automatismi', exact: true }).click()
  const enabled = await read(page)
  expect(enabled.pcs[0].domainCards[0]).toEqual({ ...before.pcs[0].domainCards[0], mechanic: 'dread-chains' })
  expect({ ...enabled.pcs[0], domainCards: before.pcs[0].domainCards }).toEqual(before.pcs[0])
  expect(enabled.pcs[1]).toEqual(before.pcs[1]); expect(enabled.combat).toEqual(before.combat)
  expect(enabled.fear).toBe(before.fear); expect(enabled.lastRoll).toEqual(before.lastRoll)
  expect(enabled.log.filter((entry: { kind: string }) => entry.kind === 'roll')).toHaveLength(0)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: binding, exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: command, exact: true })).toBeEnabled()
  expect((await read(page)).pcs).toEqual(enabled.pcs)
})

test('annullare non scrive e cambiare bersaglio richiede di confermare di nuovo Ravvicinata', async ({ page }) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await expect(dialog.getByRole('combobox', { name: 'Bersaglio delle Catene', exact: true })).toHaveValue('')
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
  await choose(dialog); await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: near, exact: true }).check()
  await choose(dialog, 'b')
  await expect(dialog.getByRole('checkbox', { name: near, exact: true })).not.toBeChecked()
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
})

test('2 Stress applicano soltanto Incatenato senza tiro, premio o Trattenuto; invio unico e dialogo desktop', async ({ page }, info) => {
  await seed(page)
  const before = await read(page), dialog = await open(page)
  await choose(dialog); await dialog.getByRole('checkbox', { name: near, exact: true }).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`catene-della-sofferenza-${width}.png`) })
    const bounds = await dialog.boundingBox()
    expect(bounds).not.toBeNull(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await dialog.getByRole('button', { name: apply, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Bersaglio a')
  const after = await read(page)
  expect(after.pcs[0]).toEqual({ ...before.pcs[0], stressMarked: 3 })
  expect(after.combat.adversaries[0]).toEqual({ ...before.combat.adversaries[0], marks: [managedMark] })
  expect(after.combat.adversaries[1]).toEqual(before.combat.adversaries[1])
  expect(after.combat.resolvedEventIds).toHaveLength(1)
  noRollOrRewards(after, before)
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toHaveCount(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  expect(await read(page)).toEqual(after)
  await page.reload()
  expect(await read(page)).toEqual(after)
})

test('cambiare creatura sposta soltanto le Catene guidate del possessore, conservando cause manuali e altrui', async ({ page }) => {
  await seed(page, { stress: 0, independentMarks: true })
  const before = await read(page), first = await cast(page)
  await first.getByLabel('Chiudi', { exact: true }).click()
  const second = await cast(page, 'b'), after = await read(page)
  expect(after.pcs[0].stressMarked).toBe(4)
  expect(after.combat.adversaries[0]).toEqual(before.combat.adversaries[0])
  expect(after.combat.adversaries[1]).toEqual({ ...before.combat.adversaries[1], marks: [...before.combat.adversaries[1].marks, managedMark] })
  expect(ownMarks(after, 'a')).toHaveLength(0); expect(ownMarks(after, 'b')).toHaveLength(1)
  noRollOrRewards(after, before)
  await second.getByLabel('Chiudi', { exact: true }).click()
})

test('una sola casella Stress libera blocca atomicamente il costo e tutte le Catene', async ({ page }) => {
  await seed(page, { stress: 5, independentMarks: true })
  const before = await read(page), dialog = await open(page)
  await choose(dialog, 'b'); await dialog.getByRole('checkbox', { name: near, exact: true }).check()
  await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
  await expect(dialog.getByRole('alert')).toContainText('Stress')
  expect(await read(page)).toEqual(before)
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await read(page)).toEqual(before)
})

test('una nuova apertura consente un ricast pagato sullo stesso nemico senza duplicare la causa', async ({ page }) => {
  await seed(page, { stress: 0 })
  const before = await read(page), first = await cast(page), applied = await read(page)
  await first.getByLabel('Chiudi', { exact: true }).click()
  const second = await open(page)
  await expect(second.getByRole('checkbox', { name: near, exact: true })).not.toBeChecked()
  await choose(second); await second.getByRole('checkbox', { name: near, exact: true }).check()
  await second.getByRole('button', { name: apply, exact: true }).click()
  await expect(second.getByRole('status')).toContainText('Bersaglio a')
  const recast = await read(page)
  expect(recast.pcs[0].stressMarked).toBe(4)
  expect(recast.combat.adversaries).toEqual(applied.combat.adversaries)
  expect(ownMarks(recast, 'a')).toEqual([managedMark])
  expect(recast.combat.resolvedEventIds).toHaveLength(2)
  expect(new Set(recast.combat.resolvedEventIds).size).toBe(2)
  noRollOrRewards(recast, before)
  await expect(second.getByRole('button', { name: apply, exact: true })).toHaveCount(0)
})

test('terminare le proprie Catene è gratuito e conserva quelle manuali e di un altro possessore', async ({ page }) => {
  await seed(page, { independentMarks: true })
  const original = await read(page), applied = await cast(page)
  await applied.getByLabel('Chiudi', { exact: true }).click()
  const before = await read(page), dialog = await open(page)
  await dialog.getByRole('button', { name: end, exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('termina')
  const after = await read(page)
  expect(after.pcs).toEqual(before.pcs)
  expect(after.combat.adversaries).toEqual(original.combat.adversaries)
  expect(after.combat.resolvedEventIds).toEqual(before.combat.resolvedEventIds)
  noRollOrRewards(after, before)
  await expect(dialog.getByRole('button', { name: end, exact: true })).toHaveCount(0)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  const reopened = await open(page)
  await expect(reopened.getByRole('button', { name: end, exact: true })).toHaveCount(0)
})

test('il danno guidato di un avversario Incatenato segna un solo PF in meno anche con tre cause', async ({ page }) => {
  await seed(page, { independentMarks: true })
  const chains = await cast(page)
  await chains.getByLabel('Chiudi', { exact: true }).click()
  const before = await read(page)
  expect(before.combat.adversaries[0].marks).toHaveLength(3)
  await page.goto('/#/scontro')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Bersaglio a', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const attack = page.getByRole('dialog', { name: 'Bersaglio a attacca', exact: true })
  await attack.getByRole('combobox', { name: 'Bersaglio', exact: true }).selectOption('p')
  await attack.getByRole('checkbox', { name: 'Dado attacco tirato al tavolo', exact: true }).check()
  await attack.getByLabel('Dado attacco', { exact: true }).fill('18')
  await attack.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await attack.getByRole('button', { name: 'Tira danni 12', exact: true }).click()
  await attack.getByRole('button', { name: 'Applica a Incantatore inventato', exact: true }).click()
  const damage = page.getByRole('dialog', { name: 'Danni a Incantatore inventato', exact: true })
  await damage.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(attack.getByRole('button', { name: 'Applicato a Incantatore inventato', exact: true })).toBeDisabled()
  const after = await read(page)
  expect(after.pcs[0].hpMarked).toBe(before.pcs[0].hpMarked + 2)
  expect(after.pcs[0].stressMarked).toBe(before.pcs[0].stressMarked)
  expect(after.pcs[0].hope).toBe(before.pcs[0].hope); expect(after.fear).toBe(before.fear)
  expect(after.combat.adversaries[0].marks).toEqual(before.combat.adversaries[0].marks)
  expect(after.pcs[1]).toEqual(before.pcs[1])
})

test('un salvataggio concorrente dei PG o dello scontro blocca costo e segno senza sovrascrivere dati', async ({ page }) => {
  for (const changed of ['pcs', 'combat'] as const) {
    await seed(page)
    const dialog = await open(page)
    await choose(dialog); await dialog.getByRole('checkbox', { name: near, exact: true }).check()
    await page.evaluate((changed) => {
      const key = `daggerheart-gm-helper:${changed}`, saved = JSON.parse(localStorage.getItem(key)!)
      if (changed === 'pcs') saved[0].hpMarked = 2
      else saved.adversaries[0].notes = 'Modifica esterna originale'
      localStorage.setItem(key, JSON.stringify(saved))
    }, changed)
    const before = await read(page)
    await dialog.getByRole('button', { name: apply, exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('Tavolo modificato in un’altra finestra')
    expect(await read(page)).toEqual(before)
    expect(ownMarks(before, 'a')).toHaveLength(0)
    await page.reload()
    expect(await read(page)).toEqual(before)
  }
})

test('Undo ripristina insieme Stress e Catene; reload e schermo giocatori conservano la riservatezza', async ({ page, context }) => {
  await seed(page, { independentMarks: true })
  const before = await read(page), dialog = await cast(page), applied = await read(page)
  await dialog.getByLabel('Chiudi', { exact: true }).click()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await read(page)).pcs).toEqual(before.pcs)
  const undone = await read(page)
  expect(undone.combat).toEqual(before.combat)
  expect(undone.log).toEqual(expect.arrayContaining(applied.log))
  expect(undone.log.some((entry: { kind: string; text: string }) => entry.kind === 'note' && entry.text.startsWith('Annullato:'))).toBe(true)
  noRollOrRewards(undone, before)
  await page.reload()
  expect(await read(page)).toEqual(undone)
  const reopened = await open(page)
  await expect(reopened.getByRole('checkbox', { name: near, exact: true })).not.toBeChecked()
  await reopened.getByRole('button', { name: 'Annulla', exact: true }).click()
  const players = await context.newPage()
  await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText(privateText)
  await expect(players.getByRole('button', { name: command, exact: true })).toHaveCount(0)
  expect(await read(page)).toEqual(undone)
})

test('annotazioni malformate degli avversari mostrano un errore leggibile senza chiudere Catene o scrivere costi', async ({ page }) => {
  for (const malformed of ['object', 'null-entry'] as const) {
    await seed(page)
    await page.evaluate((malformed) => {
      const key = 'daggerheart-gm-helper:combat', combat = JSON.parse(localStorage.getItem(key)!)
      combat.adversaries[0].marks = malformed === 'object' ? {} : [null]
      localStorage.setItem(key, JSON.stringify(combat))
    }, malformed)
    await page.reload()
    const before = await read(page)
    expect(before.combat.adversaries[0].marks).toEqual(malformed === 'object' ? {} : [null])
    const dialog = await open(page)
    await expect(dialog).toBeVisible()
    await choose(dialog, 'b')
    await dialog.getByRole('checkbox', { name: near, exact: true }).check()
    await expect(dialog.getByRole('alert')).toContainText('Condizioni degli avversari non valide')
    await expect(dialog.getByRole('button', { name: apply, exact: true })).toBeDisabled()
    expect(await read(page)).toEqual(before)
    await dialog.getByRole('button', { name: 'Annulla', exact: true }).click()
    expect(await read(page)).toEqual(before)
  }
})
