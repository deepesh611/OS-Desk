export interface Picture {
  id: number
  kind: 'logo' | 'screenshot' | string
  source: 'research' | 'upload' | string
  caption: string
  source_url: string | null
  sort_order: number
  url: string
}

export interface IsoArtifact {
  id?: number
  architecture: string
  edition: string
  filename: string | null
  size: string | null
  download_url: string | null
  sha256: string | null
  checksum_url: string | null
}

export interface Release {
  id: number
  os_id: number
  version: string
  codename: string | null
  released_on: string | null
  channel: 'stable' | 'beta' | 'nightly' | 'lts' | string
  summary: string
  highlights: string[]
  hardware_notes: string
  install_notes: string
  download_page_url: string | null
  release_notes_url: string | null
  personal_notes: string
  isos: IsoArtifact[]
  pictures: Picture[]
  created_at: string
}

export interface ReleaseDraft {
  version: string
  codename: string | null
  released_on: string | null
  channel: string
  summary: string
  highlights: string[]
  hardware_notes: string
  install_notes: string
  download_page_url: string | null
  release_notes_url: string | null
  personal_notes: string
  isos: IsoArtifact[]
  images?: ImagePick[]
}

export interface OperatingSystem {
  id: number
  name: string
  description: string
  category: string
  homepage: string | null
  docs_url: string | null
  source_url: string | null
  license: string | null
  based_on: string | null
  what_it_is: string | null
  who_its_for: string | null
  deployment_targets: string[]
  deployment_notes: string
  highlights: string[]
  tags: string[]
  personal_notes: string
  query_url: string | null
  created_at: string
  updated_at: string | null
  releases: Release[]
  pictures: Picture[]
  latest_version: string | null
  logo_url: string | null
}

export interface SystemCard {
  id: number
  name: string
  description: string
  category: string
  tags: string[]
  latest_version: string | null
  logo_url: string | null
  created_at: string
}

export interface ImageCandidate {
  url: string
  alt: string
  kind: 'logo' | 'screenshot'
}

export interface ImagePick {
  url: string
  alt: string
  kind: 'logo' | 'screenshot'
}

export interface SystemResearch {
  name: string
  description: string
  category: string
  homepage: string
  docs_url: string
  source_url: string
  license: string
  based_on: string
  what_it_is: string
  who_its_for: string
  deployment_targets: string[]
  deployment_notes: string
  highlights: string[]
  tags: string[]
  releases: ReleaseDraft[]
  image_candidates: ImageCandidate[]
  query_url: string
}

export interface ResearchActivity {
  action: 'search' | 'fetch' | string
  phase: 'start' | 'done' | 'error'
  query?: string
  url?: string
  title?: string
  snippet?: string
  message?: string
  results?: { title: string; url: string; content: string }[]
}

export type ResearchEvent =
  | { type: 'status'; message: string }
  | { type: 'activity'; action: string; phase: 'start' | 'done' | 'error'; query?: string; url?: string; title?: string; snippet?: string; message?: string; results?: { title: string; url: string; content: string }[] }
  | { type: 'text'; content: string }
  | { type: 'result'; data: SystemResearch }
  | { type: 'error'; message: string }

export type SuggestEvent =
  | { type: 'text'; content: string }
  | { type: 'error'; message: string }

export type LlmProviderId = string

export interface LlmProviderOption {
  id: LlmProviderId
  label: string
  available: boolean
  model: string
  models: string[]
}

export interface LlmSettings {
  provider: LlmProviderId
  model: string
  providers: LlmProviderOption[]
}

export interface CustomLlm {
  id: string
  name: string
  base_url: string
  model: string
  has_key: boolean
}

export interface ImportResult {
  imported: number
  skipped: number
  invalid: number
}

export interface DuplicateCheck {
  exists: boolean
  id: number | null
  name: string | null
}
