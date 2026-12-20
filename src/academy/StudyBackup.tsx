import { useState, type ChangeEvent } from 'react'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { downloadJson } from '../utils.ts'
import type { SaveAcademy } from './AcademyView.tsx'
import type { Study } from './model.ts'
import { parseStudyBackup } from './studyBackupData.ts'

export function StudyBackup({ study, save }: { study: Study; save: SaveAcademy }) {
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setNotice('')
    setError('')
    try {
      if (file.size > 1024 * 1024) throw Error('Il backup dei progressi supera 1 MiB.')
      const restored = parseStudyBackup(await file.text())
      if (!await confirmDialog({ title: 'Sostituire i progressi?', message: 'Preferiti, cronologia ed esercitazioni correnti verranno sostituiti dai dati del file.', confirmLabel: 'Ripristina', danger: true })) return
      if (await save((next) => { next.study = restored })) setNotice('Progressi ripristinati.')
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Backup non leggibile.') }
  }
  return <section className="academy-tile">
    <h3>Copia di sicurezza dello studio</h3>
    <p>Include lezioni, tentativi e preferiti. Fonti, revisioni e note di campagna hanno archivi separati.</p>
    <div className="academy-form">
      <button onClick={() => downloadJson('daggerheart-academy-progressi.json', { format: 'daggerheart-academy-study', version: 1, study })}>Esporta progressi</button>
      <label>Ripristina progressi da JSON<input type="file" accept=".json,application/json" onChange={(event) => void restore(event)} /></label>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
