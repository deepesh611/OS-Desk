import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Save, Search, Sparkles, Trash2 } from 'lucide-react'
import type { ImageCandidate, ImagePick, ReleaseDraft, SystemResearch } from '../types'
import { streamResearch } from '../api/ai'
import { checkDuplicate, createSystem } from '../api/systems'
import SearchActivityLog, { applyActivity, type ActivityItem } from '../components/SearchActivityLog'
import StreamingText from '../components/StreamingText'
import ImagePicker from '../components/ImagePicker'
import IsoTableEditor from '../components/IsoTableEditor'

const EXAMPLES = ['ZimaOS', 'TrueNAS SCALE', 'Proxmox VE', 'Ubuntu Server', 'OPNsense']

const DEFAULT_CATEGORIES = [
  'NAS and Storage',
  'Homelab',
  'Desktop',
  'Server',
  'Hypervisor',
  'Firewall and Router',
  'Media',
  'Live and Rescue',
  'Embedded and SBC',
  'Other',
]

const emptyDraft = (query = ''): SystemResearch => ({
  name: query,
  description: '',
  category: 'Other',
  homepage: '',
  docs_url: '',
  source_url: '',
  license: '',
  based_on: '',
  what_it_is: '',
  who_its_for: '',
  deployment_targets: [],
  deployment_notes: '',
  highlights: [],
  tags: [],
  releases: [],
  image_candidates: [],
  query_url: query,
})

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

export default function AddOS() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [dupWarning, setDupWarning] = useState<{ id: number; name: string } | null>(null)
  const [researching, setResearching] = useState(false)
  const [status, setStatus] = useState('')
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [narrative, setNarrative] = useState('')
  const [error, setError] = useState('')

  const [draft, setDraft] = useState<SystemResearch | null>(null)
  const [personalNotes, setPersonalNotes] = useState('')
  const [selectedImages, setSelectedImages] = useState<Record<string, ImagePick>>({})
  const [saving, setSaving] = useState(false)

  const runResearch = async (inputQuery = query) => {
    const clean = inputQuery.trim()
    if (!clean || researching) return

    setError('')
    setDupWarning(null)
    const isUrl = /^https?:\/\//i.test(clean) || /^[\w.-]+\.[a-z]{2,}/i.test(clean)
    const dup = await checkDuplicate(isUrl ? { url: clean } : { name: clean })
    if (dup.exists && dup.id && dup.name) {
      setDupWarning({ id: dup.id, name: dup.name })
      return
    }

    setResearching(true)
    setStatus('Starting research…')
    setActivity([])
    setNarrative('')
    setDraft(null)
    setSelectedImages({})

    let latestDraft: SystemResearch | null = null
    try {
      for await (const event of streamResearch(clean)) {
        if (event.type === 'status') {
          setStatus(event.message)
        } else if (event.type === 'activity') {
          setActivity((prev) => applyActivity(prev, event))
        } else if (event.type === 'text') {
          setNarrative((prev) => prev + event.content)
        } else if (event.type === 'result') {
          latestDraft = event.data
          setDraft(event.data)
          const initialPicks: Record<string, ImagePick> = {}
          const firstLogo = event.data.image_candidates.find((c: ImageCandidate) => c.kind === 'logo')
          if (firstLogo) {
            initialPicks[firstLogo.url] = { url: firstLogo.url, alt: firstLogo.alt, kind: 'logo' }
          }
          setSelectedImages(initialPicks)
        } else if (event.type === 'error') {
          setError(event.message)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research failed')
      if (!latestDraft) setDraft(emptyDraft(clean))
    } finally {
      setResearching(false)
      setStatus('')
    }
  }

  const updateRelease = (idx: number, patch: Partial<ReleaseDraft>) => {
    if (!draft) return
    setDraft({
      ...draft,
      releases: draft.releases.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    })
  }

  const handleSave = async () => {
    if (!draft || !draft.name.trim()) {
      setError('Operating system name is required')
      return
    }
    setSaving(true)
    setError('')
    try {
      const created = await createSystem({
        name: draft.name.trim(),
        description: draft.description,
        category: draft.category || 'Other',
        homepage: draft.homepage || null,
        docs_url: draft.docs_url || null,
        source_url: draft.source_url || null,
        license: draft.license || null,
        based_on: draft.based_on || null,
        what_it_is: draft.what_it_is || null,
        who_its_for: draft.who_its_for || null,
        deployment_targets: draft.deployment_targets,
        deployment_notes: draft.deployment_notes,
        highlights: draft.highlights,
        tags: draft.tags,
        personal_notes: personalNotes,
        query_url: draft.query_url || query.trim() || null,
        releases: draft.releases.filter((r) => r.version.trim()),
        images: Object.values(selectedImages),
      })
      navigate(`/os/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save operating system')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="page-title">Add Operating System</h1>
        <p className="lede mt-3 max-w-2xl">
          Enter an OS name or official URL to research its profile, recent releases, ISO artifacts, and images.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void runResearch()
        }}
        className="glass rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/35 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setDupWarning(null)
              }}
              placeholder="e.g. ZimaOS, TrueNAS SCALE, or https://proxmox.com"
              className="input-glass pl-10"
              disabled={researching}
            />
          </div>
          <button
            type="submit"
            disabled={researching || !query.trim()}
            className="btn-primary shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            {researching ? 'Researching…' : 'Research OS'}
          </button>
          <button
            type="button"
            disabled={researching}
            onClick={() => {
              setDupWarning(null)
              setError('')
              setDraft(emptyDraft(query.trim()))
            }}
            className="btn-ghost shrink-0"
          >
            Blank draft
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-micro text-white/35">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={researching}
              onClick={() => {
                setQuery(ex)
                void runResearch(ex)
              }}
              className="chip-interactive"
            >
              {ex}
            </button>
          ))}
        </div>
      </form>

      {dupWarning && (
        <div className="px-5 py-4 glass rounded-xl border-amber-400/30 bg-amber-500/10 flex items-center justify-between gap-4">
          <span className="text-body text-amber-100">
            <strong>{dupWarning.name}</strong> is already in your catalog.
          </span>
          <Link to={`/os/${dupWarning.id}`} className="btn-primary btn-sm">
            Open OS page
          </Link>
        </div>
      )}

      {error && (
        <div role="alert" className="px-5 py-4 bg-red-500/[0.08] border border-red-400/20 rounded-xl text-red-200 text-body">
          {error}
        </div>
      )}

      {(researching || activity.length > 0 || narrative) && (
        <div className="glass rounded-2xl p-6 space-y-4">
          {status && <p className="text-label text-brand-200 font-medium">{status}</p>}
          <SearchActivityLog items={activity} />
          {narrative && (
            <details open={researching} className="pt-2">
              <summary className="text-label text-white/50 cursor-pointer hover:text-white/80">
                Research notes
              </summary>
              <div className="mt-3 max-h-64 overflow-y-auto glass-sunken rounded-xl p-4">
                <StreamingText text={narrative} isStreaming={researching} />
              </div>
            </details>
          )}
        </div>
      )}

      {draft && (
        <div className="glass rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="section-title">Review & Save</h2>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !draft.name.trim()}
              className="btn-primary"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving…' : 'Save to Catalog'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Name</label>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Category</label>
              <input
                list="os-category-list"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                className="input-glass"
              />
              <datalist id="os-category-list">
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label">Based on</label>
              <input
                value={draft.based_on}
                onChange={(e) => setDraft({ ...draft, based_on: e.target.value })}
                placeholder="e.g. Debian, Alpine, Independent"
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">License</label>
              <input
                value={draft.license}
                onChange={(e) => setDraft({ ...draft, license: e.target.value })}
                placeholder="e.g. GPL-3.0, Apache-2.0, Proprietary"
                className="input-glass"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Short description</label>
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="input-glass"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="field-label">Homepage</label>
              <input
                value={draft.homepage}
                onChange={(e) => setDraft({ ...draft, homepage: e.target.value })}
                className="input-glass font-mono text-label"
              />
            </div>
            <div>
              <label className="field-label">Docs URL</label>
              <input
                value={draft.docs_url}
                onChange={(e) => setDraft({ ...draft, docs_url: e.target.value })}
                className="input-glass font-mono text-label"
              />
            </div>
            <div>
              <label className="field-label">Source URL</label>
              <input
                value={draft.source_url}
                onChange={(e) => setDraft({ ...draft, source_url: e.target.value })}
                className="input-glass font-mono text-label"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">What it is</label>
              <textarea
                rows={4}
                value={draft.what_it_is}
                onChange={(e) => setDraft({ ...draft, what_it_is: e.target.value })}
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Who it is for</label>
              <textarea
                rows={4}
                value={draft.who_its_for}
                onChange={(e) => setDraft({ ...draft, who_its_for: e.target.value })}
                className="input-glass"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Where to deploy / test (comma-separated)</label>
              <input
                value={draft.deployment_targets.join(', ')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    deployment_targets: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                placeholder="e.g. Bare metal (x86_64), VM (Proxmox / QEMU), ARM64 SBC"
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Deployment & testing notes</label>
              <textarea
                rows={2}
                value={draft.deployment_notes}
                onChange={(e) => setDraft({ ...draft, deployment_notes: e.target.value })}
                placeholder="e.g. VM-friendly for testing; requires x86_64 CPU, does not run on Mac"
                className="input-glass"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Highlights (one per line)</label>
              <textarea
                rows={4}
                value={draft.highlights.join('\n')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    highlights: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="input-glass"
              />
            </div>
            <div>
              <label className="field-label">Tags (comma-separated kebab-case)</label>
              <input
                value={draft.tags.join(', ')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="input-glass font-mono"
              />
              <label className="field-label mt-4">Personal notes</label>
              <textarea
                rows={2}
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                placeholder="Your notes about this OS…"
                className="input-glass"
              />
            </div>
          </div>

          <ImagePicker
            candidates={draft.image_candidates}
            selected={selectedImages}
            onChange={setSelectedImages}
          />

          <div className="space-y-4 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <h3 className="section-title">Releases ({draft.releases.length})</h3>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, releases: [...draft.releases, emptyRelease()] })}
                className="btn-ghost btn-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                Add release
              </button>
            </div>

            {draft.releases.map((rel, idx) => (
              <div key={idx} className="glass-sunken rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label font-semibold text-white/80">
                    Release #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        releases: draft.releases.filter((_, i) => i !== idx),
                      })
                    }
                    className="btn-icon hover:text-red-300"
                    title="Remove release"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    value={rel.version}
                    onChange={(e) => updateRelease(idx, { version: e.target.value })}
                    placeholder="Version (e.g. 1.2.3)"
                    className="input-glass py-2 font-mono"
                  />
                  <select
                    value={rel.channel}
                    onChange={(e) => updateRelease(idx, { channel: e.target.value })}
                    className="select-glass py-2"
                  >
                    <option value="stable">stable</option>
                    <option value="lts">lts</option>
                    <option value="beta">beta</option>
                    <option value="nightly">nightly</option>
                  </select>
                  <input
                    value={rel.codename || ''}
                    onChange={(e) => updateRelease(idx, { codename: e.target.value })}
                    placeholder="Codename"
                    className="input-glass py-2"
                  />
                  <input
                    value={rel.released_on || ''}
                    onChange={(e) => updateRelease(idx, { released_on: e.target.value })}
                    placeholder="Date (YYYY-MM-DD)"
                    className="input-glass py-2 font-mono"
                  />
                </div>

                <textarea
                  rows={2}
                  value={rel.summary}
                  onChange={(e) => updateRelease(idx, { summary: e.target.value })}
                  placeholder="Release summary…"
                  className="input-glass"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={rel.download_page_url || ''}
                    onChange={(e) => updateRelease(idx, { download_page_url: e.target.value })}
                    placeholder="Download page URL"
                    className="input-glass py-2 font-mono text-label"
                  />
                  <input
                    value={rel.release_notes_url || ''}
                    onChange={(e) => updateRelease(idx, { release_notes_url: e.target.value })}
                    placeholder="Release notes URL"
                    className="input-glass py-2 font-mono text-label"
                  />
                </div>

                <IsoTableEditor
                  isos={rel.isos}
                  onChange={(isos) => updateRelease(idx, { isos })}
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !draft.name.trim()}
              className="btn-primary"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving…' : 'Save to Catalog'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
