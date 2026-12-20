import { useState } from 'react'
import { uid, useStore } from '../store/useStore.ts'
import { EMPTY_HOMEBREW, homebrewHints } from '../rules/homebrew.ts'
import { adversariesForPackage, HOME_BREW_FORMAT, homebrewDependencies, mergeHomebrewPackage, readHomebrewPackage, type HomebrewPackage } from '../import/homebrewPackage.ts'
import { pickImportFile } from './importRequest.ts'
import { CustomCardModal } from './pc/DomainCardsPanel.tsx'
import { downloadJson } from '../utils.ts'

export function HomebrewLab() {
  const s = useStore((s) => s), library = s.homebrew ?? EMPTY_HOMEBREW
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [cardDomain, setCardDomain] = useState<string | null>(null)
  const [packId, setPackId] = useState('originali-del-tavolo'), [version, setVersion] = useState('1.0.0'), [author, setAuthor] = useState(''), [notes, setNotes] = useState(''), [deps, setDeps] = useState('[]'), [playtest, setPlaytest] = useState(true)
  const [json, setJson] = useState(''), [original, setOriginal] = useState(false), [confirmed, setConfirmed] = useState(''), [problem, setProblem] = useState('')
  const parsed = json.trim() ? readHomebrewPackage(json) : {}, pack = parsed.pack
  const missing = pack ? homebrewDependencies(pack, library.packages) : []
  const signature = JSON.stringify([json, library, s.customClasses, s.domainCards, s.adversaries])
  const hints = homebrewHints(s.customClasses, library.domains, s.domainCards)
  return <details className="panel stack"><summary><b>Laboratorio homebrew · domini e pacchetti</b></summary><div className="stack">
    <p className="muted">Domini riutilizzabili e contenuti originali condivisi fra le campagne. Costi e utilizzi sono configurabili sulle capacità; il testo non viene eseguito come codice.</p>
    <div className="row"><button className="small" onClick={pickImportFile}>Importa classi e carte da PDF…</button><small className="muted">PDF con l’impaginazione ufficiale (scheda, guida, carte sottoclasse e dominio), come The Void o i materiali fatti col kit homebrew. Testo e immagini restano in questo browser.</small></div>
    <div className="grid cols-2"><section className="card stack"><h3>Domini della casa</h3>
      <label className="field">Nome dominio riutilizzabile<input value={name} onChange={(e) => setName(e.target.value)} /></label><label className="field">Descrizione del dominio<textarea value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      <button className="small" disabled={!name.trim()} onClick={() => { if (library.domains.some((d) => d.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())) return setProblem('Esiste già un dominio con questo nome.'); useStore.setState({ homebrew: { ...library, domains: [...library.domains, { id: uid('custom-domain'), name: name.trim(), description: description.trim() }] } }); setName(''); setDescription(''); setProblem('') }}>Salva dominio</button>
      {library.domains.map((d) => <article className="callout stack tight" key={d.id}><b>{d.name}</b>{d.description && <p>{d.description}</p>}<small>{s.domainCards.filter((c) => c.domain === d.name).length} carte · {s.customClasses.filter((c) => c.domains.includes(d.name)).length} classi</small><button className="small" onClick={() => setCardDomain(d.name)}>Nuova carta in {d.name}…</button></article>)}
    </section><section className="card stack"><h3>Pacchetto di contenuti originali</h3>
      <div className="fields"><label className="field">Identificativo pacchetto<input value={packId} onChange={(e) => setPackId(e.target.value)} /></label><label className="field">Versione del pacchetto<input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" /></label><label className="field">Autore<input value={author} onChange={(e) => setAuthor(e.target.value)} /></label></div>
      <label className="field">Note di playtest<textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label><label><input type="checkbox" checked={playtest} onChange={(e) => setPlaytest(e.target.checked)} />Contenuto di playtest, non regole ufficiali stabili</label><label className="field">Dipendenze JSON · identificativo e minVersion<textarea value={deps} onChange={(e) => setDeps(e.target.value)} placeholder='[{"id":"base-originale","minVersion":"1.0.0"}]' /></label>
      <label><input type="checkbox" checked={original} onChange={(e) => setOriginal(e.target.checked)} />Confermo che domini, classi, carte e avversari della casa sono miei contenuti originali condivisibili</label>
      <button className="small" disabled={!original} onClick={() => { try { const candidate: HomebrewPackage = { format: HOME_BREW_FORMAT, schemaVersion: 1, id: packId, version, author, playtest, notes, dependencies: JSON.parse(deps), domains: library.domains, classes: s.customClasses, cards: s.domainCards.filter((c) => c.source === 'custom'), adversaries: adversariesForPackage(s.adversaries) }; const checked = readHomebrewPackage(JSON.stringify(candidate)); if (!checked.pack) return setProblem(checked.problem!); downloadJson(`${packId}-${version}.dhb.json`, checked.pack); setProblem('') } catch { setProblem('Dipendenze JSON non valide.') } }}>Esporta pacchetto originale</button>
      <small>Esporta soltanto domini, classi, carte e avversari homebrew della casa: niente contenuti importati dai manuali, PG, appunti, ritratti o audio.</small>
    </section></div>
    <details><summary>Importa o aggiorna un pacchetto</summary><div className="stack"><label className="field">JSON del pacchetto homebrew<textarea aria-label="JSON del pacchetto homebrew" rows={7} value={json} onChange={(e) => { setJson(e.target.value); setConfirmed(''); setProblem('') }} /></label>
      {parsed.problem && <p role="alert">{parsed.problem}</p>}
      {pack && <><p>{pack.id} · {pack.version} · {pack.playtest ? 'PLAYTEST' : 'originale'} · {pack.domains.length} domini, {pack.classes.length} classi, {pack.cards.length} carte, {pack.adversaries?.length ?? 0} avversari. Gli identificativi già presenti saranno aggiornati; gli altri contenuti restano.</p>{missing.length > 0 && <p role="alert">Importa prima le dipendenze: {missing.join(', ')}. Non vengono scaricate automaticamente.</p>}<label><input type="checkbox" checked={confirmed === signature} onChange={(e) => setConfirmed(e.target.checked ? signature : '')} />Confermo origine, versione, aggiornamenti e stato di playtest</label><button className="primary" disabled={missing.length > 0 || confirmed !== signature} onClick={() => {
        const fresh = useStore.getState(), local = fresh.homebrew ?? EMPTY_HOMEBREW
        if (JSON.stringify([json, local, fresh.customClasses, fresh.domainCards, fresh.adversaries]) !== confirmed || homebrewDependencies(pack, local.packages).length) return setProblem('Il laboratorio è cambiato: verifica di nuovo il confronto.')
        useStore.setState(mergeHomebrewPackage(fresh, pack))
        fresh.addLog('note', `Pacchetto originale ${pack.id} ${pack.version} importato${pack.playtest ? ' · playtest' : ''}`); setJson(''); setConfirmed(''); setProblem('')
      }}>Applica pacchetto homebrew</button></>}
    </div></details>
    {library.packages.length > 0 && <details><summary>Pacchetti installati · {library.packages.length}</summary>{library.packages.map((p) => <p key={p.id}>{p.id} · {p.version}{p.playtest ? ' · PLAYTEST' : ''}{p.notes ? ` · ${p.notes}` : ''}</p>)}</details>}
    {hints.length > 0 && <details><summary>Avvisi di progettazione · {hints.length} (non bloccanti)</summary><p>Nessun controllo numerico può certificare il bilanciamento: prova frequenza, sinergie e carico del GM al tavolo.</p><ul>{hints.slice(0, 50).map((h) => <li key={h}>{h}</li>)}</ul>{hints.length > 50 && <small>Mostrati i primi 50 avvisi.</small>}</details>}
    {problem && <p role="alert">{problem}</p>}
    {cardDomain !== null && <CustomCardModal defaultDomain={cardDomain} onClose={() => setCardDomain(null)} onSave={(c) => { s.upsertDomainCard(c); setCardDomain(null) }} />}
  </div></details>
}
