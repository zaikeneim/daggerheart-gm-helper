import { useState } from 'react'
import { newNpc, NO_NPCS } from '../rules/npcs.ts'
import { uid, useStore } from '../store/useStore.ts'
import { Field, Modal } from './common.tsx'
import { PortraitField } from './PortraitField.tsx'
import { t } from '../i18n/i18n.ts'

interface Subject { key: string; id: string; kind: 'PG' | 'PNG' | 'avversario'; name: string; portraitKey?: string | null }
/** Solo nome e chiave immagine: mai descrizioni, capacità o appunti nella proiezione. */
export function TablePortraitsDialog({ initial, onClose }: { initial?: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), npcs = useStore((s) => s.campaign.npcs ?? NO_NPCS)
  const adversaries = useStore((s) => s.adversaries), combat = useStore((s) => s.combat)
  const mapKey = useStore((s) => s.campaign.mapKey)
  const [selectedKey, setSelectedKey] = useState(initial ?? ''), [query, setQuery] = useState(''), [name, setName] = useState('')
  const monsters = [...adversaries, ...(combat?.adversaries.map((a) => a.template).filter((a, i, list) => !adversaries.some((x) => x.id === a.id) && list.findIndex((x) => x.id === a.id) === i) ?? [])]
  const subjects: Subject[] = [
    ...pcs.map((p) => ({ key: `pc:${p.id}`, id: p.id, kind: 'PG' as const, name: p.name || t('PG senza nome'), portraitKey: p.portraitKey })),
    ...npcs.map((n) => ({ key: `npc:${n.id}`, id: n.id, kind: 'PNG' as const, name: n.name || t('Creatura senza nome'), portraitKey: n.portraitKey })),
    ...monsters.map((a) => ({ key: `adversary:${a.id}`, id: a.id, kind: 'avversario' as const, name: a.name || t('Mostro senza nome'), portraitKey: a.portraitKey })),
  ]
  const selected = subjects.find((s) => s.key === selectedKey)
  const needle = query.trim().toLocaleLowerCase('it')
  const shown = subjects.filter((s) => s.key === selectedKey || s.name.toLocaleLowerCase('it').includes(needle))
  function create() {
    if (!name.trim()) return
    const s = useStore.getState(), npc = newNpc(uid('npc'), name.trim())
    s.setCampaign({ npcs: [...(s.campaign.npcs ?? []), npc] })
    setSelectedKey(`npc:${npc.id}`); setQuery(''); setName('')
  }
  function image(subject: Subject, portraitKey: string | null) {
    const s = useStore.getState()
    if (subject.kind === 'PG') s.updatePc(subject.id, { portraitKey })
    else if (subject.kind === 'PNG') s.setCampaign({ npcs: (s.campaign.npcs ?? []).map((n) => n.id === subject.id ? { ...n, portraitKey } : n) })
    else {
      const a = s.adversaries.find((a) => a.id === subject.id) ?? s.combat?.adversaries.find((a) => a.template.id === subject.id)?.template
      if (a) s.upsertAdversary({ ...a, portraitKey })
    }
  }
  return <Modal title={t('Immagini al tavolo')} onClose={onClose} wide>
    <p className="muted">{t('PG, PNG e creature, anche senza statistiche. Caricare un’immagine non la rivela: solo «Mostra ai giocatori» invia immagine e nome pubblico. Appunti, motivazioni e schede restano al GM.')}</p>
    <div className="grid cols-2">
      <Field label={t('Cerca soggetto')}><input value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
      <Field label={t('Soggetto')}><select value={selectedKey} onChange={(e) => setSelectedKey(e.target.value)}>
        <option value="">{t('Scegli PG, PNG o mostro…')}</option>
        {shown.map((s) => <option key={s.key} value={s.key}>{s.name} · {s.kind === 'avversario' ? t('Mostro') : s.kind === 'PNG' ? t('PNG / creatura') : t('PG')}{s.portraitKey ? t(' · immagine') : ''}</option>)}
      </select></Field>
    </div>
    {selected ? <PortraitChoice key={selected.key} subject={selected} onChange={(key) => image(selected, key)} /> : <p className="muted">{t('Scegli una voce o creane una qui sotto. Gli omonimi di categorie diverse restano separati.')}</p>}
    <details className="panel flat">
      <summary>{t('Aggiungi PNG o creatura senza scheda di combattimento')}</summary>
      <p className="muted">{t('Crea una voce privata nei PNG della campagna, senza Difficoltà o capacità inventate. Potrai ritrovarla e modificarla in Campagna → PNG.')}</p>
      <Field label={t('Nome di PNG o creatura')}><input value={name} maxLength={160} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') create() }} /></Field>
      <button className="small" disabled={!name.trim()} onClick={create}>{t('Crea voce per l’immagine')}</button>
    </details>
    <div className="row tight">
      {mapKey && <button className="small" onClick={() => useStore.getState().setPlayerScreen({ image: 'map', blackout: false })}>{t('Torna alla mappa')}</button>}
      <button className="small" onClick={onClose}>{t('Chiudi immagini')}</button>
    </div>
  </Modal>
}

function PortraitChoice({ subject, onChange }: { subject: Subject; onChange: (key: string | null) => void }) {
  const [publicName, setPublicName] = useState(subject.name)
  const screen = useStore((s) => s.playerScreen)
  const shown = !!subject.portraitKey && screen.image === 'portrait' && screen.portraitKey === subject.portraitKey
  return <section className="stack tight">
    <Field label={t('Nome da mostrare ai giocatori')}><input value={publicName} maxLength={160} onChange={(e) => setPublicName(e.target.value)} placeholder={t('Vuoto: mostra soltanto l’immagine')} /></Field>
    {shown && screen.portraitName !== publicName.trim() && <button className="small" onClick={() => { const s = useStore.getState(); if (s.playerScreen.image === 'portrait' && s.playerScreen.portraitKey === subject.portraitKey) s.setPlayerScreen({ portraitName: publicName.trim() }) }}>{t('Aggiorna nome sullo schermo')}</button>}
    <PortraitField kind={subject.kind} name={subject.name} publicName={publicName} imageKey={subject.portraitKey} onChange={onChange} />
  </section>
}
