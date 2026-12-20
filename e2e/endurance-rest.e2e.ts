import { expect, test } from '@playwright/test'
test('Resistenza: riposo annullato intatto, interrotto senza rinnovo, concluso a sei conservando gli assenti', async ({ page }) => {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const k = 'daggerheart-gm-helper:pcs', base = JSON.parse(localStorage.getItem(k)!)[0]
    const a = { ...base, id: 'a', name: 'Ada originale', hpMarked: 2, stressMarked: 3, effects: [{ id: 'journey-endurance', name: 'Viaggio', source: 'Viaggio', expires: 'shortRest', conditions: ['vulnerable'] }, { id: 'other', name: 'Fonte distinta', source: 'Originale', expires: 'manual', conditions: ['vulnerable'] }] }
    localStorage.setItem(k, JSON.stringify([a, { ...base, id: 'outside', name: 'Assente inventato' }]))
    const key = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(key)!)
    c.trackers = [{ id: 'e', name: 'Viaggio', rule: 'endurance', value: 0, perPc: true, pcValues: { a: 0, outside: 4 }, min: 0, max: 6, note: '', sessionReset: 'none' }]
    c.adventures = [{ adventureId: 'synthetic', title: 'Originale', status: 'active', pcIds: ['a'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }]
    localStorage.setItem(key, JSON.stringify(c)); localStorage.setItem('daggerheart-gm-helper:fear', '2')
  })
  await page.goto('/#/sessione'); await page.reload()
  const read = () => page.evaluate(() => ({ pcs: JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!), values: JSON.parse(localStorage.getItem('daggerheart-gm-helper:campaign')!).trackers[0].pcValues, fear: JSON.parse(localStorage.getItem('daggerheart-gm-helper:fear')!) }))
  const before = await read(), d = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read()).toEqual(before)
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  await d.getByRole('checkbox', { name: /^Interrotto/ }).check()
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const interrupted = await read()
  expect(interrupted.values).toEqual({ a: 0, outside: 4 }); expect(interrupted.fear).toBe(2)
  expect(interrupted.pcs[0]).toMatchObject({ hpMarked: 2, stressMarked: 3 }); expect(interrupted.pcs[0].effects.map((e: { id: string }) => e.id)).toEqual(['other'])
  expect(interrupted.pcs[1]).toEqual(before.pcs[1])
  await d.getByLabel('Chiudi', { exact: true }).click()
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  for (const move of ['Prima', 'Seconda']) await d.getByLabel(`${move} mossa di Ada originale`, { exact: true }).selectOption('none')
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const completed = await read(); expect(completed.values).toEqual({ a: 6, outside: 4 }); expect(completed.pcs[1]).toEqual(before.pcs[1])
  await page.reload(); expect((await read()).values).toEqual(completed.values)
})
