import { useEffect, useState } from 'react'
import { Check, KeyRound, Pencil, Plug, PlugZap, Trash2 } from 'lucide-react'
import type { CustomLlm } from '../types'
import {
  createCustomLlm,
  deleteCustomLlm,
  listCustomLlms,
  testCustomLlm,
  updateCustomLlm,
} from '../api/ai'

type Draft = {
  id: string | null
  name: string
  baseUrl: string
  model: string
  apiKey: string
  clearKey: boolean
  hasKey: boolean
}

const emptyDraft = (): Draft => ({
  id: null,
  name: '',
  baseUrl: '',
  model: '',
  apiKey: '',
  clearKey: false,
  hasKey: false,
})

export default function Settings() {
  const [endpoints, setEndpoints] = useState<CustomLlm[]>([])
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const load = () => {
      listCustomLlms()
        .then(setEndpoints)
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoading(false))
    }
    load()
    window.addEventListener('llm-settings-changed', load)
    return () => window.removeEventListener('llm-settings-changed', load)
  }, [])

  const editing = draft.id !== null

  const save = async () => {
    setError('')
    setNotice('')
    setSaving(true)
    try {
      if (editing && draft.id) {
        const body: { name: string; base_url: string; model: string; api_key?: string } = {
          name: draft.name,
          base_url: draft.baseUrl,
          model: draft.model,
        }
        if (draft.clearKey) body.api_key = ''
        else if (draft.apiKey.trim()) body.api_key = draft.apiKey.trim()
        await updateCustomLlm(draft.id, body)
      } else {
        await createCustomLlm({
          name: draft.name,
          base_url: draft.baseUrl,
          model: draft.model,
          api_key: draft.apiKey.trim(),
        })
      }
      setDraft(emptyDraft())
      setNotice(editing ? 'Endpoint updated.' : 'Endpoint added. Pick it from the navbar.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save endpoint')
    } finally {
      setSaving(false)
    }
  }

  const test = async () => {
    setError('')
    setNotice('')
    setTesting(true)
    try {
      const body: { base_url: string; model: string; api_key?: string; id?: string } = {
        base_url: draft.baseUrl,
        model: draft.model,
      }
      if (draft.apiKey.trim()) body.api_key = draft.apiKey.trim()
      else if (draft.clearKey) body.api_key = ''
      else if (draft.id) body.id = draft.id
      const result = await testCustomLlm(body)
      if (result.ok) setNotice(result.message)
      else setError(result.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the endpoint')
    } finally {
      setTesting(false)
    }
  }

  const remove = async (endpoint: CustomLlm) => {
    if (!window.confirm(`Delete ${endpoint.name}?`)) return
    setError('')
    setNotice('')
    try {
      await deleteCustomLlm(endpoint.id)
      if (draft.id === endpoint.id) setDraft(emptyDraft())
      setNotice('Endpoint deleted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete endpoint')
    }
  }

  const startEdit = (endpoint: CustomLlm) => {
    setError('')
    setNotice('')
    setDraft({
      id: endpoint.id,
      name: endpoint.name,
      baseUrl: endpoint.base_url,
      model: endpoint.model,
      apiKey: '',
      clearKey: false,
      hasKey: endpoint.has_key,
    })
  }

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="page-title">Settings</h1>
      <p className="lede mt-4 mb-10 max-w-xl">
        Add OpenAI-compatible endpoints and name them. They show up in the navbar next to Claude, OpenAI, and Ollama.
      </p>

      {error && (
        <div role="alert" className="px-5 py-4 bg-red-500/[0.08] border border-red-400/20 rounded-xl text-red-200 text-body mb-6 animate-fade-rise">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-5 py-4 bg-emerald-500/[0.08] border border-emerald-400/20 rounded-xl text-emerald-200 text-body mb-6 flex items-center gap-2.5 animate-fade-rise">
          <Check className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="glass rounded-2xl p-6 sm:p-7 space-y-5 mb-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="section-title">
            {editing ? 'Edit endpoint' : 'Add custom endpoint'}
          </h2>
          {editing && (
            <button
              type="button"
              onClick={() => setDraft(emptyDraft())}
              className="btn-ghost btn-xs"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="field-label" htmlFor="ep-name">Name</label>
            <input
              id="ep-name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g. OpenRouter, Local vLLM"
              className="input-glass"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="ep-model">Model</label>
            <input
              id="ep-model"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="e.g. qwen2.5:14b"
              className="input-glass font-mono"
            />
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="ep-url">Base URL</label>
          <input
            id="ep-url"
            value={draft.baseUrl}
            onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
            placeholder="https://openrouter.ai/api/v1"
            className="input-glass font-mono"
          />
        </div>

        <div>
          <label className="field-label" htmlFor="ep-key">
            API key {editing && draft.hasKey && !draft.clearKey ? '(saved — leave blank to keep)' : '(optional for local)'}
          </label>
          <div className="flex gap-2">
            <input
              id="ep-key"
              type="password"
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value, clearKey: false })}
              placeholder="sk-..."
              className="input-glass font-mono flex-1"
            />
            {editing && draft.hasKey && (
              <button
                type="button"
                onClick={() => setDraft({ ...draft, apiKey: '', clearKey: !draft.clearKey })}
                className={`btn-ghost btn-sm ${draft.clearKey ? 'text-red-300 border-red-400/30' : ''}`}
              >
                {draft.clearKey ? 'Will clear' : 'Clear key'}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={test}
            disabled={testing || !draft.baseUrl.trim() || !draft.model.trim()}
            className="btn-ghost btn-sm"
          >
            <PlugZap className="h-3.5 w-3.5" />
            {testing ? 'Testing…' : 'Test connection'}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !draft.name.trim() || !draft.baseUrl.trim() || !draft.model.trim()}
            className="btn-primary btn-sm"
          >
            <Plug className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : editing ? 'Update endpoint' : 'Add endpoint'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="section-label">Saved custom endpoints</h2>
        {loading ? (
          <div className="glass rounded-2xl p-6 h-24 skeleton" />
        ) : endpoints.length === 0 ? (
          <div className="glass-sunken rounded-2xl p-6 text-center body-muted">
            No custom endpoints configured yet.
          </div>
        ) : (
          <div className="space-y-3">
            {endpoints.map((ep) => (
              <div
                key={ep.id}
                className="glass rounded-2xl p-5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{ep.name}</span>
                    {ep.has_key && (
                      <span className="chip text-emerald-300 border-emerald-400/25 bg-emerald-500/10">
                        <KeyRound className="h-3 w-3 mr-1" />
                        key saved
                      </span>
                    )}
                  </div>
                  <p className="text-micro font-mono text-white/50 truncate mt-1">
                    {ep.base_url} · {ep.model}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(ep)}
                    className="btn-icon"
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(ep)}
                    className="btn-icon hover:text-red-300"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
