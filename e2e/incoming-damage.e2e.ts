import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, kind: 'iron' | 'redirect' | 'earth' | 'loyal') {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.evaluate((kind) => {
    const base = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0]
    const armor = { id: 'arm', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 4, baseSevere: 9, feature: '' }
    const p = { ...base, id: 'p', name: 'Eroe inventato', coreRules: 'manual', classId: kind === 'iron' ? 'guardian' : kind === 'earth' ? 'druid' : kind === 'loyal' ? 'ranger' : 'warrior', subclass: kind === 'iron' ? 'Valoroso' : kind === 'earth' ? 'Custode degli Elementi' : kind === 'loyal' ? 'Ferale' : '', subclassStage: 'mastery', armor, hpMarked: kind === 'redirect' ? 4 : kind === 'loyal' ? 5 : 0, stressMax: 3, stressMarked: 0, proficiency: 1, classState: kind === 'earth' ? { channel: { element: 'earth', aura: true, allies: [] } } : {}, ...(kind === 'loyal' ? { companion: { name: 'Compagno inventato', species: '', experiences: [], attack: '', damageType: 'phy', stressMarked: 2, upgrades: [], viciousDie: 0, away: false } } : {}) }
    const g = { ...base, id: 'g', name: 'Protettore inventato', coreRules: 'manual', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery', armor: { ...armor, baseMajor: 9, baseSevere: 19 }, stressMax: 3, stressMarked: 0 }
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify(kind === 'redirect' ? [p, g] : [p]))
  }, kind)
  await page.goto('/#/sessione'); await page.reload()
  return page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Eroe inventato', exact: true }) })
}
const pcs = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
async function damage(page: Page, card: ReturnType<Page['locator']>, amount: string) {
  await card.getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Danni a Eroe inventato', exact: true })
  await modal.getByRole('spinbutton', { name: 'Danno', exact: true }).fill(amount)
  await modal.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  return modal
}

test('Volontà di Ferro: due caselle reali, anteprima, conferma e dialogo desktop leggibile', async ({ page }, info) => {
  const card = await seed(page, 'iron'), modal = await damage(page, card, '10')
  await modal.getByLabel('Volontà di Ferro · seconda Casella Armatura del destinatario', { exact: true }).check()
  await modal.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`protezioni-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  expect((await pcs(page))[0].armorMarked).toBe(0)
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(modal).toHaveCount(0)
  expect((await pcs(page))[0]).toMatchObject({ armorMarked: 2, hpMarked: 1, stressMarked: 0 })
  await page.reload(); expect((await pcs(page))[0].armorMarked).toBe(2)
})

test('Protettore Fedele: conferma obbligatoria e danno sul Guardiano con le sue soglie', async ({ page }) => {
  const card = await seed(page, 'redirect'), modal = await damage(page, card, '10')
  await modal.getByRole('combobox', { name: 'Protettore Fedele · 1 Stress al Guardiano, prende tutto il danno', exact: true }).selectOption('g')
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(modal.getByRole('alert')).toContainText('Conferma')
  expect((await pcs(page))[1].stressMarked).toBe(0)
  await modal.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  const result = await pcs(page)
  expect(result[0].hpMarked).toBe(4); expect(result[1]).toMatchObject({ hpMarked: 1, armorMarked: 1, stressMarked: 1 })
})

test('Dominio di Terra: dadi per i PF effettivi, nessun dado mancante e fine Incanalamento sul Grave', async ({ page }) => {
  const card = await seed(page, 'earth'), modal = await damage(page, card, '11')
  await modal.getByLabel(/Segna una Casella Armatura/).uncheck()
  await modal.getByLabel('Dominio di Terra · un d6 per PF da segnare, ogni 6 evita un PF', { exact: true }).check()
  await modal.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  await expect(modal.getByRole('alert')).toContainText('3 d6')
  expect((await pcs(page))[0].hpMarked).toBe(0)
  await modal.getByLabel('D6 Dominio di Terra · separati da spazi', { exact: true }).fill('6 2 6')
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await pcs(page))[0]).toMatchObject({ hpMarked: 1, armorMarked: 0, classState: { channel: null } })
})

test('Amico Fedele: annullamento e salvataggio del compagno, costo e ricarica distinta', async ({ page }) => {
  const card = await seed(page, 'loyal')
  await card.getByRole('button', { name: 'Amico Fedele · prendi lo Stress…', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Amico Fedele · proteggi il compagno', exact: true })
  await confirm.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect((await pcs(page))[0].stressMarked).toBe(0)
  await card.getByRole('button', { name: 'Amico Fedele · prendi lo Stress…', exact: true }).click()
  await confirm.getByRole('button', { name: 'Segna Stress al Ranger', exact: true }).click()
  expect((await pcs(page))[0]).toMatchObject({ stressMarked: 1, companion: { stressMarked: 2, away: false }, resources: [{ id: 'core:loyal-friend', current: 0 }] })
  await expect(card.getByRole('button', { name: 'Amico Fedele · prendi lo Stress…', exact: true })).toHaveCount(0)
})

test('Amico Fedele in difesa del PG trasferisce il colpo e non perde l’ultimo PF', async ({ page }) => {
  const card = await seed(page, 'loyal'), modal = await damage(page, card, '10')
  await modal.getByLabel('Il danno proviene da un attacco riuscito', { exact: true }).check()
  await modal.getByLabel('Amico Fedele · il compagno entro Prossima prende l’attacco che segnerebbe l’ultimo PF', { exact: true }).check()
  await modal.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await pcs(page))[0]).toMatchObject({ hpMarked: 5, armorMarked: 0, companion: { stressMarked: 3, away: true } })
})

test('un alleato senza armatura può essere protetto con le vere caselle del Guardiano', async ({ page }) => {
  const card = await seed(page, 'redirect')
  await page.evaluate(() => {
    const values = JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)
    values[0].armor = null
    localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify(values))
  })
  await page.reload()
  const modal = await damage(page, card, '10')
  await modal.getByRole('combobox', { name: 'Protettore Fedele · 1 Stress al Guardiano, prende tutto il danno', exact: true }).selectOption('g')
  const armor = modal.getByLabel(/Segna una Casella Armatura/)
  await expect(armor).toBeEnabled()
  await armor.check()
  await modal.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  await modal.getByRole('button', { name: 'Applica', exact: true }).click()
  expect((await pcs(page))[1]).toMatchObject({ hpMarked: 1, armorMarked: 1, stressMarked: 1 })
})
