import { expect, test, type Page } from '@playwright/test'
import { liveConsole, readLiveGame, seedLiveTable } from './live-fixture.ts'

async function openEnvironment(page: Page) {
  await seedLiveTable(page)
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:'
    const combat = JSON.parse(localStorage.getItem(k + 'combat')!)
    combat.environment = { id: 'synthetic-env', name: 'Tempesta sintetica', tier: 1, type: 'Event', description: 'Un ambiente inventato.', impulses: '', difficulty: 12, potentialAdversaries: '', source: 'custom', features: [{ kind: 'Action', name: 'Mossa sintetica', text: 'Il GM sceglie conto, effetto e rinforzo.', fearCost: 2 }] }
    localStorage.setItem(k + 'combat', JSON.stringify(combat))
    localStorage.setItem(k + 'environments', '[]')
    localStorage.setItem(k + 'adversaries', JSON.stringify([combat.adversaries[0].template]))
    localStorage.setItem(k + 'countdowns', JSON.stringify([{ id: 'env-clock', name: 'Conto sintetico', start: 4, current: 4, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }]))
  })
  await page.reload()
  await page.getByText('Ambiente e strumenti dello scontro', { exact: true }).click()
  await page.getByRole('region', { name: 'Ambiente Tempesta sintetica', exact: true }).getByRole('button', { name: 'Usa mossa (−2)', exact: true }).click()
  const console = liveConsole(page)
  await expect(console.getByRole('heading', { name: 'Mossa ambientale: Mossa sintetica', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return console
}

const clocks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:countdowns')!))

test('ambiente inline: bozza senza spese, collegamenti atomici, ricevuta al reload e nessuna riapplicazione', async ({ page }) => {
  const console = await openEnvironment(page)
  const before = await readLiveGame(page)
  await console.getByRole('combobox', { name: 'Conto collegato', exact: true }).selectOption('env-clock')
  await console.getByRole('combobox', { name: 'Destinatario dell’effetto', exact: true }).selectOption('live-p0')
  await console.getByRole('combobox', { name: 'Condizione ambientale', exact: true }).selectOption('vulnerable')
  await console.getByRole('combobox', { name: 'Avversario collegato da aggiungere', exact: true }).selectOption('live-t')
  await page.keyboard.press('Escape')
  await expect(console).toBeHidden()
  expect(await readLiveGame(page)).toEqual(before)
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(console.getByRole('combobox', { name: 'Conto collegato', exact: true })).toHaveValue('env-clock')
  await console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true }).check()
  await console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true }).click()
  await expect(console.getByRole('status')).toContainText('Mossa ambientale applicata: Mossa sintetica')
  const after = await readLiveGame(page)
  expect(after.fear).toBe(before.fear - 2)
  expect(after.combat.adversaries).toHaveLength(before.combat.adversaries.length + 1)
  expect(after.pcs[0].effects.at(-1)).toMatchObject({ conditions: ['vulnerable'], expires: 'scene' })
  expect((await clocks(page))[0].current).toBe(3)
  expect(after.log.filter((entry: { id: string }) => entry.id.startsWith('environment:'))).toHaveLength(1)
  await page.reload()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(console.getByRole('status')).toContainText('Mossa ambientale applicata: Mossa sintetica')
  await expect(console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true })).toHaveCount(0)
  expect(await readLiveGame(page)).toEqual(after)
})

test('ambiente: una sola unità Undo ripristina risorse, conto ed effetti mantenendo il diario storico', async ({ page }) => {
  const console = await openEnvironment(page)
  const before = await readLiveGame(page)
  await console.getByRole('combobox', { name: 'Conto collegato', exact: true }).selectOption('env-clock')
  await console.getByRole('combobox', { name: 'Destinatario dell’effetto', exact: true }).selectOption('live-p0')
  await console.getByRole('combobox', { name: 'Condizione ambientale', exact: true }).selectOption('vulnerable')
  await console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true }).check()
  await console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true }).click()
  await expect(console.getByRole('status')).toContainText('Mossa ambientale applicata')
  await page.keyboard.press('Control+z')
  const undone = await readLiveGame(page)
  expect(undone.fear).toBe(before.fear)
  expect(undone.pcs).toEqual(before.pcs)
  expect(undone.combat).toEqual(before.combat)
  expect((await clocks(page))[0].current).toBe(4)
  await expect(console).toContainText('Annulla e Ripristina modificano le risorse')
})

test('ambiente: modifica persistita concorrente blocca tutte le conseguenze', async ({ page }) => {
  const console = await openEnvironment(page)
  await console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true }).check()
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:fear', '7'))
  const before = await readLiveGame(page)
  await console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true }).click()
  await expect(console.getByRole('alert')).toContainText('altra finestra')
  expect(await readLiveGame(page)).toEqual(before)
})

test('Tira dadi si riapre dopo la chiusura esplicita della console', async ({ page }) => {
  await seedLiveTable(page)
  const launch = page.getByRole('button', { name: 'Tira dadi', exact: true })
  await launch.click()
  await liveConsole(page).getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Chiudi azione', exact: true }).click()
  await expect(liveConsole(page)).toHaveCount(0)
  await launch.click()
  await expect(liveConsole(page)).toBeVisible()
})

test('ambiente: quota esaurita non produce una ricevuta di conferma', async ({ page }) => {
  const console = await openEnvironment(page)
  await console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true }).check()
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('daggerheart-gm-helper:')) throw new DOMException('Full', 'QuotaExceededError')
      return original.call(this, key, value)
    }
  })
  await console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true }).click()
  await expect(console.getByRole('alert').filter({ hasText: 'Salvataggio fallito' }).first()).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('cuore-della-tavola:table-action')!).receipt)).toBeNull()
  await expect(console.getByRole('status')).toHaveCount(0)
})

test('ambiente da avventura locale: stessa console fuori dalle route live e fonte verificata dopo IndexedDB', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cuore-della-tavola:table-layout', 'compact'))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.goto('/#/campagna/avventura')
  await page.getByRole('button', { name: 'Importa avventura…', exact: true }).first().click()
  const importer = page.getByRole('dialog', { name: 'Importa un’avventura', exact: true })
  await importer.getByText('Come preparare un file per l’import', { exact: true }).click()
  await importer.getByRole('button', { name: 'Prova con l’avventura d’esempio', exact: true }).click()
  await importer.getByRole('button', { name: 'Salva l’avventura', exact: true }).click()
  await importer.getByRole('button', { name: 'Apri l’avventura', exact: true }).click()
  await page.evaluate(() => {
    localStorage.setItem('daggerheart-gm-helper:environments', '[]')
    localStorage.setItem('daggerheart-gm-helper:fear', '12')
  })
  await page.reload()
  await page.getByRole('button', { name: /Apri ambiente .* nella scena/ }).first().click()
  const side = page.getByRole('complementary').filter({ has: page.getByRole('button', { name: /Usa mossa/ }) })
  await side.getByRole('button', { name: /Usa mossa/ }).first().click()
  const console = liveConsole(page)
  await expect(console.getByRole('heading', { name: /Mossa ambientale:/ })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await console.getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.', exact: true }).check()
  await console.getByRole('button', { name: 'Applica mossa e costo insieme', exact: true }).click()
  await expect(console.getByRole('status')).toContainText('Mossa ambientale applicata:')
  await expect(page).toHaveURL(/#\/campagna\/avventura/)
})
