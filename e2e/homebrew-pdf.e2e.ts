import { expect, test } from '@playwright/test'

type Item = [x: number, y: number, size: number, text: string]

/** PDF di più pagine con testo Helvetica posizionato: la geometria dei PDF ufficiali, contenuti inventati. */
function pdf(pages: Item[][]): Buffer {
  const esc = (s: string) => s.replace(/[()\\]/g, '\\$&')
  const footer: Item = [27, 21.8, 7, 'Invented Press 2026-01-02 | Prova inventata']
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  const kids: number[] = []
  for (const items of pages) {
    const stream = [...items, footer].map(([x, y, size, text]) => `BT /F1 ${size} Tf ${x} ${y} Td (${esc(text)}) Tj ET`).join('\n')
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`)
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length} 0 R >>`)
    kids.push(objects.length)
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out))
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = Buffer.byteLength(out)
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(out)
}

const sheet: Item[] = [
  [38, 737.4, 17.7, 'TIDE WARDEN'],
  [37.3, 723.3, 10.2, 'Tide & Bone'],
  [40.5, 649.2, 7.2, 'evasion'],
  [44.2, 635.1, 6.5, 'Start at 9'],
  [133.1, 504.9, 9.3, 'hope'],
  [78.5, 491, 6.5, 'Spend a Hope to use an experience or help an ally.'],
  [38.6, 455.2, 7.4, 'Undertow Call.'],
  [89.6, 455.2, 7.4, 'Spend 3 Hope to pull an invented wave'],
  [38.6, 446.3, 7.4, 'toward you.'],
  [115, 418.5, 9.3, 'experience'],
  [105.8, 248.3, 9.3, 'class feature'],
  [38.4, 226.1, 9.3, 'SALT WARD'],
  [38.4, 214.6, 7.4, 'Mark a Stress to raise an invented ward'],
  [38.4, 205.8, 7.4, 'of salt until your next rest.'],
  [291.2, 194.3, 8.5, 'inventory weapon'],
]
const guide: Item[] = [
  [38, 737.4, 17.7, 'TIDE WARDEN'],
  [37.3, 723.3, 10.2, 'Character Guide'],
  [38.2, 697.1, 8.4, 'Suggested Traits'],
  [38.2, 686.5, 7.4, '+2 Instinct, +1 Presence'],
  [94.5, 552, 8.4, 'background questions'],
  [417.3, 552, 8.4, 'connections'],
  [38.9, 514.1, 7.4, 'Which invented tide first spoke'],
  [38.9, 505.5, 7.4, 'your name?'],
  [330, 514.1, 7.4, 'What did I promise you at low tide?'],
  [66.7, 331.7, 9.3, 'Tier 2:'],
]
const subclasses: Item[] = [
  [68.6, 647.9, 8, 'Shell Keeper'],
  [109.6, 637.9, 7, 'Foundation'],
  [81.1, 627, 7, 'SPELLCAST TRAIT: INSTINCT'],
  [47.6, 616.9, 6.8, 'Brine Sense.'],
  [89, 616.9, 6.8, 'You smell invented storms.'],
  [470, 769.7, 10, 'TIDE WARDEN SUBCLASSES'],
]
// «Spell» e «ability» centrate sulle colonne (126 e 306 punti), come nelle carte ufficiali
const cards: Item[] = [
  [56.6, 751.3, 16, '1'],
  [189.5, 749, 10, '2'],
  [119.3, 649.5, 6, 'Spell'],
  [94.5, 634.4, 8, 'Salt LINE'],
  [47.6, 624.5, 6.8, 'Draw an invented line of salt.'],
  [236.1, 751.3, 16, '3'],
  [369, 749, 10, '0'],
  [298.3, 649.5, 6, 'ability'],
  [260, 634.4, 8, 'Tidal step'],
  [227.1, 624.5, 6.8, 'Move with an invented wave.'],
  [540, 769.7, 10, 'TIDE DOMAIN'],
]
const file = { name: 'tide-warden-inventato.pdf', mimeType: 'application/pdf', buffer: pdf([sheet, guide, subclasses, cards]) }

test('PDF homebrew: lingua confermata, classe e carte con immagine nel compendio, reimport senza doppioni', async ({ page }, info) => {
  await page.goto('/#/compendio/carte')
  // in inglese: l'app chiede se proseguire; annullando non si importa nulla
  await page.getByLabel('File da importare').setInputFiles(file)
  const language = page.getByRole('alertdialog', { name: 'Il PDF è in inglese' })
  await expect(language).toBeVisible()
  await language.getByRole('button', { name: 'Annulla' }).click()
  await expect(page.getByRole('dialog', { name: 'Classi e carte homebrew da PDF' })).toHaveCount(0)
  await expect(page.getByText('Nessuna carta dominio', { exact: false })).toBeVisible()

  await page.getByLabel('File da importare').setInputFiles(file)
  await page.getByRole('alertdialog', { name: 'Il PDF è in inglese' }).getByRole('button', { name: 'Prosegui' }).click()
  const preview = page.getByRole('dialog', { name: 'Classi e carte homebrew da PDF' })
  await expect(preview.getByRole('heading', { name: 'Classe: Tide Warden' })).toBeVisible()
  await expect(preview).toContainText('Evasione 9')
  await expect(preview).toContainText('Shell Keeper: Privilegio base')
  await expect(preview.getByRole('heading', { name: 'Carte dominio: 2' })).toBeVisible()
  await expect(preview.getByLabel('Origine')).toHaveValue('Invented Press 2026-01-02')
  await preview.getByLabel('Punti Ferita iniziali').fill('7')
  await page.screenshot({ path: info.outputPath('anteprima.png') })
  await preview.getByRole('button', { name: 'Aggiungi alla libreria' }).click()
  await expect(preview).toHaveCount(0)

  // carte dominio: in griglia l'immagine ritagliata dal PDF prende il posto dell'icona
  const salt = page.locator('article', { hasText: 'Salt Line' })
  await expect(salt.locator('.domain-card-picture img')).toBeVisible()
  expect(await salt.locator('.domain-card-picture img').evaluate((img: HTMLImageElement) => img.naturalWidth > 100 && img.naturalHeight > img.naturalWidth)).toBe(true)
  await page.getByRole('button', { name: 'Elenco' }).click()
  await expect(salt.locator('.domain-card-icon.has-thumb img')).toBeVisible()
  await page.getByRole('button', { name: 'Griglia' }).click()
  await page.screenshot({ path: info.outputPath('carte-con-immagine.png') })

  // classe della casa con PF scelti nell'anteprima
  await page.goto('/#/compendio/classi')
  const tideWarden = page.locator('.card', { has: page.getByRole('heading', { name: 'Tide Warden' }) })
  await expect(tideWarden).toContainText('Tide + Ossa · Evasione 9 · PF 7')
  await expect(tideWarden).toContainText('Speranza: Undertow Call')
  await expect(tideWarden).toContainText('Shell Keeper (Istinto)')

  // reimport dello stesso PDF: aggiorna senza doppioni
  await page.getByLabel('File da importare').setInputFiles(file)
  await page.getByRole('alertdialog', { name: 'Il PDF è in inglese' }).getByRole('button', { name: 'Prosegui' }).click()
  await page.getByRole('dialog', { name: 'Classi e carte homebrew da PDF' }).getByRole('button', { name: 'Aggiungi alla libreria' }).click()
  await page.goto('/#/compendio/carte')
  await expect(page.getByRole('status').filter({ hasText: /^2 carte$/ })).toBeVisible()
  await page.reload()
  await expect(page.locator('article', { hasText: 'Salt Line' }).locator('.domain-card-picture img')).toBeVisible()
  await expect(page.locator('article', { hasText: 'Tidal Step' })).toBeVisible()

  // scheda del PG: la carta homebrew in dotazione mostra la sua immagine anche senza carte stampabili
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  const id = await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', [pc] = JSON.parse(localStorage.getItem(key)!)
    const card = JSON.parse(localStorage.getItem('daggerheart-gm-helper:domainCards')!).find((c: { name: string }) => c.name === 'Salt Line')
    Object.assign(pc, { name: 'Custode inventato', domainCards: [{ id: 'carta', card, inLoadout: true, exhausted: false, tokens: 0 }] })
    localStorage.setItem(key, JSON.stringify([pc]))
    return pc.id as string
  })
  await page.goto(`/#/pg/${id}/origini`)
  await page.reload()
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
  const pictures = page.getByRole('radiogroup', { name: 'Come mostrare le carte' }).getByRole('radio', { name: 'Carte stampabili' })
  await expect(pictures).toBeEnabled()
  await pictures.click()
  await expect(page.getByRole('button', { name: 'Ingrandisci Salt Line' })).toBeVisible()
})
