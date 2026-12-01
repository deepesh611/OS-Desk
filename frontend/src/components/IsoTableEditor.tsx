import { Plus, Trash2 } from 'lucide-react'
import type { IsoArtifact } from '../types'

export const emptyIso = (): IsoArtifact => ({
  architecture: 'amd64',
  edition: 'installer',
  filename: '',
  size: '',
  download_url: '',
  sha256: '',
  checksum_url: '',
})

export default function IsoTableEditor({
  isos,
  onChange,
}: {
  isos: IsoArtifact[]
  onChange: (next: IsoArtifact[]) => void
}) {
  const update = (idx: number, patch: Partial<IsoArtifact>) => {
    const next = isos.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    onChange(next)
  }

  const remove = (idx: number) => {
    onChange(isos.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="field-label mb-0">ISO artifacts ({isos.length})</span>
        <button
          type="button"
          onClick={() => onChange([...isos, emptyIso()])}
          className="btn-ghost btn-xs"
        >
          <Plus className="h-3 w-3" />
          Add ISO row
        </button>
      </div>

      {isos.length === 0 ? (
        <p className="text-micro text-white/40">No ISO artifacts yet.</p>
      ) : (
        <div className="space-y-2.5">
          {isos.map((iso, idx) => (
            <div key={idx} className="glass-sunken rounded-xl p-3 space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  value={iso.architecture}
                  onChange={(e) => update(idx, { architecture: e.target.value })}
                  placeholder="Arch (amd64, arm64)"
                  className="input-glass py-2 text-label font-mono"
                />
                <input
                  value={iso.edition}
                  onChange={(e) => update(idx, { edition: e.target.value })}
                  placeholder="Edition (installer, live)"
                  className="input-glass py-2 text-label"
                />
                <input
                  value={iso.filename || ''}
                  onChange={(e) => update(idx, { filename: e.target.value })}
                  placeholder="Filename (.iso)"
                  className="input-glass py-2 text-label font-mono"
                />
                <div className="flex gap-1.5">
                  <input
                    value={iso.size || ''}
                    onChange={(e) => update(idx, { size: e.target.value })}
                    placeholder="Size (1.4 GB)"
                    className="input-glass py-2 text-label flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    className="btn-icon hover:text-red-300 shrink-0"
                    title="Remove ISO"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={iso.download_url || ''}
                  onChange={(e) => update(idx, { download_url: e.target.value })}
                  placeholder="Download URL"
                  className="input-glass py-2 text-label font-mono"
                />
                <input
                  value={iso.sha256 || ''}
                  onChange={(e) => update(idx, { sha256: e.target.value })}
                  placeholder="SHA-256"
                  className="input-glass py-2 text-label font-mono"
                />
                <input
                  value={iso.checksum_url || ''}
                  onChange={(e) => update(idx, { checksum_url: e.target.value })}
                  placeholder="Checksum URL"
                  className="input-glass py-2 text-label font-mono"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
