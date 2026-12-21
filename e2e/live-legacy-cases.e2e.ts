import { expect, test, type Locator, type Page } from '@playwright/test'
import { liveConsole } from './live-fixture.ts'

/**
 * Scenari delicati dei test storici (adversary-actions, attack-defenses), ripetuti nella plancia compatta,
 * che è il layout predefinito. Tutti i dati sono inventati.
 */
type Kind = 'relentless' | 'slow' | 'minions' | 'shield'

async function seed(page: Page, kind: Kind) {
  await page.addInitScript(() => localStorage.setItem('cuore-della-tavola:table-layout', 'compact'))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((kind) => {
    const prefix = 'daggerheart-gm-helper:'
    const base = JSON.parse(localStorage.getItem(prefix + 'pcs')!)[0]
    const first = { ...base, id: 'p', name: 'Primo inventato', classId: kind === 'shield' ? 'sorcerer' : 'bard', subclass: kind === 'shield' ? 'Potere Elementale' : 'Trovatore', ...(kind === 'shield' ? { subclassStage: 'specialization', hope: 3, proficiency: 2, stressMax: 3, stressMarked: 0 } : {}), armor: null, armorMarked: 0, evasionBonus: 0 }
    localStorage.setItem(prefix + 'pcs', JSON.stringify([first, { ...first, id: 'q', name: 'Secondo inventato' }]))
    const features = kind === 'relentless'
      ? [{ name: 'Inesorabile (3)', kind: 'Passive', text: 'Capacità inventata.' }, { name: 'Azione inventata', kind: 'Action', text: 'Un effetto inventato.', fearCost: 2, stressCost: 1 }]
      : kind === 'slow' ? [{ name: 'Lento', kind: 'Passive', text: 'Capacità inventata.' }] : []
    const template = { id: 't', name: 'Avversario inventato', source: 'custom', tier: 1, type: kind === 'minions' ? 'Minion' : 'Standard', ...(kind === 'shield' ? { activationLimit: 3 } : {}), difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: kind === 'shield' ? '8' : '1', damageType: 'phy', range: 'Close', description: '', motives: '', attackName: 'Attacco inventato', experiences: [], features }
    const enemy = { id: 'a', label: 'Avversario inventato A', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: kind === 'shield' ? 0 : 8, conditions: [], notes: '' }
    localStorage.setItem(prefix + 'combat', JSON.stringify({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, damageBoost: kind === 'minions' ? 2 : 0, adversaries: kind === 'minions' ? [enemy, { ...enemy, id: 'b', label: 'Avversario inventato B' }] : [enemy] }))
    localStorage.setItem(prefix + 'fear', '4')
  }, kind)
  await page.goto('/#/scontro')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Scontro inventato', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Avversario inventato A PF/ }).click()
  return page.getByRole('region', { name: 'Dettagli attore' })
}

const game = (page: Page) => page.evaluate(() => ({
  combat: JSON.parse(localStorage.getItem('daggerheart-gm-helper:combat')!),
  pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!),
  fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!),
}))

/** Apre la console di attacco dell'avversario A con bersaglio e dado fisico già dichiarati. */
async function attack(page: Page, inspector: Locator, target = 'p', die = '18') {
  await inspector.getByRole('button', { name: 'Attacca', exact: true }).click()
  const console = liveConsole(page)
  await console.getByLabel('Bersaglio', { exact: true }).selectOption(target)
  await console.getByLabel('Dado attacco tirato al tavolo').check()
  await console.getByLabel('Dado attacco', { exact: true }).fill(die)
  return console
}

/** Chiude l'azione in corso: il dialogo di conferma ricorda che costi già applicati restano nel diario. */
async function closeAction(page: Page) {
  await liveConsole(page).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('alertdialog', { name: 'Chiudere l’azione?', exact: true }).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await expect(liveConsole(page)).toBeHidden()
}

async function payFeature(page: Page, inspector: Locator) {
  const feature = inspector.getByRole('button', { name: 'Azione inventata', exact: true })
  if (!(await feature.isVisible())) await inspector.getByText('Usa una caratteristica · costi e Riflettori', { exact: true }).click()
  await feature.click()
  const console = liveConsole(page)
  await console.getByRole('button', { name: 'Risolvi al tavolo · conferma costi' }).click()
  await console.getByLabel('Confermo momento, portata e costi della caratteristica').check()
  await console.getByRole('button', { name: 'Paga tutti i costi e registra' }).click()
  return console
}

test('Inesorabile: Paura e Stress insieme, errore non consuma i Riflettori già pagati', async ({ page }) => {
  const inspector = await seed(page, 'relentless')
  await inspector.getByRole('button', { name: 'Riflettori', exact: true }).click()
  await payFeature(page, inspector)
  expect((await game(page)).fear).toBe(2)
  expect((await game(page)).combat.adversaries[0]).toMatchObject({ activations: 1, stressMarked: 1, activationOpen: false })
  await closeAction(page)
  await inspector.getByRole('button', { name: 'Riflettori', exact: true }).click()
  expect((await game(page)).fear).toBe(1)
  const console = await payFeature(page, inspector)
  await expect(console.getByRole('alert')).toContainText('Servono 2 Paure')
  expect((await game(page)).combat.adversaries[0]).toMatchObject({ activations: 2, stressMarked: 1, activationOpen: true })
  expect((await game(page)).fear).toBe(1)
})

test('Lento conserva la preparazione al turno GM seguente, non usa i segnalini generici', async ({ page }) => {
  const inspector = await seed(page, 'slow')
  await inspector.getByRole('button', { name: 'Riflettori', exact: true }).click()
  await expect(page.getByText('Lento: preparato', { exact: true }).first()).toBeVisible()
  expect((await game(page)).combat.adversaries[0]).toMatchObject({ slowReady: true, tokens: 8, activations: 1 })
  await page.getByRole('button', { name: 'Nuovo turno GM', exact: true }).click()
  const console = await attack(page, inspector)
  await console.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  expect((await game(page)).combat.adversaries[0]).toMatchObject({ slowReady: false, tokens: 8, activations: 1 })
  expect((await game(page)).fear).toBe(4)
})

test('Attacco in Massa somma i gregari e il bonus di preparazione, pagando una sola caratteristica', async ({ page }) => {
  const inspector = await seed(page, 'minions')
  const console = await attack(page, inspector)
  await console.getByText('Bersagli multipli o Attacco in Massa', { exact: true }).click()
  await console.getByLabel('Attacco in Massa · 1 Paura aggiuntiva', { exact: true }).check()
  await console.getByLabel('Avversario inventato B · 0/1 attivazioni', { exact: true }).check()
  await console.getByLabel('Confermo bersagli, gregari e portata della caratteristica').check()
  await console.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  expect((await game(page)).fear).toBe(3)
  expect((await game(page)).combat.adversaries.map((a: { activations: number }) => a.activations)).toEqual([1, 1])
  await console.getByRole('button', { name: 'Tira danni 6', exact: true }).click()
  await expect(console.locator('.dice-result .total').last()).toHaveText('6')
})

test('Scudo della Natura paga Stress e fa mancare soltanto questo attacco, non cambia Evasione permanente', async ({ page }) => {
  const inspector = await seed(page, 'shield')
  const console = await attack(page, inspector, 'p', '12')
  await console.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(console.getByText('Primo inventato: colpito · Evasione 10', { exact: true })).toBeVisible()
  await console.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await reaction.getByRole('combobox', { name: 'Capacità reattiva', exact: true }).selectOption('p:nature-shield')
  await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await reaction.getByLabel('D6 Scudo della Natura · vuoto per tirare nell’app', { exact: true }).fill('4')
  await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(console.getByText('Primo inventato: mancato · Evasione 14', { exact: true })).toBeVisible()
  expect((await game(page)).pcs[0]).toMatchObject({ stressMarked: 1, evasionBonus: 0 })
  await expect(console.getByRole('button', { name: 'Tira danni 8', exact: true })).toHaveCount(0)
  // la console blocca il tiro già fatto: un nuovo attacco è una nuova azione
  await expect(console.getByRole('button', { name: 'Tira attacco (d20)', exact: true })).toBeDisabled()
  await closeAction(page)
  const again = await attack(page, inspector, 'p', '12')
  await again.getByRole('button', { name: 'Tira attacco (d20)', exact: true }).click()
  await expect(again.getByText('Primo inventato: colpito · Evasione 10', { exact: true })).toBeVisible()
  expect((await game(page)).combat.adversaries[0].activations).toBe(2)
})
