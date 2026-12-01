import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Disc3, Download, Plus, Search, Upload, X } from 'lucide-react'
import type { ImportResult, SystemCard } from '../types'
import {
  exportCatalogZip,
  getCategories,
  getSystems,
  getTags,
  importCatalogFile,
} from '../api/systems'
import TagFilter from '../components/TagFilter'

export default function Browse() {
  const [systems, setSystems] = useState<SystemCard[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [tag, setTag] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [list, cats, allTags] = await Promise.all([
        getSystems({
          q: q.trim() || undefined,
          category: category || undefined,
          tag: tag || undefined,
        }),
        getCategories(),
        getTags(),
      ])
      setSystems(list)
      setCategories(cats)
      setTags(allTags)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog')
    } finally {
      setLoading(false)
    }
  }, [q, category, tag])

  useEffect(() => {
    const timer = setTimeout(() => {
      void load()
    }, 180)
    return () => clearTimeout(timer)
  }, [load])

  const handleExport = async () => {
    setExporting(true)
    setError('')
    try {
      await exportCatalogZip()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const handleImport = async (file: File) => {
    setImporting(true)
    setError('')
    setImportResult(null)
    try {
      const result = await importCatalogFile(file)
      setImportResult(result)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setImporting(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="page-title">OS Catalog</h1>
          <p className="lede mt-3 max-w-xl">
            Operating system profiles, release histories, ISO checksums, and screenshots stored in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".zip,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleImport(f)
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={importing}
            className="btn-ghost btn-sm"
          >
            <Upload className="h-3.5 w-3.5" />
            {importing ? 'Importing…' : 'Import'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="btn-ghost btn-sm"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export'}
          </button>
          <Link to="/add" className="btn-primary btn-sm">
            <Plus className="h-3.5 w-3.5" />
            Add OS
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="px-5 py-4 bg-red-500/[0.08] border border-red-400/20 rounded-xl text-red-200 text-body">
          {error}
        </div>
      )}

      {importResult && (
        <div className="px-5 py-4 glass rounded-xl flex items-center justify-between gap-4 text-body text-emerald-200 border-emerald-400/20">
          <span>
            Imported <strong>{importResult.imported}</strong>, skipped{' '}
            <strong>{importResult.skipped}</strong> duplicates,{' '}
            <strong>{importResult.invalid}</strong> invalid.
          </span>
          <button
            type="button"
            onClick={() => setImportResult(null)}
            className="btn-icon"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/35 pointer-events-none" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search operating systems by name or description…"
              className="input-glass pl-10"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="select-glass sm:w-56"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <TagFilter tags={tags} active={tag} onChange={setTag} />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass rounded-2xl p-6 space-y-4">
              <div className="h-10 w-10 skeleton rounded-xl" />
              <div className="h-5 w-2/3 skeleton" />
              <div className="h-12 w-full skeleton" />
            </div>
          ))}
        </div>
      ) : systems.length === 0 ? (
        <div className="glass rounded-2xl p-12 text-center space-y-4">
          <Disc3 className="h-10 w-10 text-white/25 mx-auto" />
          <h2 className="section-title">No operating systems yet</h2>
          <p className="body-muted max-w-md mx-auto">
            {q || category || tag
              ? 'No catalog entries match your current filters.'
              : 'Research an OS by name or URL, or import an existing catalog archive.'}
          </p>
          {!q && !category && !tag && (
            <div className="pt-2">
              <Link to="/add" className="btn-primary">
                <Plus className="h-4 w-4" />
                Add your first OS
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {systems.map((sys) => (
            <Link
              key={sys.id}
              to={`/os/${sys.id}`}
              className="group glass rounded-2xl p-6 flex flex-col justify-between gap-4
                         hover:border-white/20 hover:-translate-y-0.5 transition-all duration-base ease-smooth focus-ring"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {sys.logo_url ? (
                      <img
                        src={sys.logo_url}
                        alt={`${sys.name} logo`}
                        className="h-11 w-11 rounded-xl object-contain bg-white/[0.04] p-1.5 border border-white/[0.08] shrink-0"
                      />
                    ) : (
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.05] border border-white/[0.08] text-white/40 shrink-0">
                        <Disc3 className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-white group-hover:text-brand-200 transition-colors truncate">
                        {sys.name}
                      </h2>
                      <p className="text-micro text-white/45 truncate">{sys.category}</p>
                    </div>
                  </div>
                  {sys.latest_version && (
                    <span className="chip shrink-0 text-brand-200 border-brand-400/30 bg-brand-500/15">
                      {sys.latest_version}
                    </span>
                  )}
                </div>

                <p className="body-muted line-clamp-3">
                  {sys.description || 'No description yet.'}
                </p>
              </div>

              {sys.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.05]">
                  {sys.tags.slice(0, 4).map((t) => (
                    <span key={t} className="chip">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
