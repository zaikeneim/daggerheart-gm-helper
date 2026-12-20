import { expect, test, type Page } from '@playwright/test'

const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

/** Pagine già indicizzate, con la struttura del manuale italiano: nomi ufficiali, testi inventati. */
const warrior = [
  'SOTTOCLASSI DEL GUERRIERO Scegliete una sottoclasse inventata.',
  'CHIAMATA DEL CORAGGIO Rispondete alla chiamata inventata.',
  'PRIVILEGI BASE Ardore Inventato: Primo privilegio base inventato.',
  'Scudo Fraterno: Secondo privilegio base inventato.',
  'SPECIALIZZAZIONE Tenacia Inventata: Specializzazione inventata del coraggio.',
  'MAESTRIA Stendardo: Maestria inventata del coraggio.',
  'CHIAMATA DELLO STERMINATORE Rispondete a un’altra chiamata inventata.',
  'PRIVILEGI BASE Riserva Inventata: Privilegio base inventato dello sterminatore.',
  'SPECIALIZZAZIONE Lama Doppia: Specializzazione inventata dello sterminatore.',
  'MAESTRIA Grido: Maestria inventata dello sterminatore.',
  'GUERRIERO Presentazione inventata della classe.',
  'PRIVILEGIO DELLA SPERANZA DEL GUERRIERO Nessuna Tregua: Speranza inventata del guerriero.',
  'PRIVILEGI DI CLASSE Attacco di Opportunità Testo inventato dell’attacco.',
  'Addestrato al Combattimento Testo inventato dell’addestramento.',
].join('\n')
const assassin = [
  'ASSASSINO Presentazione inventata della classe.',
  'PRIVILEGIO DELLA SPERANZA DELL’ASSASSINO Determinazione Letale: Speranza inventata dell’assassino.',
  'PRIVILEGI DI CLASSE Marchiare a Morte Testo inventato del marchio.',
  'Entra & Esci Testo inventato della fuga.',
  'SOTTOCLASSI DELL’ASSASSINO Scegliete una gilda inventata.',
  'GILDA DEGLI AVVELENATORI Scegliete la gilda inventata.',
  'TRATTO DA INCANTATORE Conoscenza PRIVILEGI BASE Veleno Inventato: Privilegio base inventato della gilda.',
  '• prima voce inventata',
  'SPECIALIZZAZIONE Antidoto: Specializzazione inventata della gilda.',
  'MAESTRIA Fiala: Maestria inventata della gilda.',
].join('\n')

async function seedBooks(page: Page) {
  await page.goto('/#/pg')
  await page.evaluate(async ([core, hf]) => {
    const request = indexedDB.open('daggerheart-gm-helper-files', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('blobs')
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    const tx = db.transaction('blobs', 'readwrite')
    const put = (key: string, title: string, section: string, text: string) => tx.objectStore('blobs').put(new Blob([JSON.stringify({ lang: 'it', title, pages: [{ page: 1, label: '1', section, text }] })], { type: 'application/json' }), key)
    put('book:index', 'Manuale inventato', 'Classe › Guerriero', core)
    put('book:index:hope-fear', 'Supplemento inventato', 'Classi › Assassino', hf)
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error) })
    db.close()
  }, [warrior, assassin])
  await page.reload()
}

test('privilegi di classe e della sottoclasse dal manuale, per il manuale base e per Hope & Fear', async ({ page }, info) => {
  await seedBooks(page)
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('warrior')
  await page.getByRole('combobox', { name: 'Sottoclasse', exact: true }).selectOption('Chiamata del Coraggio')

  // sezione Classe: privilegi di classe e tappe della sottoclasse, quelle future attenuate
  await page.getByRole('button', { name: 'Classe', exact: true }).click()
  const features = page.getByRole('region', { name: 'Privilegi di classe: Guerriero', exact: true })
  await expect(features).toContainText('Nessuna Tregua')
  await expect(features).toContainText('Speranza inventata del guerriero.')
  await expect(features).toContainText('Attacco di Opportunità: Testo inventato dell’attacco.')
  await expect(features).toContainText('Addestrato al Combattimento: Testo inventato dell’addestramento.')
  const sub = page.getByRole('region', { name: 'Sottoclasse: Chiamata del Coraggio', exact: true })
  await expect(sub).toContainText('Ardore Inventato: Primo privilegio base inventato.')
  await expect(sub).toContainText('Scudo Fraterno: Secondo privilegio base inventato.')
  await expect(sub.locator('.card-locked').first()).toContainText('Non ancora ottenuta')
  await expect(sub.locator('.card-locked')).toHaveCount(2)
  await expect(sub).not.toContainText('sterminatore')
  await page.screenshot({ path: info.outputPath('classe-guerriero.png'), fullPage: true })

  // carte del PG: le tappe della sottoclasse dal manuale, senza carte stampabili
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
  await expect(page.locator('.card-gallery')).toContainText('Primo privilegio base inventato.')
  await expect(page.locator('.card-gallery')).toContainText('Testo inventato dell’attacco.')

  // classe di Hope & Fear, letta dal supplemento
  await page.getByRole('button', { name: 'Scheda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('assassin')
  await page.getByRole('combobox', { name: 'Sottoclasse', exact: true }).selectOption('Gilda degli Avvelenatori')
  await page.getByRole('button', { name: 'Classe', exact: true }).click()
  const hf = page.getByRole('region', { name: 'Privilegi di classe: Assassino', exact: true })
  await expect(hf).toContainText('Determinazione Letale')
  await expect(hf).toContainText('Marchiare a Morte: Testo inventato del marchio.')
  await expect(hf).toContainText('Entra & Esci: Testo inventato della fuga.')
  const guild = page.getByRole('region', { name: 'Sottoclasse: Gilda degli Avvelenatori', exact: true })
  await expect(guild).toContainText('Veleno Inventato: Privilegio base inventato della gilda.')
  await expect(guild).toContainText('• prima voce inventata')
  await page.screenshot({ path: info.outputPath('classe-assassino.png'), fullPage: true })
})

test('senza manuale la sezione Classe mostra i nomi e dice da dove prendere il testo', async ({ page }) => {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('warrior')
  await page.getByRole('button', { name: 'Classe', exact: true }).click()
  const features = page.getByRole('region', { name: 'Privilegi di classe: Guerriero', exact: true })
  await expect(features).toContainText('Attacco di Opportunità')
  await expect(features).toContainText('Importa il manuale')
  await expect(page.getByRole('region', { name: /^Sottoclasse: / })).toContainText('carte stampabili')
})
