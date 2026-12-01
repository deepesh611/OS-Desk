export const FRONTEND_VERSION: string = import.meta.env.VITE_APP_VERSION || 'dev'

export async function fetchBackendVersion(): Promise<string> {
  try {
    const res = await fetch('/api/health')
    if (!res.ok) return 'unknown'
    const data = await res.json()
    return typeof data?.version === 'string' && data.version ? data.version : 'unknown'
  } catch {
    return 'unreachable'
  }
}
