import { Check } from 'lucide-react'
import type { ImageCandidate, ImagePick } from '../types'
import { mediaProxyUrl } from '../api/systems'

export default function ImagePicker({
  candidates,
  selected,
  onChange,
}: {
  candidates: ImageCandidate[]
  selected: Record<string, ImagePick>
  onChange: (next: Record<string, ImagePick>) => void
}) {
  if (!candidates.length) return null

  const toggle = (c: ImageCandidate) => {
    const next = { ...selected }
    if (next[c.url]) {
      delete next[c.url]
    } else {
      next[c.url] = { url: c.url, alt: c.alt, kind: c.kind }
    }
    onChange(next)
  }

  const setKind = (url: string, kind: 'logo' | 'screenshot') => {
    const current = selected[url]
    if (!current) return
    onChange({
      ...selected,
      [url]: { ...current, kind },
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="field-label mb-0">Candidate images ({Object.keys(selected).length} selected)</span>
        <span className="text-micro text-white/40">Checked images are downloaded on save</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {candidates.map((c) => {
          const picked = selected[c.url]
          const isChecked = Boolean(picked)
          return (
            <div
              key={c.url}
              className={`group relative rounded-xl overflow-hidden border transition-all duration-fast ${
                isChecked
                  ? 'border-brand-400/60 bg-brand-500/10 ring-1 ring-brand-400/30'
                  : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(c)}
                className="w-full text-left focus-ring"
              >
                <div className="aspect-video bg-black/30 flex items-center justify-center overflow-hidden">
                  <img
                    src={mediaProxyUrl(c.url)}
                    alt={c.alt || 'Candidate'}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none'
                    }}
                  />
                </div>
                <div className="p-2 flex items-center justify-between gap-2">
                  <span className="text-micro text-white/60 truncate" title={c.alt || c.url}>
                    {c.alt || 'Image'}
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      isChecked
                        ? 'border-brand-400 bg-brand-500 text-white'
                        : 'border-white/25 bg-black/30'
                    }`}
                  >
                    {isChecked && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>
              {isChecked && (
                <div className="px-2 pb-2 flex gap-1">
                  {(['logo', 'screenshot'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setKind(c.url, k)}
                      className={`flex-1 py-0.5 rounded text-[0.65rem] font-mono uppercase tracking-wider border transition-colors ${
                        picked.kind === k
                          ? 'border-brand-400/50 bg-brand-500/25 text-brand-100'
                          : 'border-white/10 bg-white/[0.03] text-white/45 hover:text-white/80'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
