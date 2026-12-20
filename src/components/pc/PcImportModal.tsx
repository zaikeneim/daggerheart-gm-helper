import { useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { pcsFromBlocks, pcsFromPregens } from '../../import/pcDocuments.ts'
import { readPcSource, type PcSource } from '../../import/pcSources.ts'
import type { CompendiumLibrary } from '../../rules/compendiumMatch.ts'
import { relinkPc, sheetConflict, SheetError, withFreshIds } from '../../rules/pcSheet.ts'
import type { PregenMode } from '../../rules/pregen.ts'
import { pcsOfCampaign } from '../../store/campaignSlots.ts'
import { useStore } from '../../store/useStore.ts'
import type { PC } from '../../types.ts'
import { PregenModePicker } from '../adventure/PregenPanel.tsx'
import { Modal } from '../common.tsx'
import { notify } from '../ui/dialogStore.ts'
import { classInfo } from '../../rules/classes.ts'
import { assignToAdventure } from '../../rules/party.ts'
import type { CampaignAdventure } from '../../types.ts'
import { t } from '../../i18n/i18n.ts'
import { classLabel } from '../../i18n/labels.ts'

const NO_LINKS: CampaignAdventure[] = []

type Decision = 'add' | 'update' | 'copy' | 'skip'
type Source = PcSource | { kind: 'campaign'; fileName: string; pcs: PC[] }

interface Candidate {
  pc: PC
  notes: string[]
  warnings: string[]
  /** PG del gruppo con lo stesso id: si può aggiornare */
  existing: PC | null
  /** PG del gruppo con lo stesso nome ma un altro id */
  namesake: PC | null
  initial: Decision
}

const ACCEPT = '.json,.md,.markdown,.txt,.docx,.pdf'

function candidatesOf(source: Source | null, mode: PregenMode, lib: CompendiumLibrary, party: PC[]): Candidate[] {
  if (!source) return []
  const make = (pc: PC, notes: string[], warnings: string[], fresh: boolean): Candidate => {
    const conflict = sheetConflict(pc, party)
    const existing = fresh ? null : conflict.sameId
    // una scheda tornata da un giocatore aggiorna quella del gruppo; da un backup si aggiunge come copia
    const initial: Decision = existing ? (source.kind === 'sheet' ? 'update' : 'copy') : 'add'
    return { pc, notes, warnings, existing, namesake: conflict.sameName, initial }
  }
  if (source.kind === 'document') {
    return (source.pregens ? pcsFromPregens(source.pregens, mode, lib, source.fileName) : pcsFromBlocks(source.blocks, mode, lib, source.fileName)).map((r) =>
      make(r.pc, [r.fromManual.length ? t('{v} elementi dal manuale', { v: r.fromManual.length }) : '', r.fromDocument.length ? t('{v} dal documento', { v: r.fromDocument.length }) : ''].filter(Boolean), [], true),
    )
  }
  if (source.kind === 'sheet') {
    const stripped = new Set(source.sheet.stripped)
    return source.sheet.pcs.map((pc) => {
      const r = relinkPc(pc, lib, stripped)
      return make(r.pc, r.restored ? [t('{restored} testi ritrovati nel compendio', { restored: r.restored })] : [], r.missing.length ? [t('Testo non incluso: {v}', { v: r.missing.join(', ') })] : [], false)
    })
  }
  return source.pcs.map((pc) => make(pc, [], [], source.kind === 'campaign'))
}

/** Importa schede da un file (scheda, backup, documento) o da un'altra campagna */
export function PcImportModal({ onClose, onImported, initialSource }: { onClose: () => void; onImported?: (ids: string[]) => void; initialSource?: PcSource }) {
  const party = useStore((s) => s.pcs)
  const lib = useStore(useShallow((s) => ({ domainCards: s.domainCards, weapons: s.weapons, armors: s.armors })))
  const campaigns = useStore((s) => s.campaignIndex)
  const activeId = useStore((s) => s.activeCampaignId)
  const fileRef = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<Source | null>(initialSource ?? null)
  const [mode, setMode] = useState<PregenMode>(lib.domainCards.length + lib.weapons.length > 0 ? 'manual' : 'document')
  const [decisions, setDecisions] = useState<Record<number, Decision>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const candidates = useMemo(() => candidatesOf(source, mode, lib, party), [source, mode, lib, party])
  const others = campaigns.filter((c) => c.id !== activeId)
  const adventures = useStore((s) => s.campaign.adventures ?? NO_LINKS)
  // per default i PG nuovi vanno all'avventura in corso
  const [adventureId, setAdventureId] = useState(() => adventures.find((a) => a.status === 'active')?.adventureId ?? '')

  async function load(task: () => Promise<Source>) {
    setBusy(true)
    setError('')
    setSource(null)
    setDecisions({})
    try {
      const next = await task()
      if (next.kind === 'document' && candidatesOf(next, mode, lib, party).length === 0) {
        throw new SheetError(t('Nel documento non ci sono schede riconoscibili: servono un titolo con il nome e una tabella «Campo | Valore» (vedi l’esempio nell’export Markdown).'))
      }
      setSource(next)
    } catch (e) {
      setError(e instanceof SheetError || e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function confirm() {
    const { importPcs, updatePc, addLog } = useStore.getState()
    const added: PC[] = []
    const updatedNames: string[] = []
    candidates.forEach((c, i) => {
      const decision = decisions[i] ?? c.initial
      if (decision === 'skip') return
      if (decision === 'update' && c.existing) {
        updatePc(c.existing.id, { ...c.pc, id: c.existing.id })
        updatedNames.push(c.pc.name)
      } else {
        added.push(decision === 'copy' ? withFreshIds(c.pc) : c.pc)
      }
    })
    const hadPcs = useStore.getState().pcs.length > 0
    importPcs(added)
    if (adventureId && added.length) {
      const { campaign, setCampaign } = useStore.getState()
      setCampaign({ adventures: assignToAdventure(campaign, adventureId, added.map((p) => p.id), hadPcs).adventures })
    }
    // le classi della casa dei PG importati, se in questo browser non ci sono già
    const incoming = source?.kind === 'sheet' ? source.sheet.classes : source?.kind === 'backup' ? source.classes : []
    const used = new Set([...added, ...candidates.filter((c, i) => (decisions[i] ?? c.initial) === 'update').map((c) => c.pc)].map((p) => p.classId))
    const known = new Set(useStore.getState().customClasses.map((c) => c.id))
    const newClasses = incoming.filter((c) => used.has(c.id) && !known.has(c.id))
    newClasses.forEach((c) => useStore.getState().upsertClass(c))
    if (newClasses.length) addLog('note', t('Classi della casa aggiunte al Compendio: {v}', { v: newClasses.map((c) => c.name).join(', ') }))
    const names = [...added.map((p) => p.name), ...updatedNames]
    if (names.length === 0) return onClose()
    addLog('note', t('Schede importate da «{fileName}»: {v}', { fileName: source!.fileName, v: names.join(', ') }))
    notify(`${added.length ? `${added.length} ${added.length === 1 ? t('PG aggiunto') : t('PG aggiunti')}` : ''}${added.length && updatedNames.length ? ', ' : ''}${updatedNames.length ? `${updatedNames.length} ${updatedNames.length === 1 ? t('aggiornato') : t('aggiornati')}` : ''}.`, { kind: 'success' })
    onImported?.(added.map((p) => p.id))
    onClose()
  }

  // una classe della casa del file non è ancora nel Compendio: il nome si legge dal file
  const fileClasses = source?.kind === 'sheet' ? source.sheet.classes : source?.kind === 'backup' ? source.classes : []
  const className = (id: PC['classId']) => fileClasses.find((x) => x.id === id)?.name ?? classLabel(id, classInfo(id).name)

  const chosen = candidates.filter((c, i) => (decisions[i] ?? c.initial) !== 'skip').length

  return (
    <Modal title={t('Importa schede')} onClose={onClose} wide dirty={!!source}>
      <div className="stack">
        {!source && (
          <>
            <small className="muted">
              {t('Un file di scheda esportato dall’app (.dhpc.json), un backup (se ne prendono solo i PG), schede ufficiali Base o Hope & Fear compilate in italiano o inglese (PDF con testo), oppure un documento Markdown, Word o PDF nel formato «Campo | Valore» o «Campo: valore». Nei PDF personali indica «Nome: …», «Classe: …» e un campo per riga. Le scansioni richiedono prima il riconoscimento del testo.')}
            </small>
            <div className="row">
              <button className="primary" disabled={busy} onClick={() => fileRef.current?.click()}>
                {t('Scegli un file…')}
              </button>
              <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => e.target.files?.[0] && void load(() => readPcSource(e.target.files![0]))} />
              {others.length > 0 && (
                <select
                  value=""
                  aria-label={t('Importa da un’altra campagna')}
                  disabled={busy}
                  onChange={(e) => {
                    const target = others.find((c) => c.id === e.target.value)
                    if (target) void load(async () => ({ kind: 'campaign', fileName: t('campagna «{name}»', { name: target.name }), pcs: await pcsOfCampaign(target.id) }))
                  }}
                >
                  <option value="">{t('Da un’altra campagna…')}</option>
                  {others.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({t('{pcCount} PG)', { pcCount: c.pcCount })}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {busy && <small className="muted">{t('Lettura del file…')}</small>}
          </>
        )}
        {error && (
          <div className="callout danger" role="alert">
            {error}
          </div>
        )}

        {source && (
          <>
            <small className="muted">
              {t('Da')}{' '}<b>{source.fileName}</b>
              {source.kind === 'sheet' && source.sheet.mode === 'shareable' ? t(' — copia da condividere: i testi del manuale si cercano nel tuo compendio.') : ''}
            </small>
            {source.kind === 'document' && <PregenModePicker mode={mode} onChange={setMode} />}
            {source.kind === 'document' && source.pregens && <p className="callout">{t('Scheda PDF: le caselle annerite e le carte come immagini non vengono lette. Controlla Competenza, PF, Stress, Speranza e carte dopo l’importazione.')}</p>}
            {[...(source.kind === 'sheet' ? source.sheet.warnings : []), ...(source.kind === 'backup' ? source.warnings : [])].map((w) => (
              <small key={w} className="tag warn">
                {w}
              </small>
            ))}
            <div className="stack tight">
              {candidates.map((c, i) => {
                const decision = decisions[i] ?? c.initial
                return (
                  <div key={i} className="card stack tight">
                    <div className="row between">
                      <span>
                        <b>{c.pc.name}</b>{' '}
                        <small className="muted">
                          {className(c.pc.classId)} ({t('{subclass}) · livello {level}', { subclass: c.pc.subclass, level: c.pc.level })}
                        </small>
                      </span>
                      <select value={decision} aria-label={t('Cosa fare con {name}', { name: c.pc.name })} onChange={(e) => setDecisions({ ...decisions, [i]: e.target.value as Decision })}>
                        {c.existing ? (
                          <>
                            <option value="update">{t('Aggiorna la scheda nel gruppo')}</option>
                            <option value="copy">{t('Aggiungi come copia')}</option>
                          </>
                        ) : (
                          <option value="add">{t('Aggiungi al gruppo')}</option>
                        )}
                        <option value="skip">{t('Non importare')}</option>
                      </select>
                    </div>
                    {c.existing && <small className="muted">{t('È la stessa scheda di «{name}» nel gruppo.', { name: c.existing.name })}</small>}
                    {!c.existing && c.namesake && <small className="tag warn">{t('Nel gruppo c’è già un PG chiamato «{name}', { name: c.namesake.name })}».</small>}
                    {c.notes.map((n) => (
                      <small key={n} className="muted">
                        {n}
                      </small>
                    ))}
                    {c.warnings.map((w) => (
                      <small key={w} className="tag warn">
                        {w}
                      </small>
                    ))}
                  </div>
                )
              })}
            </div>
            {adventures.length > 0 && (
              <label className="row tight">
                {t('Per l’avventura')}
                <select value={adventureId} onChange={(e) => setAdventureId(e.target.value)} aria-label={t('Avventura dei PG importati')}>
                  <option value="">{t('nessuna in particolare')}</option>
                  {adventures.map((a) => (
                    <option key={a.adventureId} value={a.adventureId}>
                      {a.title}
                      {a.status === 'active' ? t(' (in corso)') : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="row">
              <button className="primary" disabled={chosen === 0} onClick={confirm}>
                {t('Importa {chosen}', { chosen })} {chosen === 1 ? t('scheda') : t('schede')}
              </button>
              <button className="ghost" onClick={() => setSource(null)}>
                {t('Scegli un altro file')}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
