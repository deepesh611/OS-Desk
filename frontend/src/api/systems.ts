import type {
  DuplicateCheck,
  ImagePick,
  ImportResult,
  OperatingSystem,
  Picture,
  Release,
  ReleaseDraft,
  SystemCard,
} from '../types'

const BASE = '/api/systems'

async function throwApiError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null)
  const detail = body?.detail
  throw new Error(typeof detail === 'string' ? detail : fallback)
}

export function mediaProxyUrl(remoteUrl: string): string {
  return `/api/media/proxy?url=${encodeURIComponent(remoteUrl)}`
}

export async function getSystems(params?: {
  q?: string
  category?: string
  tag?: string
}): Promise<SystemCard[]> {
  const url = new URL(BASE, window.location.origin)
  if (params?.q) url.searchParams.set('q', params.q)
  if (params?.category) url.searchParams.set('category', params.category)
  if (params?.tag) url.searchParams.set('tag', params.tag)
  const res = await fetch(url.toString())
  if (!res.ok) throw new Error('Failed to load operating systems')
  return res.json()
}

export async function getCategories(): Promise<string[]> {
  const res = await fetch(`${BASE}/categories`)
  if (!res.ok) return []
  return res.json()
}

export async function getTags(): Promise<string[]> {
  const res = await fetch(`${BASE}/tags`)
  if (!res.ok) return []
  return res.json()
}

export async function checkDuplicate(params: { name?: string; url?: string }): Promise<DuplicateCheck> {
  const url = new URL(`${BASE}/check-duplicate`, window.location.origin)
  if (params.name) url.searchParams.set('name', params.name)
  if (params.url) url.searchParams.set('url', params.url)
  const res = await fetch(url.toString())
  if (!res.ok) return { exists: false, id: null, name: null }
  return res.json()
}

export async function getSystem(id: number): Promise<OperatingSystem> {
  const res = await fetch(`${BASE}/${id}`)
  if (!res.ok) await throwApiError(res, 'Operating system not found')
  return res.json()
}

export async function createSystem(payload: {
  name: string
  description: string
  category: string
  homepage?: string | null
  docs_url?: string | null
  source_url?: string | null
  license?: string | null
  based_on?: string | null
  what_it_is?: string | null
  who_its_for?: string | null
  deployment_targets: string[]
  deployment_notes?: string
  highlights: string[]
  tags: string[]
  personal_notes?: string
  query_url?: string | null
  releases: ReleaseDraft[]
  images: ImagePick[]
}): Promise<OperatingSystem> {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) await throwApiError(res, 'Failed to save operating system')
  return res.json()
}

export async function updateSystem(
  id: number,
  payload: Partial<Omit<OperatingSystem, 'id' | 'created_at' | 'updated_at' | 'releases' | 'pictures' | 'latest_version' | 'logo_url'>>,
): Promise<OperatingSystem> {
  const res = await fetch(`${BASE}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) await throwApiError(res, 'Failed to update operating system')
  return res.json()
}

export async function updateSystemNotes(id: number, personal_notes: string): Promise<OperatingSystem> {
  const res = await fetch(`${BASE}/${id}/notes`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personal_notes }),
  })
  if (!res.ok) await throwApiError(res, 'Failed to save notes')
  return res.json()
}

export async function deleteSystem(id: number): Promise<void> {
  const res = await fetch(`${BASE}/${id}`, { method: 'DELETE' })
  if (!res.ok) await throwApiError(res, 'Failed to delete operating system')
}

export async function uploadSystemPicture(
  osId: number,
  file: File,
  kind: 'logo' | 'screenshot' = 'logo',
  caption = '',
): Promise<Picture> {
  const form = new FormData()
  form.append('file', file)
  form.append('kind', kind)
  form.append('caption', caption)
  const res = await fetch(`${BASE}/${osId}/pictures`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) await throwApiError(res, 'Failed to upload image')
  return res.json()
}

export async function addRemoteSystemPictures(osId: number, images: ImagePick[]): Promise<Picture[]> {
  const res = await fetch(`${BASE}/${osId}/pictures/remote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(images),
  })
  if (!res.ok) await throwApiError(res, 'Failed to save remote images')
  return res.json()
}

export async function deletePicture(osId: number, pictureId: number): Promise<void> {
  const res = await fetch(`${BASE}/${osId}/pictures/${pictureId}`, { method: 'DELETE' })
  if (!res.ok) await throwApiError(res, 'Failed to delete image')
}

export async function createRelease(osId: number, payload: ReleaseDraft): Promise<Release> {
  const res = await fetch(`${BASE}/${osId}/releases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) await throwApiError(res, 'Failed to create release')
  return res.json()
}

export async function getRelease(osId: number, releaseId: number): Promise<Release> {
  const res = await fetch(`${BASE}/${osId}/releases/${releaseId}`)
  if (!res.ok) await throwApiError(res, 'Release not found')
  return res.json()
}

export async function updateRelease(
  osId: number,
  releaseId: number,
  payload: Partial<ReleaseDraft>,
): Promise<Release> {
  const res = await fetch(`${BASE}/${osId}/releases/${releaseId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) await throwApiError(res, 'Failed to update release')
  return res.json()
}

export async function updateReleaseNotes(
  osId: number,
  releaseId: number,
  personal_notes: string,
): Promise<Release> {
  const res = await fetch(`${BASE}/${osId}/releases/${releaseId}/notes`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personal_notes }),
  })
  if (!res.ok) await throwApiError(res, 'Failed to save release notes')
  return res.json()
}

export async function deleteRelease(osId: number, releaseId: number): Promise<void> {
  const res = await fetch(`${BASE}/${osId}/releases/${releaseId}`, { method: 'DELETE' })
  if (!res.ok) await throwApiError(res, 'Failed to delete release')
}

export async function uploadReleasePicture(
  osId: number,
  releaseId: number,
  file: File,
  caption = '',
): Promise<Picture> {
  const form = new FormData()
  form.append('file', file)
  form.append('caption', caption)
  const res = await fetch(`${BASE}/${osId}/releases/${releaseId}/pictures`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) await throwApiError(res, 'Failed to upload screenshot')
  return res.json()
}

export async function exportCatalogZip(): Promise<void> {
  const res = await fetch(`${BASE}/export`)
  if (!res.ok) throw new Error('Failed to export catalog')
  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="([^"]+)"/)
  const filename = match?.[1] || 'image-keeper-export.zip'
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function importCatalogFile(file: File): Promise<ImportResult> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE}/import`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) await throwApiError(res, 'Failed to import catalog')
  return res.json()
}
