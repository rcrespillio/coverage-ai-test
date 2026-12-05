export type Health = { status: 'ok' }

export type CoverageFile = {
  repository: string
  owner: string
  name: string
  branch: string
  filePath: string
  percentage: number
  belowThreshold: boolean
}

export type Scan = {
  id: string
  repository: string
  owner: string
  name: string
  branch: string
  status: string
  error: string | null
  previousCount: number
  scannedAt: string | null
}

export type CoverageResponse = {
  threshold: number
  scans: Scan[]
  files: CoverageFile[]
}

export type ImprovementJob = {
  id: string
  repository: string
  owner: string
  name: string
  branch: string
  filePath: string
  status: string
  step: string | null
  pullRequestUrl: string | null
  pullRequestState: 'open' | 'merged' | 'closed' | null
  error: string | null
  createdAt: string
  updatedAt: string
}

export type RepoSettings = {
  owner: string
  name: string
  repository: string
  branch: string
  branches: string[]
}

export type DashboardData = {
  health: Health
  coverage: CoverageResponse
  jobs: ImprovementJob[]
  repos: RepoSettings[]
}

async function readJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(body || `Error ${response.status} en ${path}`)
  }
  return (await response.json()) as T
}

export function loadDashboard(signal: AbortSignal): Promise<DashboardData> {
  return Promise.all([
    readJson<Health>('/api/health', signal),
    readJson<CoverageResponse>('/api/coverage', signal),
    readJson<{ jobs: ImprovementJob[] }>('/api/jobs', signal),
    readJson<{ repos: RepoSettings[] }>('/api/repos', signal),
  ]).then(([health, coverage, jobs, repos]) => ({
    health,
    coverage,
    jobs: jobs.jobs,
    repos: repos.repos,
  }))
}

export function updateBaseBranch(
  owner: string,
  name: string,
  branch: string,
): Promise<RepoSettings[]> {
  return fetch('/api/repos/branch', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ owner, name, branch }),
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error((await response.text()) || 'No se pudo guardar la rama')
    }
    const body = (await response.json()) as { repos: RepoSettings[] }
    return body.repos
  })
}

export function updateThreshold(threshold: number): Promise<CoverageResponse> {
  return fetch('/api/coverage/threshold', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ threshold }),
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error((await response.text()) || 'No se pudo guardar el umbral')
    }
    return (await response.json()) as CoverageResponse
  })
}

export function discardPreviousScans(repo?: {
  owner: string
  name: string
}): Promise<{
  scans: number
  snapshots: number
}> {
  const params = repo
    ? `?${new URLSearchParams({ owner: repo.owner, name: repo.name })}`
    : ''
  return fetch(`/api/coverage/scans/previous${params}`, { method: 'DELETE' }).then(
    async (response) => {
      if (!response.ok) {
        throw new Error(
          (await response.text()) || 'No se pudieron borrar los escaneos anteriores',
        )
      }
      return (await response.json()) as { scans: number; snapshots: number }
    },
  )
}

export function requestScan(repo?: {
  owner: string
  name: string
}): Promise<{
  scans: { id: string; status: string; repository: string }[]
}> {
  return fetch('/api/coverage/scans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(repo ?? {}),
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error((await response.text()) || 'No se pudo escanear')
    }
    return (await response.json()) as {
      scans: { id: string; status: string; repository: string }[]
    }
  })
}

export function requestImprovement(
  filePath: string,
  owner: string,
  name: string,
): Promise<ImprovementJob> {
  return fetch('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filePath, owner, name }),
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error((await response.text()) || 'No se pudo crear el job')
    }
    return (await response.json()) as ImprovementJob
  })
}

export function dismissFailedJobs(): Promise<{
  removed: number
  jobs: ImprovementJob[]
}> {
  return fetch('/api/jobs/failed', { method: 'DELETE' }).then(
    async (response) => {
      if (!response.ok) {
        throw new Error(
          (await response.text()) || 'No se pudieron descartar los fallidos',
        )
      }
      return (await response.json()) as {
        removed: number
        jobs: ImprovementJob[]
      }
    },
  )
}

export function dismissJob(id: string): Promise<ImprovementJob[]> {
  return fetch(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error((await response.text()) || 'No se pudo descartar el pedido')
    }
    const body = (await response.json()) as { jobs: ImprovementJob[] }
    return body.jobs
  })
}

export function isActiveScan(status: string | undefined): boolean {
  return status === 'queued' || status === 'running'
}

export function isActiveJob(status: string): boolean {
  return (
    status === 'queued' ||
    status === 'preparing' ||
    status === 'generating' ||
    status === 'opening_pr'
  )
}
