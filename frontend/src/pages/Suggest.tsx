import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Sparkles } from 'lucide-react'
import { streamSuggest } from '../api/ai'

const EXAMPLES = [
  'Low-power x86 mini PC with 2x NVMe + 4x SATA bays for a home NAS and Docker apps',
  'Old 4GB RAM laptop to turn into a lightweight Linux desktop for browsing and coding',
  'Dual-NIC N100 appliance to act as my home router, firewall, and WireGuard VPN',
  'Raspberry Pi 5 media player and retro/smart-home hub',
]

export default function Suggest() {
  const [description, setDescription] = useState('')
  const [output, setOutput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState('')

  const run = async (text = description) => {
    const query = text.trim()
    if (!query || streaming) return
    setStreaming(true)
    setOutput('')
    setError('')
    try {
      for await (const event of streamSuggest(query)) {
        if (event.type === 'text') {
          setOutput((prev) => prev + event.content)
        } else if (event.type === 'error') {
          setError(event.message)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suggestion failed')
    } finally {
      setStreaming(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="page-title">Suggest an OS</h1>
        <p className="lede mt-3">
          Describe your hardware or workload. Recommendations prioritize operating systems already in your catalog.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
        className="glass rounded-2xl p-6 space-y-4"
      >
        <label className="field-label" htmlFor="suggest-input">
          Hardware or job description
        </label>
        <textarea
          id="suggest-input"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. N100 mini PC with 16GB RAM and 2x 2.5GbE ports for a homelab hypervisor…"
          className="input-glass resize-y"
        />

        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setDescription(ex)
                void run(ex)
              }}
              className="chip-interactive text-left"
            >
              {ex}
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={streaming || !description.trim()}
            className="btn-primary"
          >
            <Sparkles className="h-4 w-4" />
            {streaming ? 'Thinking…' : 'Suggest OS'}
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" className="px-5 py-4 bg-red-500/[0.08] border border-red-400/20 rounded-xl text-red-200 text-body">
          {error}
        </div>
      )}

      {(output || streaming) && (
        <div className="glass rounded-2xl p-6 sm:p-8">
          <div className={`prose-stash ${streaming ? 'cursor-blink' : ''}`}>
            <ReactMarkdown>{output}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  )
}
