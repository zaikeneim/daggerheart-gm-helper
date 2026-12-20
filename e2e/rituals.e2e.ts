import { expect, test, type Locator, type Page } from '@playwright/test'

/** Rituali di Dominio 2.0: personaggi, rituali e riti inventati. */
type Mode = 'none' | 'solo' | 'group' | 'preparing' | 'legacy'
async function seed(page: Page, mode: Mode = 'solo') {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((mode) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    // Mago (Codice, Splendore) e Consacrato (Splendore, Valore): condividono Splendore
    const p = { ...base, id: 'p', name: 'Celebrante inventato', level: 5, coreRules: 'manual', classId: 'wizard', spellcastTrait: 'knowledge', subclass: '', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, hope: 3, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, effects: [], resources: [], classState: {}, hf: {}, dead: false, unconscious: false, weapons: [], armor: null }
    const q = { ...p, id: 'q', name: 'Secondo inventato', classId: 'seraph', spellcastTrait: 'strength', hope: 6, resources: mode === 'group' ? [{ id: 'ritual:catalyst:seed', name: 'Acqua della prima pioggia inventata', source: 'Rituali: catalizzatore', refresh: 'manual', max: 2, current: 2 }] : [] }
    const c = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    c.notes = 'GM_ONLY Rituale inventato'
    c.adventures = [{ adventureId: 'synthetic', title: 'Avventura inventata', status: 'active', pcIds: ['p', 'q'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    delete c.rituals; delete c.domainRituals
    if (mode === 'legacy') c.rituals = { enabled: true, training: [{ pcId: 'p', trait: 'knowledge', learned: ['Ritualismo'], grants: [], arcaneSphere: '' }], rites: [] }
    if (!['none', 'legacy'].includes(mode)) c.domainRituals = {
      enabled: true,
      known: [{ id: 'k', pcId: 'p', name: 'Fonte inventata', domain: 'Splendor', power: mode === 'group' ? 'major' : 'minor', intent: 'Purificare il pozzo', trait: 'knowledge', catalyst: '', origin: mode === 'group' ? 'discovery' : 'creation' }],
      rites: [{ id: 'r', knownId: 'k', leadId: 'p', name: 'Fonte inventata', domain: 'Splendor', power: mode === 'group' ? 'major' : 'minor', area: mode === 'group' ? 'huge' : 'large', intent: 'Purificare il pozzo', targets: 'Il pozzo del villaggio', duration: 'Una settimana', preparations: 'Sale e candele', fearComplication: 'Una presenza ascolta', failureA: 'Il male passa al celebrante', failureB: 'Il pozzo si secca', inConflict: mode === 'preparing', threat: mode === 'preparing' ? 'Arrivano gli inseguitori' : '', preparationDC: 13, confirmed: true, createdAt: 1, progress: mode === 'preparing' ? 1 : 0, consequences: mode === 'preparing' ? 1 : null, consequencePending: false, preparationReceipts: [], status: mode === 'preparing' ? 'preparing' : 'ready', notes: [] }],
    }
    for (const [key, value] of Object.entries({ campaign: c, pcs: [p, q, { ...p, id: 'absent', name: 'Assente inventato' }], fear: 0, log: [], combat: null, lastRoll: mode === 'preparing' ? { who: p.name, total: 14, hope: 2, fear: 12, kind: 'fear', label: 'successo', reaction: false, ts: 2 } : null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, mode)
  await page.goto('/#/campagna/strumenti'); await page.reload()
  await openPanel(page)
}
const openPanel = (page: Page) => page.locator('summary').filter({ hasText: 'Rituali di Dominio' }).first().click()
const saved = (page: Page) => page.evaluate(() => Object.fromEntries(['campaign', 'pcs', 'fear', 'log', 'countdowns', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function open(page: Page) {
  await page.getByRole('button', { name: 'Attiva rito…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Attivazione del rito · Fonte inventata', exact: true })
}
async function physical(dialog: Locator, name: string, hope: number, fear: number) {
  await dialog.getByRole('spinbutton', { name: `Speranza di ${name}`, exact: true }).fill(String(hope))
  await dialog.getByRole('spinbutton', { name: `Paura di ${name}`, exact: true }).fill(String(fear))
}
const confirm = (dialog: Locator) => dialog.getByRole('checkbox', { name: 'Confermo la nuova azione di attivazione del celebrante, i preparativi descritti e le catastrofi annunciate', exact: true }).check()
const pay = (dialog: Locator) => dialog.getByRole('button', { name: 'Paga e fai il Tiro Rituale', exact: true }).click()

test('regola completa leggibile con titoli, tabelle e valori del documento originale', async ({ page }) => {
  await seed(page, 'none')
  const before = await saved(page)
  await page.locator('summary').filter({ hasText: 'Regola completa · Rituali di Dominio 2.0' }).click()
  const rulebook = page.getByRole('region', { name: 'Regola completa dei Rituali di Dominio', exact: true })
  await expect(rulebook.getByRole('heading', { name: 'CONSULTAZIONE RAPIDA — IL RITO IN DIECI PASSI', exact: true })).toBeVisible()
  const groupTable = rulebook.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Solo celebrante', exact: true }) })
  await groupTable.scrollIntoViewIfNeeded()
  await expect(groupTable.getByRole('cell', { name: '91,7%', exact: true })).toBeVisible()
  const results = rulebook.getByRole('heading', { name: 'Risultati delle simulazioni di preparazione', exact: true })
  await results.scrollIntoViewIfNeeded()
  await expect(results).toBeVisible()
  const preparationTable = rulebook.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Azioni medie di preparazione', exact: true }) })
  await expect(preparationTable.getByRole('cell', { name: '3,70', exact: true })).toBeVisible()
  await expect(rulebook).not.toContainText('|:--|')
  await expect(rulebook.locator('pre > code')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  expect(await saved(page)).toEqual(before)
})

test('modulo spento per default; rituale conosciuto, rito, conservazione e privacy', async ({ page, context }) => {
  await seed(page, 'none')
  await expect(page.getByRole('button', { name: 'Nuovo rito', exact: true })).toHaveCount(0)
  const toggle = page.getByRole('checkbox', { name: 'Attiva i Rituali di Dominio per questa campagna', exact: true })
  await expect(toggle).not.toBeChecked(); await toggle.check()
  await page.locator('summary').filter({ hasText: 'Rituali conosciuti' }).click()
  await page.getByRole('button', { name: 'Aggiungi rituale conosciuto · Celebrante inventato', exact: true }).click()
  const knowledge = page.getByRole('dialog', { name: 'Rituale conosciuto · Celebrante inventato', exact: true })
  await knowledge.getByLabel('Nome del rituale', { exact: true }).fill('Sigillo inventato')
  await expect(knowledge.getByRole('combobox', { name: 'Dominio', exact: true })).toHaveValue('Codex')
  // alla creazione solo Minore o Medio
  await expect(knowledge.getByRole('option', { name: /^Maggiore/ })).toHaveJSProperty('disabled', true)
  await knowledge.getByRole('textbox', { name: 'Intento del rituale', exact: true }).fill('Una stanza non si apre senza spezzare il sigillo')
  await knowledge.getByRole('button', { name: 'Salva rituale', exact: true }).click()
  await expect(knowledge).not.toBeVisible()
  await page.getByRole('button', { name: 'Nuovo rito', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Nuovo rito', exact: true })
  await editor.getByRole('combobox', { name: 'Celebrante', exact: true }).selectOption('p')
  await editor.getByRole('combobox', { name: 'Rituale conosciuto', exact: true }).selectOption({ label: 'Sigillo inventato · Codice · Glifismo · Minore' })
  await expect(editor.getByRole('textbox', { name: 'Intento', exact: true })).toHaveValue('Una stanza non si apre senza spezzare il sigillo')
  await editor.getByRole('combobox', { name: 'Area', exact: true }).selectOption('small')
  await expect(editor.getByText('Peso 4 · Difficoltà 11 · 1 Stress')).toBeVisible()
  for (const [label, value] of [['Bersagli', 'La porta della cripta'], ['Durata', 'Una scena'], ['Catastrofe A', 'Il sigillo chiude dentro i PG'], ['Catastrofe B', 'Il sigillo si lega al sangue']]) await editor.getByRole('textbox', { name: label, exact: true }).fill(value)
  await editor.getByRole('checkbox', { name: /^Confermo con il gruppo/ }).check()
  await editor.getByRole('button', { name: 'Conferma il rito', exact: true }).click()
  await expect(editor).not.toBeVisible()
  const before = await saved(page)
  expect(before.campaign.domainRituals.rites[0]).toMatchObject({ name: 'Sigillo inventato', domain: 'Codex', power: 'minor', area: 'small', status: 'ready' })
  await toggle.uncheck(); await expect(page.getByRole('button', { name: 'Attiva rito…', exact: true })).toHaveCount(0)
  await page.reload(); await openPanel(page)
  expect((await saved(page)).campaign.domainRituals.rites).toEqual(before.campaign.domainRituals.rites)
  await page.getByRole('checkbox', { name: 'Attiva i Rituali di Dominio per questa campagna', exact: true }).check()
  await expect(page.getByRole('heading', { name: 'Sigillo inventato', exact: true })).toBeVisible()
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await expect(players.locator('body')).not.toContainText('Sigillo inventato')
})

test('da solo: 2 Speranze per −1 Stress, paga prima dei dadi, ricarica e Annulla conservano il risultato', async ({ page }, info) => {
  await seed(page)
  const before = await saved(page)
  let dialog = await open(page)
  await dialog.getByRole('combobox', { name: 'Riduzione con la Speranza', exact: true }).selectOption('p')
  await dialog.getByRole('checkbox', { name: 'Usa dadi fisici al tavolo', exact: true }).check()
  await physical(dialog, 'Celebrante inventato', 8, 4)
  await expect(dialog.getByRole('region', { name: 'Costi del rito' })).toContainText('Peso 6 · limite 10 (10 del Rango 3) · 1 Stress · Difficoltà 11.')
  await expect(dialog.getByRole('region', { name: 'Costi del rito' })).toContainText('Celebrante inventato: 1 Stress e 2 Speranze.')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await dialog.screenshot({ path: info.outputPath(`ritual-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await confirm(dialog); await pay(dialog)
  const paid = await saved(page)
  expect(paid.pcs[0]).toMatchObject({ hope: 1, stressMarked: 1 })
  expect(paid.campaign.domainRituals.rites[0]).toMatchObject({ status: 'rolled', pending: { weight: 6, stress: 1 } })
  expect(paid.pcs[2]).toEqual(before.pcs[2])
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click(); await page.reload()
  await openPanel(page)
  await page.getByRole('button', { name: 'Riprendi risoluzione', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Attivazione del rito · Fonte inventata', exact: true })
  await expect(dialog.getByRole('button', { name: 'Paga e fai il Tiro Rituale', exact: true })).toHaveCount(0)
  expect((await saved(page)).pcs).toEqual(paid.pcs)
  await dialog.getByRole('button', { name: 'Conferma esito', exact: true }).click()
  const result = await saved(page)
  expect(result.campaign.domainRituals.rites[0]).toMatchObject({ status: 'resolved', resolution: { outcome: 'successHope', text: 'Purificare il pozzo' } })
  expect(result.pcs[0]).toMatchObject({ hope: 2, stressMarked: 1 })
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await page.keyboard.press('Control+z')
  expect((await saved(page)).campaign.domainRituals.rites[0].status).toBe('rolled')
  expect((await saved(page)).pcs).toEqual(paid.pcs)
})

test('co-celebrante con il Dominio, catalizzatore e Tiro d’Azione di Gruppo; un solo avanzamento dei Conti', async ({ page }) => {
  await seed(page, 'group')
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:countdowns', JSON.stringify([{ id: 'ritual-clock', name: 'Villaggio guarito inventato', start: 6, current: 6, mode: 'standard', kind: 'progress', longTerm: false, trigger: 'Il villaggio guarisce', beats: {}, triggeredTimes: 0 }])))
  await page.reload(); await openPanel(page)
  const before = await saved(page), dialog = await open(page)
  // Peso 16 oltre il limite 10 + Coro 1: serve il catalizzatore
  await dialog.getByRole('checkbox', { name: /^Co-celebrante: Secondo inventato/ }).check()
  await expect(dialog.getByRole('region', { name: 'Costi del rito' })).toContainText('oltre il limite')
  const catalyst = dialog.getByRole('combobox', { name: 'Catalizzatore disponibile', exact: true })
  await catalyst.selectOption((await catalyst.locator('option').filter({ hasText: 'Acqua della prima pioggia inventata' }).getAttribute('value'))!)
  await dialog.getByRole('checkbox', { name: 'Il catalizzatore è raro, specifico per questo effetto e verrà consumato', exact: true }).check()
  await expect(dialog.getByRole('spinbutton', { name: 'Stress pagato da Celebrante inventato', exact: true })).toHaveValue('1')
  await expect(dialog.getByRole('spinbutton', { name: 'Stress pagato da Secondo inventato', exact: true })).toHaveValue('1')
  await dialog.getByRole('checkbox', { name: /^Tiro d’Azione di Gruppo/ }).check()
  await dialog.getByRole('checkbox', { name: 'Usa dadi fisici al tavolo', exact: true }).check()
  // celebrante 12 + 4 = 16, reazione 12 + 10 = 22 contro 13: +1, totale 17 contro 17
  await physical(dialog, 'Celebrante inventato', 12, 4); await physical(dialog, 'Secondo inventato', 12, 10)
  await confirm(dialog); await pay(dialog)
  const paid = await saved(page)
  expect(paid.pcs.map((p: { stressMarked: number }) => p.stressMarked)).toEqual([1, 1, 0])
  expect(paid.pcs[1].resources.find((r: { id: string }) => r.id === 'ritual:catalyst:seed').current).toBe(1)
  expect(paid.campaign.domainRituals.rites[0].pending).toMatchObject({ coIds: ['q'], group: true, weight: 8, stress: 2, rolls: [{ total: 17, success: true }, { total: 22, success: true }] })
  await dialog.locator('summary').filter({ hasText: 'Conti da avanzare una sola volta' }).click()
  await dialog.getByRole('checkbox', { name: 'Villaggio guarito inventato', exact: true }).check()
  await dialog.getByRole('button', { name: 'Conferma esito', exact: true }).click()
  const result = await saved(page)
  expect(result.campaign.domainRituals.rites[0].resolution.outcome).toBe('successHope')
  expect(result.pcs.map((p: { hope: number }) => p.hope)).toEqual([4, 6, 3])
  expect(result.pcs[2]).toEqual(before.pcs[2]); expect(result.fear).toBe(0)
  expect(result.countdowns[0]).toMatchObject({ current: 4, triggeredTimes: 0 })
  expect(result.lastRoll).toMatchObject({ who: 'Celebrante inventato', total: 17, hope: 12, fear: 4, kind: 'hope', label: 'Tiro Rituale', reaction: false })
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await page.keyboard.press('Control+z')
  const undone = await saved(page)
  expect(undone.campaign.domainRituals.rites[0]).toEqual(paid.campaign.domainRituals.rites[0])
  expect(undone.pcs).toEqual(paid.pcs); expect(undone.countdowns).toEqual(paid.countdowns); expect(undone.lastRoll).toBeNull()
})

test('preparazione: ultimo progresso e ultima conseguenza insieme; l’evento lascia il rito pronto', async ({ page }) => {
  await seed(page, 'preparing')
  const before = await saved(page)
  await page.getByRole('checkbox', { name: 'Il GM conferma: azione pertinente a questo rito, non ancora contata.', exact: true }).check()
  await page.getByRole('button', { name: 'Registra preparazione', exact: true }).click()
  const prepared = await saved(page)
  expect(prepared.campaign.domainRituals.rites[0]).toMatchObject({ status: 'ready', progress: 0, consequences: 0, consequencePending: true, preparationReceipts: [2] })
  expect(prepared.pcs).toEqual(before.pcs); expect(prepared.fear).toBe(before.fear)
  await expect(page.getByRole('button', { name: 'Attiva rito…', exact: true })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Il GM ha risolto l’evento e conferma che il rito può continuare: il progresso resta.', exact: true }).check()
  await page.getByRole('button', { name: 'Conferma evento e prosegui', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Attiva rito…', exact: true })).toBeEnabled()
  expect((await saved(page)).campaign.domainRituals.rites[0].progress).toBe(0)
})

test('finestra obsoleta blocca prima dei dadi e conserva i costi', async ({ page }) => {
  await seed(page)
  const before = await saved(page), dialog = await open(page)
  await confirm(dialog)
  await page.evaluate(() => { localStorage.setItem('daggerheart-gm-helper:fear', '7'); Math.random = () => { throw new Error('Dadi non autorizzati') } })
  await pay(dialog)
  await expect(dialog.getByRole('alert').last()).toContainText('Tavolo modificato')
  const after = await saved(page)
  expect(after.pcs).toEqual(before.pcs); expect(after.campaign).toEqual(before.campaign); expect(after.fear).toBe(7)
})

test('fallimento con Paura già pagato: scheda cambiata, catastrofe del GM e chiusura manuale', async ({ page }) => {
  await seed(page)
  let dialog = await open(page)
  await dialog.getByRole('checkbox', { name: 'Usa dadi fisici al tavolo', exact: true }).check()
  await physical(dialog, 'Celebrante inventato', 2, 3)
  await confirm(dialog); await pay(dialog)
  const paid = await saved(page)
  expect(paid.pcs[0]).toMatchObject({ stressMarked: 2, hope: 3 })
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await page.evaluate(() => {
    const pcs = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)
    pcs[0].notes = 'Aggiornamento del GM dopo il pagamento rituale'
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify(pcs))
  })
  await page.reload(); await openPanel(page)
  await page.getByRole('button', { name: 'Riprendi risoluzione', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'Attivazione del rito · Fonte inventata', exact: true })
  await expect(dialog.getByRole('status')).toContainText('Le schede dei partecipanti sono cambiate')
  await expect(dialog.getByText(/Contraccolpo solo se la catastrofe colpisce fisicamente: danno Minore/)).toBeVisible()
  await expect(dialog.getByRole('group', { name: 'Il GM sceglie la catastrofe (+1 Paura)', exact: true })).toBeVisible()
  await dialog.getByRole('radio', { name: 'Catastrofe B: Il pozzo si secca', exact: true }).check()
  await expect(dialog.getByRole('button', { name: 'Conferma esito', exact: true })).toBeDisabled()
  const changed = await saved(page)
  await dialog.getByRole('checkbox', { name: /^Effetti ordinari già risolti al tavolo/ }).check()
  await dialog.getByRole('button', { name: 'Conferma esito', exact: true }).click()
  const result = await saved(page)
  expect(result.campaign.domainRituals.rites[0]).toMatchObject({ status: 'resolved', resolution: { outcome: 'failureFear', failureChoice: 'b', text: 'catastrofe B: Il pozzo si secca', manualOrdinary: true } })
  expect(result.pcs).toEqual(changed.pcs); expect(result.fear).toBe(changed.fear)
})

test('i dati dei Rituali 1.1 restano finché il GM non li elimina, con conferma', async ({ page }) => {
  await seed(page, 'legacy')
  await expect(page.getByText(/conserva i dati dei Rituali homebrew 1\.1 \(1 percorsi di formazione, 0 riti\)/)).toBeVisible()
  expect((await saved(page)).campaign.rituals.training).toHaveLength(1)
  await page.getByRole('button', { name: 'Elimina i dati dei Rituali 1.1', exact: true }).click()
  await page.getByRole('alertdialog', { name: 'Eliminare i dati dei Rituali 1.1?', exact: true }).getByRole('button', { name: 'Elimina i dati 1.1', exact: true }).click()
  await expect.poll(async () => (await saved(page)).campaign.rituals).toBeUndefined()
  await expect(page.getByRole('button', { name: 'Elimina i dati dei Rituali 1.1', exact: true })).toHaveCount(0)
})
