import { expect, test, type Page } from '@playwright/test'

/** Guida di classe: i consigli della scheda ufficiale applicati a un personaggio nuovo. */
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))
const pcs = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!) as { classId: string; traits: Record<string, number>; primaryWeapon: { name: string } | null; secondaryWeapon: { name: string } | null; armor: { name: string } | null; items: { name: string }[]; inventoryWeapons: { name: string }[] }[])

test('personaggio nuovo: classe Consacrato, guida applicata, scheda aggiornata e salvata', async ({ page }) => {
  await page.goto('/#/pg'); await page.reload()
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.getByRole('combobox', { name: 'Classe', exact: true }).selectOption('seraph')
  await page.getByRole('button', { name: 'Guida di classe…' }).click()
  const d = page.getByRole('dialog', { name: 'Guida di classe · Consacrato', exact: true })
  await expect(d.getByText(/Manuale non importato/)).toBeVisible()
  await d.getByRole('combobox', { name: 'Oggetto di classe', exact: true }).selectOption('1')
  await expect(d.getByRole('list', { name: 'Modifiche della guida' }).getByRole('listitem')).toHaveCount(9)
  await d.getByRole('button', { name: 'Applica la guida', exact: true }).click()
  await expect(d).toBeHidden()
  await expect.poll(async () => (await pcs(page))[0].primaryWeapon?.name).toBe('Ascia Consacrata')
  await page.reload()
  const [pc] = await pcs(page)
  expect(pc.traits).toEqual({ agility: 0, strength: 2, finesse: 0, instinct: 1, presence: 1, knowledge: -1 })
  expect([pc.secondaryWeapon?.name, pc.armor?.name]).toEqual(['Scudo Rotella', 'Cotta di Maglia'])
  expect(pc.items.map((i) => i.name)).toEqual(['Torcia', 'Corda (16 metri)', 'Provviste di base', 'Pozione di Guarigione Minore', 'Simbolo sacro della divinità'])
  // la scheda mostra l'equipaggiamento nuovo; riaprendo la guida non resta nulla da applicare
  await expect(page.getByText('Ascia Consacrata').first()).toBeVisible()
  await page.getByRole('button', { name: 'Guida di classe…' }).click()
  await expect(page.getByRole('button', { name: 'Applica la guida', exact: true })).toBeDisabled()
})
