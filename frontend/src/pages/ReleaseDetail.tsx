import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Download,
  ExternalLink,
  ImagePlus,
  Pencil,
  Save,
  Trash2,
} from 'lucide-react'
import type { IsoArtifact, Release } from '../types'
import {
  deletePicture,
  deleteRelease,
  getRelease,
  updateRelease,
  updateReleaseNotes,
  uploadReleasePicture,
} from '../api/systems'
import IsoTableEditor from '../components/IsoTableEditor'

export default function ReleaseDetail() {
  const { id, releaseId } = useParams<{ id: string; releaseId: string }>()
  const osId = Number(id)
  const relId = Number(releaseId)
  const navigate = useNavigate()

  const [release, setRelease] = useState<Release | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [notes, setNotes] = useState('')
  const [savingNotes, setSavingNotes] = useState(false)

  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({
    version: '',
    codename: '',
    released_on: '',
    channel: 'stable',
    summary: '',
    highlights: '',
    hardware_notes: '',
    install_notes: '',
    download_page_url: '',
    release_notes_url: '',
    isos: [] as IsoArtifact[],
  })

  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!Number.isFinite(osId) || !Number.isFinite(relId)) {
      setError('Invalid release ID')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await getRelease(osId, relId)
      setRelease(data)
      setNotes(data.personal_notes || '')
      setEditForm({
        version: data.version,
        codename: data.codename || '',
        released_on: data.released_on || '',
        channel: data.channel,
        summary: data.summary || '',
        highlights: data.highlights.join('\n'),
        hardware_notes: data.hardware_notes || '',
        install_notes: data.install_notes || '',
        download_page_url: data.download_page_url || '',
        release_notes_url: data.release_notes_url || '',
        isos: data.isos,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Release not found')
    } finally {
      setLoading(false)
    }
  }, [osId, relId])

  useEffect(() => {
    void load()
  }, [load])

  const saveNotes = async () => {
    setSavingNotes(true)
    setError('')
    try {
      const updated = await updateReleaseNotes(osId, relId, notes)
      setRelease(updated)
      setNotice('Notes saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notes')
    } finally {
      setSavingNotes(false)
    }
  }

  const saveEdit = async () => {
    setError('')
    try {
      const updated = await updateRelease(osId, relId, {
        version: editForm.version.trim(),
        codename: editForm.codename.trim() || null,
        released_on: editForm.released_on.trim() || null,
        channel: editForm.channel,
        summary: editForm.summary,
        highlights: editForm.highlights.split('\n').map((s) => s.trim()).filter(Boolean),
        hardware_notes: editForm.hardware_notes,
        install_notes: editForm.install_notes,
        download_page_url: editForm.download_page_url.trim() || null,
        release_notes_url: editForm.release_notes_url.trim() || null,
        isos: editForm.isos,
      })
      setRelease(updated)
      setEditing(false)
      setNotice('Release updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update release')
    }
  }

  const handleUpload = async (file: File) => {
    setUploading(true)
    setError('')
    try {
      await uploadReleasePicture(osId, relId, file)
      await load()
      setNotice('Screenshot uploaded.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleDeletePicture = async (picId: number) => {
    setError('')
    try {
      await deletePicture(osId, picId)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete screenshot')
    }
  }

  const handleDelete = async () => {
    if (!release || !window.confirm(`Delete release ${release.version}?`)) return
    try {
      await deleteRelease(osId, relId)
      navigate(`/os/${osId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete release')
    }
  }

  if (loading) {
    return <div className="glass rounded-2xl p-10 h-64 skeleton" />
  }

  if (!release) {
    return (
      <div className="glass rounded-2xl p-10 text-center space-y-4">
        <p className="text-body text-red-200">{error || 'Release not found'}</p>
        <Link to={`/os/${osId}`} className="btn-ghost btn-sm">
          Back to OS
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to={`/os/${osId}`} className="btn-ghost btn-sm">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to OS
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="btn-ghost btn-sm"
          >
            <Pencil className="h-3.5 w-3.5" />
            {editing ? 'Cancel edit' : 'Edit'}
          </button>
          <button type="button" onClick={handleDelete} className="btn-danger btn-sm">
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="px-5 py-4 bg-red-500/[0.08] border border-red-400/20 rounded-xl text-red-200 text-body">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-5 py-4 bg-emerald-500/[0.08] border border-emerald-400/20 rounded-xl text-emerald-200 text-body">
          {notice}
        </div>
      )}

      {editing ? (
        <div className="glass rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="section-title">Edit Release</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input
              value={editForm.version}
              onChange={(e) => setEditForm({ ...editForm, version: e.target.value })}
              placeholder="Version"
              className="input-glass font-mono"
            />
            <select
              value={editForm.channel}
              onChange={(e) => setEditForm({ ...editForm, channel: e.target.value })}
              className="select-glass"
            >
              <option value="stable">stable</option>
              <option value="lts">lts</option>
              <option value="beta">beta</option>
              <option value="nightly">nightly</option>
            </select>
            <input
              value={editForm.codename}
              onChange={(e) => setEditForm({ ...editForm, codename: e.target.value })}
              placeholder="Codename"
              className="input-glass"
            />
            <input
              value={editForm.released_on}
              onChange={(e) => setEditForm({ ...editForm, released_on: e.target.value })}
              placeholder="Date (YYYY-MM-DD)"
              className="input-glass font-mono"
            />
          </div>
          <textarea
            rows={2}
            value={editForm.summary}
            onChange={(e) => setEditForm({ ...editForm, summary: e.target.value })}
            placeholder="Summary"
            className="input-glass"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Highlights (one per line)</label>
              <textarea
                rows={3}
                value={editForm.highlights}
                onChange={(e) => setEditForm({ ...editForm, highlights: e.target.value })}
                className="input-glass"
              />
            </div>
            <div className="space-y-3">
              <input
                value={editForm.download_page_url}
                onChange={(e) => setEditForm({ ...editForm, download_page_url: e.target.value })}
                placeholder="Download page URL"
                className="input-glass font-mono text-label"
              />
              <input
                value={editForm.release_notes_url}
                onChange={(e) => setEditForm({ ...editForm, release_notes_url: e.target.value })}
                placeholder="Release notes URL"
                className="input-glass font-mono text-label"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Hardware notes</label>
              <textarea
                rows={3}
                value={editForm.hardware_notes}
                onChange={(e) => setEditForm({ ...editForm, hardware_notes: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Install notes</label>
              <textarea
                rows={3}
                value={editForm.install_notes}
                onChange={(e) => setEditForm({ ...editForm, install_notes: e.target.value })}
                className="input-glass"
              />
            </div>
          </div>
          <IsoTableEditor
            isos={editForm.isos}
            onChange={(isos) => setEditForm({ ...editForm, isos })}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="btn-ghost btn-sm">
              Cancel
            </button>
            <button type="button" onClick={saveEdit} className="btn-primary btn-sm">
              <Save className="h-3.5 w-3.5" />
              Save changes
            </button>
          </div>
        </div>
      ) : (
        <div className="glass rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title font-mono">{release.version}</h1>
            <span className="chip">{release.channel}</span>
            {release.codename && <span className="chip">{release.codename}</span>}
            {release.released_on && (
              <span className="text-micro font-mono text-white/45">{release.released_on}</span>
            )}
          </div>

          {release.summary && <p className="lede">{release.summary}</p>}

          <div className="flex flex-wrap gap-2.5">
            {release.download_page_url && (
              <a
                href={release.download_page_url}
                target="_blank"
                rel="noreferrer"
                className="btn-primary btn-sm"
              >
                <Download className="h-3.5 w-3.5" />
                Download page
              </a>
            )}
            {release.release_notes_url && (
              <a
                href={release.release_notes_url}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost btn-sm"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Release notes
              </a>
            )}
          </div>

          {release.highlights.length > 0 && (
            <div className="space-y-2">
              <h3 className="section-label">Highlights</h3>
              <ul className="list-disc list-inside space-y-1 text-body text-white/75">
                {release.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}

          {(release.hardware_notes || release.install_notes) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              {release.hardware_notes && (
                <div className="space-y-1.5">
                  <h3 className="section-label">Hardware requirements</h3>
                  <p className="body-muted whitespace-pre-line">{release.hardware_notes}</p>
                </div>
              )}
              {release.install_notes && (
                <div className="space-y-1.5">
                  <h3 className="section-label">Install notes</h3>
                  <p className="body-muted whitespace-pre-line">{release.install_notes}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="glass rounded-2xl p-6 space-y-4">
        <h2 className="section-title">ISO artifacts ({release.isos.length})</h2>
        {release.isos.length === 0 ? (
          <p className="body-muted">No ISO artifacts recorded for this release.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-label">
              <thead>
                <tr className="border-b border-white/[0.08] text-micro uppercase tracking-wider text-white/45">
                  <th className="py-2.5 pr-4">Arch</th>
                  <th className="py-2.5 pr-4">Edition</th>
                  <th className="py-2.5 pr-4">Filename</th>
                  <th className="py-2.5 pr-4">Size</th>
                  <th className="py-2.5 pr-4">Checksum</th>
                  <th className="py-2.5 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {release.isos.map((iso, i) => (
                  <tr key={iso.id ?? i} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-mono text-white">{iso.architecture || '—'}</td>
                    <td className="py-3 pr-4 text-white/75">{iso.edition || '—'}</td>
                    <td className="py-3 pr-4 font-mono text-white/80">{iso.filename || '—'}</td>
                    <td className="py-3 pr-4 text-white/60">{iso.size || '—'}</td>
                    <td className="py-3 pr-4 font-mono text-micro text-white/55">
                      {iso.sha256 ? (
                        <span title={iso.sha256}>{iso.sha256.slice(0, 12)}…</span>
                      ) : iso.checksum_url ? (
                        <a
                          href={iso.checksum_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand-300 hover:underline"
                        >
                          SHA256SUMS
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {iso.download_url ? (
                        <a
                          href={iso.download_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost btn-xs"
                        >
                          <Download className="h-3 w-3" />
                          ISO
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Screenshots ({release.pictures.length})</h2>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void handleUpload(f)
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="btn-ghost btn-sm"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {uploading ? 'Uploading…' : 'Upload'}
              </button>
            </div>
          </div>

          {release.pictures.length === 0 ? (
            <p className="body-muted">No screenshots for this release yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {release.pictures.map((pic) => (
                <div key={pic.id} className="glass-sunken rounded-xl overflow-hidden">
                  <a href={pic.url} target="_blank" rel="noreferrer">
                    <img
                      src={pic.url}
                      alt={pic.caption || 'Screenshot'}
                      className="w-full h-32 object-cover"
                    />
                  </a>
                  <div className="px-2.5 py-1.5 flex items-center justify-between text-micro text-white/50">
                    <span className="truncate">{pic.caption || pic.source}</span>
                    <button
                      type="button"
                      onClick={() => handleDeletePicture(pic.id)}
                      className="text-white/40 hover:text-red-300 shrink-0"
                      title="Delete screenshot"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Personal notes</h2>
            <button
              type="button"
              onClick={saveNotes}
              disabled={savingNotes}
              className="btn-ghost btn-sm"
            >
              <Save className="h-3.5 w-3.5" />
              {savingNotes ? 'Saving…' : 'Save notes'}
            </button>
          </div>
          <textarea
            rows={5}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Boot flags, driver notes, flash instructions…"
            className="input-glass"
          />
        </div>
      </div>
    </div>
  )
}
