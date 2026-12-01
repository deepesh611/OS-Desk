import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  Code2,
  Disc3,
  ExternalLink,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import type { ImagePick, OperatingSystem, ReleaseDraft, SystemResearch } from '../types'
import { streamResearch } from '../api/ai'
import {
  addRemoteSystemPictures,
  createRelease,
  deletePicture,
  deleteSystem,
  getSystem,
  updateSystem,
  updateSystemNotes,
  uploadSystemPicture,
} from '../api/systems'
import SearchActivityLog, { applyActivity, type ActivityItem } from '../components/SearchActivityLog'
import ImagePicker from '../components/ImagePicker'
import IsoTableEditor from '../components/IsoTableEditor'

const emptyRelease = (): ReleaseDraft => ({
  version: '',
  codename: null,
  released_on: null,
  channel: 'stable',
  summary: '',
  highlights: [],
  hardware_notes: '',
  install_notes: '',
  download_page_url: null,
  release_notes_url: null,
  personal_notes: '',
  isos: [],
})

export default function OSDetail() {
  const { id } = useParams<{ id: string }>()
  const osId = Number(id)
  const navigate = useNavigate()

  const [system, setSystem] = useState<OperatingSystem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [notes, setNotes] = useState('')
  const [savingNotes, setSavingNotes] = useState(false)

  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({
    name: '',
    category: '',
    description: '',
    homepage: '',
    docs_url: '',
    source_url: '',
    license: '',
    based_on: '',
    what_it_is: '',
    who_its_for: '',
    deployment_targets: '',
    deployment_notes: '',
    highlights: '',
    tags: '',
  })

  const [addingRelease, setAddingRelease] = useState(false)
  const [newRelease, setNewRelease] = useState<ReleaseDraft>(emptyRelease)

  const [reResearching, setReResearching] = useState(false)
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [proposal, setProposal] = useState<SystemResearch | null>(null)
  const [pickedImages, setPickedImages] = useState<Record<string, ImagePick>>({})
  const [applying, setApplying] = useState(false)

  const [uploadKind, setUploadKind] = useState<'logo' | 'screenshot'>('logo')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!Number.isFinite(osId)) {
      setError('Invalid operating system ID')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await getSystem(osId)
      setSystem(data)
      setNotes(data.personal_notes || '')
      setEditForm({
        name: data.name,
        category: data.category,
        description: data.description,
        homepage: data.homepage || '',
        docs_url: data.docs_url || '',
        source_url: data.source_url || '',
        license: data.license || '',
        based_on: data.based_on || '',
        what_it_is: data.what_it_is || '',
        who_its_for: data.who_its_for || '',
        deployment_targets: (data.deployment_targets || []).join(', '),
        deployment_notes: data.deployment_notes || '',
        highlights: data.highlights.join('\n'),
        tags: data.tags.join(', '),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load OS')
    } finally {
      setLoading(false)
    }
  }, [osId])

  useEffect(() => {
    void load()
  }, [load])

  const saveNotes = async () => {
    setSavingNotes(true)
    setError('')
    try {
      const updated = await updateSystemNotes(osId, notes)
      setSystem(updated)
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
      const updated = await updateSystem(osId, {
        name: editForm.name.trim(),
        category: editForm.category.trim() || 'Other',
        description: editForm.description,
        homepage: editForm.homepage.trim() || null,
        docs_url: editForm.docs_url.trim() || null,
        source_url: editForm.source_url.trim() || null,
        license: editForm.license.trim() || null,
        based_on: editForm.based_on.trim() || null,
        what_it_is: editForm.what_it_is || null,
        who_its_for: editForm.who_its_for || null,
        deployment_targets: editForm.deployment_targets.split(',').map((s) => s.trim()).filter(Boolean),
        deployment_notes: editForm.deployment_notes,
        highlights: editForm.highlights.split('\n').map((s) => s.trim()).filter(Boolean),
        tags: editForm.tags.split(',').map((s) => s.trim()).filter(Boolean),
      })
      setSystem(updated)
      setEditing(false)
      setNotice('Profile updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update OS')
    }
  }

  const handleAddRelease = async () => {
    if (!newRelease.version.trim()) {
      setError('Release version is required')
      return
    }
    setError('')
    try {
      const created = await createRelease(osId, newRelease)
      setNewRelease(emptyRelease())
      setAddingRelease(false)
      await load()
      navigate(`/os/${osId}/releases/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add release')
    }
  }

  const handleUpload = async (file: File) => {
    setUploading(true)
    setError('')
    try {
      await uploadSystemPicture(osId, file, uploadKind)
      await load()
      setNotice('Image uploaded.')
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
      setError(err instanceof Error ? err.message : 'Failed to delete image')
    }
  }

  const handleReResearch = async () => {
    if (!system || reResearching) return
    setReResearching(true)
    setActivity([])
    setProposal(null)
    setPickedImages({})
    setError('')
    setNotice('')

    const query = system.homepage || system.name
    try {
      for await (const event of streamResearch(query)) {
        if (event.type === 'activity') {
          setActivity((prev) => applyActivity(prev, event))
        } else if (event.type === 'result') {
          setProposal(event.data)
        } else if (event.type === 'error') {
          setError(event.message)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-research failed')
    } finally {
      setReResearching(false)
    }
  }

  const applyProposal = async () => {
    if (!system || !proposal) return
    setApplying(true)
    setError('')
    try {
      await updateSystem(osId, {
        description: proposal.description || system.description,
        category: proposal.category || system.category,
        homepage: proposal.homepage || system.homepage,
        docs_url: proposal.docs_url || system.docs_url,
        source_url: proposal.source_url || system.source_url,
        license: proposal.license || system.license,
        based_on: proposal.based_on || system.based_on,
        what_it_is: proposal.what_it_is || system.what_it_is,
        who_its_for: proposal.who_its_for || system.who_its_for,
        deployment_targets: proposal.deployment_targets.length ? proposal.deployment_targets : system.deployment_targets,
        deployment_notes: proposal.deployment_notes || system.deployment_notes,
        highlights: proposal.highlights.length ? proposal.highlights : system.highlights,
        tags: proposal.tags.length ? proposal.tags : system.tags,
      })

      const existingKeys = new Set(
        system.releases.map((r) => `${r.version.trim().toLowerCase()}::${r.channel}`),
      )
      for (const rel of proposal.releases) {
        const key = `${rel.version.trim().toLowerCase()}::${rel.channel}`
        if (!rel.version.trim() || existingKeys.has(key)) continue
        try {
          await createRelease(osId, rel)
        } catch {
          // skip duplicate or invalid release
        }
      }

      const picks = Object.values(pickedImages)
      if (picks.length) {
        await addRemoteSystemPictures(osId, picks)
      }

      setProposal(null)
      setPickedImages({})
      await load()
      setNotice('Profile updated from research (personal notes and saved pictures kept).')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply updates')
    } finally {
      setApplying(false)
    }
  }

  const handleDelete = async () => {
    if (!system || !window.confirm(`Delete ${system.name} and all its releases?`)) return
    try {
      await deleteSystem(osId)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete OS')
    }
  }

  if (loading) {
    return <div className="glass rounded-2xl p-10 h-64 skeleton" />
  }

  if (!system) {
    return (
      <div className="glass rounded-2xl p-10 text-center space-y-4">
        <p className="text-body text-red-200">{error || 'Operating system not found'}</p>
        <Link to="/" className="btn-ghost btn-sm">
          Back to Browse
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/" className="btn-ghost btn-sm">
          <ArrowLeft className="h-3.5 w-3.5" />
          Browse
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReResearch}
            disabled={reResearching}
            className="btn-ghost btn-sm"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${reResearching ? 'animate-spin' : ''}`} />
            {reResearching ? 'Researching…' : 'Re-research'}
          </button>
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

      {(reResearching || activity.length > 0 || proposal) && (
        <div className="glass rounded-2xl p-6 space-y-4 border-brand-400/30">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Re-research proposal</h2>
            {proposal && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setProposal(null)}
                  className="btn-ghost btn-sm"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={applyProposal}
                  disabled={applying}
                  className="btn-primary btn-sm"
                >
                  <Save className="h-3.5 w-3.5" />
                  {applying ? 'Applying…' : 'Apply updates'}
                </button>
              </div>
            )}
          </div>
          <SearchActivityLog items={activity} />
          {proposal && (
            <div className="space-y-4 pt-2">
              <p className="body-muted">{proposal.description}</p>
              <p className="text-micro text-white/50">
                Found {proposal.releases.length} release(s) and {proposal.image_candidates.length} candidate image(s).
                Existing personal notes and saved pictures are preserved.
              </p>
              <ImagePicker
                candidates={proposal.image_candidates}
                selected={pickedImages}
                onChange={setPickedImages}
              />
            </div>
          )}
        </div>
      )}

      {editing ? (
        <div className="glass rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="section-title">Edit Operating System</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Name</label>
              <input
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Category</label>
              <input
                value={editForm.category}
                onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Based on</label>
              <input
                value={editForm.based_on}
                onChange={(e) => setEditForm({ ...editForm, based_on: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">License</label>
              <input
                value={editForm.license}
                onChange={(e) => setEditForm({ ...editForm, license: e.target.value })}
                className="input-glass"
              />
            </div>
          </div>
          <div>
            <label className="field-label">Description</label>
            <textarea
              rows={2}
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              className="input-glass"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              value={editForm.homepage}
              onChange={(e) => setEditForm({ ...editForm, homepage: e.target.value })}
              placeholder="Homepage URL"
              className="input-glass font-mono text-label"
            />
            <input
              value={editForm.docs_url}
              onChange={(e) => setEditForm({ ...editForm, docs_url: e.target.value })}
              placeholder="Docs URL"
              className="input-glass font-mono text-label"
            />
            <input
              value={editForm.source_url}
              onChange={(e) => setEditForm({ ...editForm, source_url: e.target.value })}
              placeholder="Source URL"
              className="input-glass font-mono text-label"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">What it is</label>
              <textarea
                rows={4}
                value={editForm.what_it_is}
                onChange={(e) => setEditForm({ ...editForm, what_it_is: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Who it is for</label>
              <textarea
                rows={4}
                value={editForm.who_its_for}
                onChange={(e) => setEditForm({ ...editForm, who_its_for: e.target.value })}
                className="input-glass"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Where to deploy / test (comma-separated)</label>
              <input
                value={editForm.deployment_targets}
                onChange={(e) => setEditForm({ ...editForm, deployment_targets: e.target.value })}
                placeholder="e.g. Bare metal (x86_64), VM (Proxmox / QEMU)"
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Deployment & testing notes</label>
              <textarea
                rows={2}
                value={editForm.deployment_notes}
                onChange={(e) => setEditForm({ ...editForm, deployment_notes: e.target.value })}
                className="input-glass"
              />
            </div>
          </div>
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
            <div>
              <label className="field-label">Tags (comma-separated)</label>
              <input
                value={editForm.tags}
                onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                className="input-glass font-mono"
              />
            </div>
          </div>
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
        <div className="glass rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              {system.logo_url ? (
                <img
                  src={system.logo_url}
                  alt={`${system.name} logo`}
                  className="h-16 w-16 rounded-2xl object-contain bg-white/[0.04] p-2 border border-white/[0.08] shrink-0"
                />
              ) : (
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/[0.05] border border-white/[0.08] text-white/40 shrink-0">
                  <Disc3 className="h-8 w-8" />
                </span>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="page-title">{system.name}</h1>
                  <span className="chip">{system.category}</span>
                  {system.based_on && <span className="chip">based on {system.based_on}</span>}
                  {system.license && <span className="chip">{system.license}</span>}
                </div>
                <p className="lede mt-2">{system.description}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {system.homepage && (
              <a
                href={system.homepage}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost btn-sm"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Homepage
              </a>
            )}
            {system.docs_url && (
              <a
                href={system.docs_url}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost btn-sm"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Docs
              </a>
            )}
            {system.source_url && (
              <a
                href={system.source_url}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost btn-sm"
              >
                <Code2 className="h-3.5 w-3.5" />
                Source
              </a>
            )}
          </div>

          {(system.what_it_is || system.who_its_for) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              {system.what_it_is && (
                <div className="space-y-2">
                  <h3 className="section-label">What it is</h3>
                  <p className="body-muted whitespace-pre-line">{system.what_it_is}</p>
                </div>
              )}
              {system.who_its_for && (
                <div className="space-y-2">
                  <h3 className="section-label">Who it is for</h3>
                  <p className="body-muted whitespace-pre-line">{system.who_its_for}</p>
                </div>
              )}
            </div>
          )}

          {(system.deployment_targets.length > 0 || system.deployment_notes) && (
            <div className="glass-sunken rounded-xl p-4 space-y-2.5">
              <h3 className="section-label">Where it can be deployed & tested</h3>
              {system.deployment_targets.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {system.deployment_targets.map((target, i) => (
                    <span
                      key={i}
                      className="chip text-brand-200 border-brand-400/30 bg-brand-500/15"
                    >
                      {target}
                    </span>
                  ))}
                </div>
              )}
              {system.deployment_notes && (
                <p className="body-muted whitespace-pre-line">{system.deployment_notes}</p>
              )}
            </div>
          )}

          {system.highlights.length > 0 && (
            <div className="space-y-2">
              <h3 className="section-label">Highlights</h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-body text-white/75 list-disc list-inside">
                {system.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}

          {system.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.06]">
              {system.tags.map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Releases ({system.releases.length})</h2>
          <button
            type="button"
            onClick={() => setAddingRelease((v) => !v)}
            className="btn-primary btn-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            {addingRelease ? 'Cancel' : 'Add release by hand'}
          </button>
        </div>

        {addingRelease && (
          <div className="glass-sunken rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <input
                value={newRelease.version}
                onChange={(e) => setNewRelease({ ...newRelease, version: e.target.value })}
                placeholder="Version (e.g. 2.0.0)"
                className="input-glass py-2 font-mono"
              />
              <select
                value={newRelease.channel}
                onChange={(e) => setNewRelease({ ...newRelease, channel: e.target.value })}
                className="select-glass py-2"
              >
                <option value="stable">stable</option>
                <option value="lts">lts</option>
                <option value="beta">beta</option>
                <option value="nightly">nightly</option>
              </select>
              <input
                value={newRelease.codename || ''}
                onChange={(e) => setNewRelease({ ...newRelease, codename: e.target.value })}
                placeholder="Codename"
                className="input-glass py-2"
              />
              <input
                value={newRelease.released_on || ''}
                onChange={(e) => setNewRelease({ ...newRelease, released_on: e.target.value })}
                placeholder="Date (YYYY-MM-DD)"
                className="input-glass py-2 font-mono"
              />
            </div>
            <textarea
              rows={2}
              value={newRelease.summary}
              onChange={(e) => setNewRelease({ ...newRelease, summary: e.target.value })}
              placeholder="Summary…"
              className="input-glass"
            />
            <IsoTableEditor
              isos={newRelease.isos}
              onChange={(isos) => setNewRelease({ ...newRelease, isos })}
            />
            <div className="flex justify-end">
              <button type="button" onClick={handleAddRelease} className="btn-primary btn-sm">
                <Save className="h-3.5 w-3.5" />
                Save release
              </button>
            </div>
          </div>
        )}

        {system.releases.length === 0 ? (
          <p className="body-muted">No releases recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {system.releases.map((rel) => (
              <Link
                key={rel.id}
                to={`/os/${system.id}/releases/${rel.id}`}
                className="block glass-sunken rounded-xl p-4 hover:border-white/20 transition-all focus-ring"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-semibold text-white">{rel.version}</span>
                    <span className="chip">{rel.channel}</span>
                    {rel.codename && <span className="text-micro text-white/50">{rel.codename}</span>}
                  </div>
                  <div className="flex items-center gap-3 text-micro text-white/45 font-mono">
                    {rel.released_on && <span>{rel.released_on}</span>}
                    <span>{rel.isos.length} ISO(s)</span>
                  </div>
                </div>
                {rel.summary && <p className="body-muted mt-1.5 line-clamp-2">{rel.summary}</p>}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="section-title">Pictures</h2>
            <div className="flex items-center gap-2">
              <select
                value={uploadKind}
                onChange={(e) => setUploadKind(e.target.value as 'logo' | 'screenshot')}
                className="select-chevron bg-white/[0.04] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-micro text-white/80"
              >
                <option value="logo">Logo</option>
                <option value="screenshot">Screenshot</option>
              </select>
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

          {system.pictures.length === 0 ? (
            <p className="body-muted">No OS-level pictures yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {system.pictures.map((pic) => (
                <div key={pic.id} className="group relative glass-sunken rounded-xl overflow-hidden">
                  <img
                    src={pic.url}
                    alt={pic.caption || pic.kind}
                    className="w-full h-28 object-contain bg-black/30 p-2"
                  />
                  <div className="px-2.5 py-1.5 flex items-center justify-between text-micro text-white/50">
                    <span className="font-mono uppercase">{pic.kind}</span>
                    <button
                      type="button"
                      onClick={() => handleDeletePicture(pic.id)}
                      className="text-white/40 hover:text-red-300"
                      title="Delete picture"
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
            placeholder="Hardware quirks, BIOS settings, test results…"
            className="input-glass"
          />
        </div>
      </div>
    </div>
  )
}
