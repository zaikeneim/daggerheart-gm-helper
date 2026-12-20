import { useState, type FormEvent } from 'react'
import type { Campaign } from '../types.ts'
import type { SaveAcademy } from './AcademyView.tsx'
import { campaignRules } from './learning.ts'
import { INSIGHT_TYPES, type CampaignRuleset, type Entry, type Insight } from './model.ts'
import { entryUrl } from './routes.ts'
import { requireAcademyCampaign } from './campaignIdentity.ts'

export function CampaignAcademy({ campaignId, campaign, rules, catalog, save }: {
  campaignId: string; campaign: Campaign; rules: CampaignRuleset; catalog: Entry[]; save: SaveAcademy
}) {
  const [houseId, setHouseId] = useState('')
  const selected = houseId ? rules.house[houseId]?.at(-1) : undefined
  const [sessionId, setSessionId] = useState('')
  const sessions = campaign.history ?? []
  const history = sessions.find((session) => session.id === sessionId)
  const saveHouse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const title = String(data.get('title') ?? '').trim()
    const text = String(data.get('text') ?? '').trim()
    if (!title || !text) return
    const key = houseId || crypto.randomUUID()
    if (await save((next) => {
      requireAcademyCampaign(campaignId)
      const local = next.campaigns[campaignId] = campaignRules(next, campaignId)
      const log = local.house[key] ?? []
      if (houseId && log.at(-1)?.date !== selected?.date) throw Error('House rule aggiornata in un’altra finestra. Riaprila.')
      local.house[key] = [...log, { title, text, date: new Date().toISOString(), active: data.has('active') }]
    })) { setHouseId(''); form.reset() }
  }
  const saveInsight = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const type = String(data.get('type')) as Insight['type']
    const evidence = String(data.get('evidence') ?? '').trim()
    const lesson = String(data.get('lesson') ?? '')
    if (!history || !INSIGHT_TYPES.includes(type) || !evidence || !catalog.some((entry) => entry.id === lesson)) return
    if (await save((next) => {
      requireAcademyCampaign(campaignId)
      if (type === 'Errore verificato' && !catalog.some((entry) => entry.id === lesson && entry.nature === 'regola' && entry.refs.length)) {
        throw Error('Per segnare un errore verificato scegli una regola con fonte.')
      }
      const local = next.campaigns[campaignId] = campaignRules(next, campaignId)
      local.insights.push({ id: crypto.randomUUID(), session: sessionId, type, evidence, lesson, date: new Date().toISOString() })
    })) form.reset()
  }
  return <div className="academy-stack">
    <p className="academy-note">Campagna attiva <strong>{campaign.name}</strong> · Contenuti privati del GM</p>
    <section className="academy-tile"><h3>Regole opzionali adottate</h3>
      {rules.optional.length === 0 ? <p>Nessuna regola opzionale adottata.</p> : <ul>{rules.optional.map((id) => {
        const rule = catalog.find((entry) => entry.id === id)
        return rule ? <li key={id}><a href={entryUrl(id)}>{rule.title}</a></li> : <li key={id}>Regola archiviata o non disponibile</li>
      })}</ul>}
    </section>
    <section className="academy-tile"><h3>House rules e revisioni</h3>
      <form className="academy-form" key={houseId} onSubmit={(event) => void saveHouse(event)}>
        <label>Titolo house rule<input name="title" defaultValue={selected?.title} required maxLength={140} /></label>
        <label>Testo, motivazione e compromessi<textarea name="text" defaultValue={selected?.text} required maxLength={6000} rows={4} /></label>
        <label><input name="active" type="checkbox" defaultChecked={selected?.active ?? false} /> Applicata in campagna</label>
        <div className="row"><button className="primary">{houseId ? 'Salva nuova revisione' : 'Aggiungi house rule'}</button>
          {houseId && <button type="button" onClick={() => setHouseId('')}>Annulla modifica</button>}</div>
      </form>
      {Object.entries(rules.house).map(([id, log]) => {
        const current = log.at(-1)!
        return <details className="academy-note" key={id}>
          <summary>{current.title} · {current.active ? 'Adottata' : 'Non adottata'}</summary>
          <p className="academy-prewrap">{current.text}</p>
          <button onClick={() => setHouseId(id)}>Modifica house rule</button>
          <ol>{[...log].reverse().map((change, i) => <li key={i}><strong>{change.date.slice(0, 10)} · {change.title}</strong> · {change.active ? 'Adottata' : 'Non adottata'}<p className="academy-prewrap">{change.text}</p></li>)}</ol>
        </details>
      })}
    </section>
    <section className="academy-tile"><h3>Ripasso da una sessione</h3>
      <p>Rivedi una scena dello storico e collega un appunto a una lezione. Classificazione manuale. Nessuna analisi automatica dei partecipanti.</p>
      {sessions.length === 0 ? <p>La campagna non ha sessioni archiviate.</p> : <>
        <label>Sessione archiviata<select value={sessionId} onChange={(e) => setSessionId(e.currentTarget.value)}>
          <option value="">Scegli una sessione</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.session} · {session.title}</option>)}
        </select></label>
        {history && <>
          <details className="academy-note"><summary>Apri riepilogo e note esistenti</summary>
            <p className="academy-prewrap">{history.playerRecap || 'Riepilogo assente.'}</p>
            <p className="academy-prewrap">{history.gmNotes || 'Nessuna nota del GM.'}</p>
            {history.transcript && <p>Trascrizione collegata. Consultala nello storico della campagna e indica qui il momento rilevante.</p>}
          </details>
          <form className="academy-form" key={sessionId} onSubmit={(event) => void saveInsight(event)}>
            <label>Classificazione<select name="type" defaultValue="Informazione insufficiente">
              {INSIGHT_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select></label>
            <label>Evidenza e contesto<textarea name="evidence" required maxLength={4000} rows={3} /></label>
            <label>Lezione consigliata<select name="lesson" required><option value="">Scegli una lezione</option>
              {catalog.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
            </select></label>
            <small>Per un errore verificato, seleziona una regola citata e documenta cosa hai controllato.</small>
            <button className="primary">Salva appunto privato</button>
          </form>
          <ul>{rules.insights.filter((item) => item.session === sessionId).map((item) => <li key={item.id}>
            <strong>{item.type}</strong> · <a href={entryUrl(item.lesson)}>Lezione collegata</a><p className="academy-prewrap">{item.evidence}</p>
          </li>)}</ul>
        </>}
      </>}
    </section>
  </div>
}
