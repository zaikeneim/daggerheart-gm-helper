import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import {
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  renameCampaign,
  switchCampaign,
} from '../../store/campaignSlots.ts'
import { dateTimeLabel } from '../../utils.ts'
import { Field, Modal } from '../common.tsx'
import type { CampaignIndexEntry } from '../../types.ts'
import { confirmDialog, promptDialog } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

export interface CampaignSelectorProps {
  activeCampaignId?: string
  campaignIndex?: CampaignIndexEntry[]
  currentCampaignName?: string
}

export function CampaignSelector(props: CampaignSelectorProps = {}) {
  const storeActiveId = useStore((s) => s.activeCampaignId)
  const storeIndex = useStore((s) => s.campaignIndex ?? [])
  const storeCampaignName = useStore((s) => s.campaign?.name)
  const combat = useStore((s) => s.combat)

  const activeId = props.activeCampaignId ?? storeActiveId
  const index = props.campaignIndex ?? storeIndex
  const currentCampaignName = props.currentCampaignName ?? storeCampaignName

  const [open, setOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [newCampaignOpen, setNewCampaignOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const activeEntry = index.find((c) => c.id === activeId)
  const displayName = currentCampaignName || activeEntry?.name || t('La mia campagna')

  const handleSwitch = async (targetId: string) => {
    if (targetId === activeId || switching) return
    const hasActiveCombat = Boolean(combat?.adversaries.some((a) => !a.defeated))
    if (hasActiveCombat) {
      const ok = await confirmDialog({
        title: t('Passare all’altra campagna?'),
        message: t('Uno scontro è in corso in questa campagna: resterà sospeso finché non ci tornerai.'),
        confirmLabel: t('Cambia campagna'),
      })
      if (!ok) return
    }

    try {
      setSwitching(true)
      setErrorMsg(null)
      await switchCampaign(targetId)
      setOpen(false)
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setSwitching(false)
    }
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        className="ghost campaign-button"
        onClick={() => setOpen(!open)}
        title={t('Cambia o gestisci campagne')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          padding: '0.35rem 0.65rem',
          border: '1px solid var(--line)',
          background: 'var(--panel)',
          borderRadius: 'var(--radius)',
          fontSize: '0.9rem',
          fontWeight: 600,
        }}
      >
        <Icon name="session-campaign" />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {displayName}
        </span>
        <span style={{ fontSize: 'var(--fs-xs)', opacity: 0.7 }}>▾</span>
      </button>

      {open && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 80 }}
            onClick={() => setOpen(false)}
          />
          <div
            className="stack tight"
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              zIndex: 90,
              background: 'var(--panel-2, var(--bg-1))',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
              minWidth: 250,
              maxWidth: 320,
              padding: '0.4rem',
            }}
          >
            <div style={{ padding: '0.3rem 0.5rem', fontSize: 'var(--fs-xs)', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700 }}>
              {t('Campagne ({indexCount})', { indexCount: index.length })}
            </div>

            {errorMsg && (
              <div style={{ color: 'var(--danger, #f87171)', padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}>
                {errorMsg}
              </div>
            )}

            <div className="stack tight" style={{ maxHeight: 260, overflowY: 'auto' }}>
              {index.map((c) => {
                const isActive = c.id === activeId
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="ghost"
                    onClick={() => handleSwitch(c.id)}
                    disabled={isActive || switching}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      textAlign: 'left',
                      padding: '0.45rem 0.6rem',
                      borderRadius: 'var(--radius)',
                      background: isActive ? 'var(--panel)' : 'transparent',
                      border: isActive ? '1px solid var(--hope, #818cf8)' : '1px solid transparent',
                      cursor: isActive ? 'default' : 'pointer',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ fontWeight: isActive ? 700 : 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.name}
                      </div>
                      <small className="muted" style={{ fontSize: 'var(--fs-xs)' }}>
                        {t('Sess. {session} · {pcCount} PG', { session: c.session, pcCount: c.pcCount })}
                      </small>
                    </div>
                    {isActive && (
                      <span className="tag" style={{ color: 'var(--hope, #818cf8)', borderColor: 'var(--hope, #818cf8)', fontSize: 'var(--fs-xs)' }}>
                        {t('Attiva')}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div style={{ borderTop: '1px solid var(--line)', marginTop: '0.3rem', paddingTop: '0.3rem' }} className="stack tight">
              <button
                type="button"
                className="small ghost"
                style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={() => {
                  setOpen(false)
                  setNewCampaignOpen(true)
                }}
              >
                {t('+ Nuova campagna…')}
              </button>
              <button
                type="button"
                className="small ghost"
                style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={() => {
                  setOpen(false)
                  setManagerOpen(true)
                }}
              >
                <Icon name="gear" />{' '}{t('Gestisci campagne…')}
              </button>
            </div>
          </div>
        </>
      )}

      {newCampaignOpen && (
        <NewCampaignModal
          onClose={() => setNewCampaignOpen(false)}
          onCreated={(_newId, switched) => {
            setNewCampaignOpen(false)
            if (switched) setOpen(false)
          }}
        />
      )}

      {managerOpen && (
        <CampaignManagerModal
          onClose={() => setManagerOpen(false)}
          onNewCampaign={() => {
            setManagerOpen(false)
            setNewCampaignOpen(true)
          }}
        />
      )}
    </div>
  )
}

function NewCampaignModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (id: string, switched: boolean) => void
}) {
  const [name, setName] = useState('')
  const [switchTo, setSwitchTo] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = name.trim() || t('Nuova campagna')
    try {
      setSaving(true)
      setError(null)
      const id = await createCampaign(clean, { switchTo })
      onCreated(id, switchTo)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  return (
    <Modal title={t('Crea nuova campagna')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="stack">
        <Field label={t('Nome della campagna')}>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('Es. Le Terre Sommerse, La Confraternita...')}
          />
        </Field>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={switchTo}
            onChange={(e) => setSwitchTo(e.target.checked)}
          />
          <span>{t('Passa subito a questa campagna')}</span>
        </label>

        {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}

        <div className="row between" style={{ marginTop: '0.5rem' }}>
          <button type="button" className="ghost" onClick={onClose} disabled={saving}>
            {t('Annulla')}
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? t('Creazione in corso…') : t('Crea campagna')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function CampaignManagerModal({
  onClose,
  onNewCampaign,
  activeCampaignId,
  campaignIndex,
}: {
  onClose: () => void
  onNewCampaign: () => void
  activeCampaignId?: string
  campaignIndex?: CampaignIndexEntry[]
}) {
  const storeActiveId = useStore((s) => s.activeCampaignId)
  const storeIndex = useStore((s) => s.campaignIndex ?? [])
  const activeId = activeCampaignId ?? storeActiveId
  const index = campaignIndex ?? storeIndex
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const startRename = (id: string, current: string) => {
    setEditingId(id)
    setEditingName(current)
  }

  const saveRename = async () => {
    if (!editingId) return
    const clean = editingName.trim()
    if (clean) {
      try {
        setBusy(true)
        setError(null)
        await renameCampaign(editingId, clean)
        setEditingId(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setBusy(false)
      }
    } else {
      setEditingId(null)
    }
  }

  const handleDuplicate = async (id: string, name: string) => {
    const dupName = await promptDialog({ title: t('Duplica la campagna'), label: t('Nome della copia'), defaultValue: t('{name} (copia)', { name }), confirmLabel: t('Duplica') })
    if (!dupName || !dupName.trim()) return
    try {
      setBusy(true)
      setError(null)
      await duplicateCampaign(id, dupName.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: string, name: string) => {
    if (id === activeId) return
    const ok = await confirmDialog({ title: t('Eliminare la campagna «{name}»?', { name }), message: t('L’eliminazione è definitiva: prima conviene esportare un backup completo.'), confirmLabel: t('Elimina'), danger: true })
    if (!ok) return
    const deleteFiles = await confirmDialog({
      title: t('Eliminare anche i file della campagna?'),
      message: t('Mappe, immagini e trascrizioni usate solo da questa campagna. Quelle condivise con altre campagne restano.'),
      confirmLabel: t('Elimina anche i file'),
      cancelLabel: t('Tieni i file'),
    })
    try {
      setBusy(true)
      setError(null)
      await deleteCampaign(id, { deleteFiles })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('Gestisci campagne')} onClose={onClose} wide>
      <div className="stack" style={{ gap: '1rem' }}>
        <p className="muted" style={{ margin: 0 }}>
          {t('Ogni campagna ha i suoi personaggi, lo storico delle sessioni, il diario degli eventi e i conti alla rovescia. Il compendio e i contenuti personalizzati sono condivisi da tutte le campagne.')}
        </p>

        {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('Nome')}</th>
                <th>{t('Sessione')}</th>
                <th>{t('Personaggi')}</th>
                <th>{t('Aggiornata')}</th>
                <th style={{ textAlign: 'right' }}>{t('Azioni')}</th>
              </tr>
            </thead>
            <tbody>
              {index.map((c) => {
                const isActive = c.id === activeId
                const isEditing = editingId === c.id

                return (
                  <tr key={c.id}>
                    <td>
                      {isEditing ? (
                        <div className="row tight">
                          <input
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void saveRename()
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                          />
                          <button type="button" className="small primary" onClick={saveRename} disabled={busy}>
                            {t('Salva')}
                          </button>
                          <button type="button" className="small ghost" onClick={() => setEditingId(null)} aria-label={t('Annulla la modifica del nome')}>
                            <Icon name="close" />
                          </button>
                        </div>
                      ) : (
                        <div className="row tight" style={{ alignItems: 'center' }}>
                          <b>{c.name}</b>
                          {isActive && (
                            <span className="tag" style={{ color: 'var(--hope, #818cf8)', borderColor: 'var(--hope, #818cf8)' }}>
                              {t('Attiva')}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td>{c.session}</td>
                    <td>{c.pcCount}</td>
                    <td>
                      <small className="muted">{dateTimeLabel(c.updatedAt)}</small>
                    </td>
                    <td>
                      <div className="row tight" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="small ghost"
                          onClick={() => startRename(c.id, c.name)}
                          disabled={busy || isEditing}
                          title={t('Rinomina campagna')}
                        >
                          <Icon name="edit" />{' '}{t('Rinomina')}
                        </button>
                        <button
                          type="button"
                          className="small ghost"
                          onClick={() => handleDuplicate(c.id, c.name)}
                          disabled={busy || isEditing}
                          title={t('Duplica campagna con tutti i suoi dati')}
                        >
                          <Icon name="copy" />{' '}{t('Duplica')}
                        </button>
                        <button
                          type="button"
                          className="small ghost danger"
                          onClick={() => handleDelete(c.id, c.name)}
                          disabled={isActive || busy || isEditing}
                          title={isActive ? t('Non puoi eliminare la campagna attiva') : t('Elimina campagna')}
                        >
                          <Icon name="trash" />{' '}{t('Elimina')}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="row between" style={{ marginTop: '0.5rem' }}>
          <button type="button" className="primary" onClick={onNewCampaign}>
            {t('+ Nuova campagna…')}
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            {t('Chiudi')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
