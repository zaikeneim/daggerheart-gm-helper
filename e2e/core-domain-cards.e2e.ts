import { expect, type Page, test } from '@playwright/test'

/** Guerriero inventato con Vitalità o Armatura Rinforzata: nomi delle carte, valori e armatura sono dati di prova. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, name: string, level: number) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  const id = await page.evaluate(({ name, level }) => {
    const key = 'daggerheart-gm-helper:pcs', [pc] = JSON.parse(localStorage.getItem(key)!)
    Object.assign(pc, { name: 'Guerriero inventato', classId: 'warrior', subclass: '', level: 5, hpMax: 6, stressMax: 6, resources: [], effects: [],
      armor: { id: 'armor', name: 'Armatura inventata', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 3, feature: '', source: 'custom' },
      domainCards: [{ id: 'card', card: { id: 'raw', name, domain: 'Blade', level, type: 'Ability', recallCost: 0, text: 'Testo inventato.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 }] })
    localStorage.setItem(key, JSON.stringify([pc]))
    return pc.id as string
  }, { name, level })
  await page.goto(`/#/pg/${id}/origini`); await page.reload()
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
}
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])

test('Vitalità: due benefici permanenti e ritiro nello stesso passaggio, conservati dopo il ricaricamento', async ({ page }) => {
  await seed(page, 'Vitalità', 5)
  await page.getByRole('button', { name: 'Vitalità · scegli due benefici permanenti…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Vitalità · due benefici permanenti', exact: true })
  const acquire = d.getByRole('button', { name: 'Acquisisci benefici e ritira Vitalità', exact: true })
  await d.getByLabel('+1 casella Punti Ferita', { exact: true }).check()
  await d.getByLabel('Confermo i due benefici e il ritiro permanente di Vitalità', { exact: true }).check()
  await expect(acquire).toBeDisabled()
  await d.getByLabel('+2 a entrambe le soglie', { exact: true }).check()
  await d.getByLabel('Confermo i due benefici e il ritiro permanente di Vitalità', { exact: true }).check()
  await acquire.click()
  await expect(d).toHaveCount(0)
  await page.reload()
  const pc = await saved(page)
  expect(pc.hpMax).toBe(7); expect(pc.stressMax).toBe(6)
  expect(pc.domainCards[0]).toMatchObject({ permanentVault: true, inLoadout: false })
  expect(pc.resources.map((r: { id: string }) => r.id)).toEqual(['core:vitality:acquired', 'core:vitality:thresholds'])
  await expect(page.getByRole('button', { name: 'Vitalità · scegli due benefici permanenti…', exact: true })).toHaveCount(0)
})

test('Armatura Rinforzata: il bonus calcolato si può escludere se già incluso a mano', async ({ page }) => {
  await seed(page, 'Fortified Armor', 4)
  const manual = page.getByLabel('Bonus di Armatura Rinforzata già incluso manualmente', { exact: true })
  await expect(manual).not.toBeChecked()
  await manual.check()
  await expect.poll(async () => (await saved(page)).resources.some((r: { id: string; current: number }) => r.id === 'core:boost:already-included' && r.current === 1)).toBe(true)
  await page.reload()
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
  await expect(page.getByLabel('Bonus di Armatura Rinforzata già incluso manualmente', { exact: true })).toBeChecked()
  await page.getByLabel('Bonus di Armatura Rinforzata già incluso manualmente', { exact: true }).uncheck()
  await expect.poll(async () => (await saved(page)).resources.some((r: { id: string }) => r.id === 'core:boost:already-included')).toBe(false)
})
