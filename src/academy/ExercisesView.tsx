import { useState } from 'react'
import type { SaveAcademy } from './AcademyView.tsx'
import { Citations } from './Citations.tsx'
import { exercises } from './exercises.ts'
import { evaluate, type Exercise } from './learning.ts'
import { LEVELS, type Entry, type Source, type Study } from './model.ts'
import { entryUrl } from './routes.ts'

function Practice({ exercise, lesson, sources, save }: { exercise: Exercise; lesson: Entry; sources: Source[]; save: SaveAcademy }) {
  const [picked, setPicked] = useState<string[]>([])
  const [result, setResult] = useState<ReturnType<typeof evaluate>>()
  const [busy, setBusy] = useState(false)
  const ordered = exercise.mode === 'ordine'
  const multi = exercise.mode === 'multipla'
  const done = async (choice: string[]) => {
    setBusy(true)
    const feedback = evaluate(exercise, choice)
    const saved = await save((next) => {
      const before = next.study.attempts[exercise.id]?.count ?? 0
      next.study.attempts[exercise.id] = { passed: feedback.passed, count: before + 1, date: new Date().toISOString() }
    })
    if (saved) setResult(feedback)
    setBusy(false)
  }
  return <div>
    <p>{exercise.prompt}</p>
    <fieldset disabled={busy || !!result} className="academy-answers">
      <legend>{ordered ? 'Ordina i passaggi' : exercise.mode === 'scenario' ? 'Scegli un approccio' : 'Risposta'}</legend>
      {exercise.choices.map((choice) => ordered
        ? <button type="button" disabled={picked.includes(choice.id)} key={choice.id} onClick={() => setPicked([...picked, choice.id])}>{choice.label}</button>
        : exercise.mode === 'flashcard'
          ? <button type="button" key={choice.id} onClick={() => void done([choice.id])}>{choice.label}</button>
          : <label key={choice.id}><input type={multi ? 'checkbox' : 'radio'} name={exercise.id}
              checked={picked.includes(choice.id)} onChange={(e) => setPicked(multi
                ? e.currentTarget.checked ? [...picked, choice.id] : picked.filter((id) => id !== choice.id)
                : [choice.id])} /> {choice.label}</label>)}
    </fieldset>
    {ordered && picked.length > 0 && <><ol>{picked.map((id) => <li key={id}>{exercise.choices.find((choice) => choice.id === id)?.label}</li>)}</ol>
      {!result && <button className="ghost" onClick={() => setPicked(picked.slice(0, -1))}>Rimuovi l’ultimo passaggio</button>}</>}
    {exercise.mode !== 'flashcard' && !result && <button className="primary" disabled={busy || !picked.length || (ordered && picked.length !== exercise.choices.length)} onClick={() => void done(picked)}>Verifica risposta</button>}
    {result && <div role="status" className="academy-note">
      <strong>{result.passed === true ? 'Risposta corretta' : result.passed === false ? 'Da ripassare' : 'Riscontro didattico'}</strong>
      <ul>{result.feedback.map((text) => <li key={text}>{text}</li>)}</ul>
      <p><a href={entryUrl(lesson.id)}>Ripassa {lesson.title}</a></p><Citations entry={lesson} sources={sources} />
      <button onClick={() => { setPicked([]); setResult(undefined) }}>Riprova</button>
    </div>}
  </div>
}

export function ExercisesView({ study, entries, sources, save }: { study: Study; entries: Entry[]; sources: Source[]; save: SaveAcademy }) {
  const [level, setLevel] = useState('')
  const [review, setReview] = useState(false)
  return <>
    <p>Le domande regolamentari hanno una soluzione verificabile. Gli scenari discutono alternative e conseguenze senza assegnare un voto.</p>
    <div className="academy-filters"><label>Difficoltà <select value={level} onChange={(e) => setLevel(e.currentTarget.value)}>
      <option value="">Tutte</option>{Object.entries(LEVELS).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select></label><label><input type="checkbox" checked={review} onChange={(e) => setReview(e.currentTarget.checked)} /> Solo esercizi da ripassare</label></div>
    {exercises.filter((exercise) => (!level || exercise.level === level) && (!review || study.attempts[exercise.id]?.passed === false)).map((exercise) => {
      const attempt = study.attempts[exercise.id]
      const lesson = entries.find((entry) => entry.id === exercise.lesson)!
      return <details key={exercise.id} className="academy-tile academy-exercise">
        <summary>{exercise.title} <small>{LEVELS[exercise.level]}{attempt && ` · ${attempt.count} tentativi`}</small></summary>
        <Practice exercise={exercise} lesson={lesson} sources={sources} save={save} />
      </details>
    })}
  </>
}
