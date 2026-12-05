import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  dismissFailedJobs,
  dismissJob,
  isActiveJob,
  isActiveScan,
  loadDashboard,
  requestImprovement,
  discardPreviousScans,
  requestScan,
  updateBaseBranch,
  updateThreshold,
  type CoverageFile,
  type DashboardData,
  type ImprovementJob,
  type RepoSettings,
  type Scan,
} from './api.ts'
import {
  coverageTone,
  dirName,
  fileName,
  jobLabel,
  scanLabel,
} from './labels.ts'

const POLL_MS = 2000
const IDLE_POLL_MS = 4000
const PAGE_SIZE = 20
const OTHER_BRANCH = '__other__'

type FileFilter = 'gaps' | 'all'
type JobScope = 'current' | 'all'

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [discardingPrevious, setDiscardingPrevious] = useState(false)
  const [improvingKey, setImprovingKey] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [repoFilter, setRepoFilter] = useState('all')
  const [fileFilter, setFileFilter] = useState<FileFilter>('gaps')
  const [jobScope, setJobScope] = useState<JobScope>('current')
  const [page, setPage] = useState(1)
  const [draftThreshold, setDraftThreshold] = useState('')
  const [savingThreshold, setSavingThreshold] = useState(false)
  const [draftBranches, setDraftBranches] = useState<Record<string, string>>({})
  const [savingBranch, setSavingBranch] = useState<string | null>(null)
  const [dismissingId, setDismissingId] = useState<string | null>(null)
  const [clearingFailed, setClearingFailed] = useState(false)

  const refresh = useCallback((signal?: AbortSignal) => {
    return loadDashboard(signal ?? new AbortController().signal)
      .then((result) => {
        setData(result)
        setDraftThreshold((current) =>
          current === '' ? String(result.coverage.threshold) : current,
        )
        setDraftBranches((current) => {
          const next = { ...current }
          for (const repo of result.repos) {
            if (!(repo.repository in next)) {
              next[repo.repository] = repo.branch
            }
          }
          return next
        })
        setError(null)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return
        }
        setError(
          caught instanceof Error
            ? caught.message
            : 'No se pudo cargar el dashboard',
        )
      })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => controller.abort()
  }, [refresh])

  const shouldPoll =
    (data?.coverage.scans.some((scan) => isActiveScan(scan.status)) ??
      false) ||
    (data?.jobs.some((job) => isActiveJob(job.status)) ?? false)

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refresh()
    }, shouldPoll ? POLL_MS : IDLE_POLL_MS)
    return () => window.clearInterval(timer)
  }, [refresh, shouldPoll])

  useEffect(() => {
    setPage(1)
  }, [query, repoFilter, fileFilter])

  function selectedRepo(): { owner: string; name: string } | undefined {
    if (repoFilter === 'all') {
      return undefined
    }
    const repo = (data?.repos ?? []).find(
      (item) => item.repository === repoFilter,
    )
    return repo ? { owner: repo.owner, name: repo.name } : undefined
  }

  async function onDiscardPrevious() {
    setDiscardingPrevious(true)
    setNotice(null)
    try {
      const removed = await discardPreviousScans(selectedRepo())
      await refresh()
      const count = Math.max(removed.scans, removed.snapshots)
      setNotice(
        count === 0
          ? 'No había escaneos anteriores.'
          : count === 1
            ? 'Se borró 1 escaneo anterior. Quedó el último.'
            : `Se borraron ${count} escaneos anteriores. Quedó el último.`,
      )
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'No se pudieron borrar los escaneos anteriores',
      )
    } finally {
      setDiscardingPrevious(false)
    }
  }

  async function onScan() {
    setScanning(true)
    setNotice(null)
    try {
      await requestScan(selectedRepo())
      await refresh()
      setNotice('Escaneo encolado. Los archivos de esta rama aparecen cuando termine.')
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'No se pudo escanear')
    } finally {
      setScanning(false)
    }
  }

  async function onSaveThreshold(event: FormEvent) {
    event.preventDefault()
    const value = Number(draftThreshold)
    setSavingThreshold(true)
    setNotice(null)
    try {
      const coverage = await updateThreshold(value)
      setData((current) => (current ? { ...current, coverage } : current))
      setDraftThreshold(String(coverage.threshold))
      setPage(1)
      setNotice(`Umbral guardado: ${coverage.threshold}%.`)
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : 'No se pudo guardar el umbral',
      )
    } finally {
      setSavingThreshold(false)
    }
  }

  async function onSaveBranch(event: FormEvent, repo: RepoSettings) {
    event.preventDefault()
    const branch = (draftBranches[repo.repository] ?? repo.branch).trim()
    setSavingBranch(repo.repository)
    setNotice(null)
    try {
      await updateBaseBranch(repo.owner, repo.name, branch)
      setDraftBranches((current) => ({
        ...current,
        [repo.repository]: branch,
      }))
      await refresh()
      setNotice(
        `Ahora trabajás en ${branch}. La cobertura de ${repo.branch} se limpió y hay un escaneo de ${branch} en cola.`,
      )
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : 'No se pudo guardar la rama',
      )
    } finally {
      setSavingBranch(null)
    }
  }

  async function onDismiss(job: ImprovementJob) {
    const closesPr = willClosePullRequest(job)
    if (
      closesPr &&
      !window.confirm(
        'Esto cierra el pull request en GitHub y descarta el pedido. ¿Seguimos?',
      )
    ) {
      return
    }
    setDismissingId(job.id)
    setNotice(null)
    try {
      const nextJobs = await dismissJob(job.id)
      setData((current) => (current ? { ...current, jobs: nextJobs } : current))
      setNotice(
        closesPr
          ? 'Pull request cerrado y pedido descartado.'
          : 'Pedido descartado.',
      )
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : 'No se pudo descartar',
      )
    } finally {
      setDismissingId(null)
    }
  }

  async function onClearFailed() {
    setClearingFailed(true)
    setNotice(null)
    try {
      const { removed, jobs: nextJobs } = await dismissFailedJobs()
      setData((current) => (current ? { ...current, jobs: nextJobs } : current))
      setNotice(
        removed === 1
          ? 'Se descartó 1 pedido fallido.'
          : `Se descartaron ${removed} pedidos fallidos.`,
      )
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'No se pudieron descartar los fallidos',
      )
    } finally {
      setClearingFailed(false)
    }
  }

  async function onImprove(file: CoverageFile) {
    const key = `${file.repository}:${file.filePath}`
    setImprovingKey(key)
    setNotice(null)
    try {
      await requestImprovement(file.filePath, file.owner, file.name)
      await refresh()
      setNotice(
        `Pedido enviado para ${fileName(file.filePath)} en ${file.branch}. El estado se actualiza en Mejoras.`,
      )
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : 'No se pudo crear el job',
      )
    } finally {
      setImprovingKey(null)
    }
  }

  const files = data?.coverage.files ?? []
  const jobs = data?.jobs ?? []
  const scans = data?.coverage.scans ?? []
  const configuredRepos = data?.repos ?? []
  const threshold = data?.coverage.threshold ?? 80
  const selected =
    repoFilter === 'all'
      ? undefined
      : configuredRepos.find((repo) => repo.repository === repoFilter)
  const visibleRepos = selected ? [selected] : configuredRepos
  const scopedFiles = files.filter(
    (file) => !selected || file.repository === selected.repository,
  )
  const scopedScans = scans.filter(
    (scan) => !selected || scan.repository === selected.repository,
  )
  const scopedJobs = jobs.filter(
    (job) => !selected || job.repository === selected.repository,
  )
  const activeScan = scopedScans.find((scan) => isActiveScan(scan.status))
  const scanBusy = scanning || Boolean(activeScan)
  const contextBranches = [
    ...new Set(visibleRepos.map((repo) => repo.branch)),
  ]
  const contextBranch =
    contextBranches.length === 1 ? contextBranches[0] : null

  const filteredFiles = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return files
      .filter((file) => repoFilter === 'all' || file.repository === repoFilter)
      .filter((file) => (fileFilter === 'gaps' ? file.belowThreshold : true))
      .filter(
        (file) =>
          needle.length === 0 ||
          file.filePath.toLowerCase().includes(needle) ||
          file.repository.toLowerCase().includes(needle) ||
          file.branch.toLowerCase().includes(needle),
      )
      .sort(
        (left, right) =>
          right.percentage - left.percentage ||
          left.filePath.localeCompare(right.filePath),
      )
  }, [fileFilter, files, query, repoFilter])

  const pageCount = Math.max(1, Math.ceil(filteredFiles.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageFiles = filteredFiles.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  const belowCount = scopedFiles.filter((file) => file.belowThreshold).length
  const average =
    scopedFiles.length === 0
      ? null
      : Math.round(
          scopedFiles.reduce((sum, file) => sum + file.percentage, 0) /
            scopedFiles.length,
        )
  const currentJobs = scopedJobs.filter((job) =>
    isCurrentBranchJob(job, visibleRepos),
  )
  const otherJobs = scopedJobs.filter(
    (job) => !isCurrentBranchJob(job, visibleRepos),
  )
  const visibleJobs = (
    jobScope === 'current' ? currentJobs : scopedJobs
  ).slice()
  visibleJobs.sort(compareJobs)
  const activeJobs = currentJobs.filter((job) => isActiveJob(job.status))
  const failedCount = jobs.filter((job) => job.status === 'failed').length
  const scanLabelText = selected
    ? `Escanear ${selected.name}`
    : configuredRepos.length === 1 && contextBranch
      ? `Escanear ${contextBranch}`
      : 'Escanear repositorios'
  const previousCount = scopedScans.reduce(
    (sum, scan) => sum + scan.previousCount,
    0,
  )
  const workingNames = [
    ...new Set([
      ...scans
        .filter((scan) => isActiveScan(scan.status))
        .map((scan) => scan.repository),
      ...jobs.filter((job) => isActiveJob(job.status)).map((job) => job.repository),
    ]),
  ]

  return (
    <main>
      <header className="hero">
        <div>
          <p className="eyebrow">Cobertura TypeScript</p>
          <h1>Qué falta testear, y cómo mejorarlo</h1>
          <p className="lede">
            Elegí la rama de cada repo. De ahí se lee el código, se calcula
            cobertura y se abren los pull requests.
          </p>
        </div>
        <p
          className="status"
          data-state={error ? 'error' : data ? 'ok' : 'loading'}
        >
          {error
            ? 'API no disponible'
            : data
              ? shouldPoll
                ? workingNames.length === 1
                  ? `Trabajando · ${workingNames[0]}`
                  : 'Trabajando…'
                : 'Listo'
              : 'Conectando…'}
        </p>
      </header>

      {error ? (
        <p className="banner" data-tone="error" role="alert">
          {friendlyError(error)}
          <button type="button" className="text" onClick={() => setError(null)}>
            Cerrar
          </button>
        </p>
      ) : null}

      {notice ? (
        <p className="banner" data-tone="ok" role="status">
          {notice}
          <button type="button" className="text" onClick={() => setNotice(null)}>
            Cerrar
          </button>
        </p>
      ) : null}

      {activeScan ? (
        <p className="banner" data-tone="info" role="status">
          {scanLabel(activeScan.status)} {activeScan.repository}
          {activeScan.branch ? ` · ${activeScan.branch}` : ''}. El listado de
          archivos se actualiza cuando termine.
        </p>
      ) : null}

      {configuredRepos.length > 0 ? (
        <section className="workspace" aria-labelledby="workspace-heading">
          <div className="section-head">
            <div>
              <h2 id="workspace-heading">Dónde estás trabajando</h2>
              <p className="meta">
                Cambiar de rama borra la cobertura actual y dispara un
                escaneo nuevo. Las mejoras viejas se quedan en su rama.
              </p>
            </div>
          </div>
          {configuredRepos.length > 1 ? (
            <fieldset className="project-switch">
              <legend className="sr-only">Proyecto</legend>
              <label className="chip">
                <input
                  type="radio"
                  name="project"
                  checked={repoFilter === 'all'}
                  onChange={() => setRepoFilter('all')}
                />
                Todos
              </label>
              {configuredRepos.map((repo) => (
                <label key={repo.repository} className="chip">
                  <input
                    type="radio"
                    name="project"
                    checked={repoFilter === repo.repository}
                    onChange={() => setRepoFilter(repo.repository)}
                  />
                  {repo.name}
                </label>
              ))}
            </fieldset>
          ) : null}
          <ul>
            {visibleRepos.map((repo) => (
              <WorkspaceCard
                key={repo.repository}
                repo={repo}
                draft={draftBranches[repo.repository] ?? repo.branch}
                scan={scans.find(
                  (scan) =>
                    scan.owner === repo.owner && scan.name === repo.name,
                )}
                saving={savingBranch === repo.repository}
                onDraft={(value) =>
                  setDraftBranches((current) => ({
                    ...current,
                    [repo.repository]: value,
                  }))
                }
                onSave={(event) => void onSaveBranch(event, repo)}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="stats" aria-label="Resumen">
        <article className="threshold-card">
          <p>Umbral</p>
          <form onSubmit={(event) => void onSaveThreshold(event)}>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={draftThreshold}
              onChange={(event) => setDraftThreshold(event.target.value)}
              aria-label="Umbral de cobertura"
              disabled={!data || savingThreshold}
            />
            <span>%</span>
            <button
              type="submit"
              disabled={
                !data ||
                savingThreshold ||
                draftThreshold === '' ||
                Number(draftThreshold) === threshold
              }
            >
              {savingThreshold ? 'Guardando…' : 'Guardar'}
            </button>
          </form>
        </article>
        <article>
          <p>Archivos bajo el umbral</p>
          <strong>{data ? belowCount : '—'}</strong>
          <ContextCaption branch={contextBranch} />
        </article>
        <article>
          <p>Cobertura promedio</p>
          <strong>{average === null ? '—' : `${average}%`}</strong>
          <ContextCaption branch={contextBranch} />
        </article>
        <article>
          <p>Mejoras en curso</p>
          <strong>{data ? activeJobs.length : '—'}</strong>
          <ContextCaption branch={contextBranch} />
        </article>
      </section>

      <section aria-labelledby="coverage-heading">
        <div className="section-head">
          <div>
            <h2 id="coverage-heading">
              Archivos
              {contextBranch ? <BranchPill name={contextBranch} /> : null}
            </h2>
            <p className="meta">
              Solo la rama seleccionada. «Generar tests» abre el pull request
              hacia esa rama.
            </p>
          </div>
          <div className="section-actions">
            {previousCount > 0 ? (
              <button
                type="button"
                onClick={() => void onDiscardPrevious()}
                disabled={scanBusy || discardingPrevious}
              >
                {discardingPrevious ? 'Borrando…' : 'Borrar anteriores'}
              </button>
            ) : null}
            <button
              type="button"
              className="primary"
              onClick={() => void onScan()}
              disabled={scanBusy}
            >
              {scanBusy ? 'Escaneando…' : scanLabelText}
            </button>
          </div>
        </div>

        {scopedFiles.length > 0 ? (
          <div className="toolbar">
            <label className="grow">
              Buscar
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nombre de archivo, carpeta o rama"
              />
            </label>
            <fieldset>
              <legend className="sr-only">Filtro de cobertura</legend>
              <label className="chip">
                <input
                  type="radio"
                  name="file-filter"
                  checked={fileFilter === 'gaps'}
                  onChange={() => setFileFilter('gaps')}
                />
                Bajo el umbral
              </label>
              <label className="chip">
                <input
                  type="radio"
                  name="file-filter"
                  checked={fileFilter === 'all'}
                  onChange={() => setFileFilter('all')}
                />
                Todos
              </label>
            </fieldset>
          </div>
        ) : null}

        {scopedFiles.length === 0 ? (
          <div className="empty">
            <h3>
              {scanBusy
                ? `Escaneando ${contextBranch ?? 'esta rama'}`
                : `No hay cobertura de ${contextBranch ?? 'esta rama'}`}
            </h3>
            <p>
              {scanBusy
                ? 'Cuando termine vas a ver los archivos TypeScript de esta rama. Las mejoras de ramas anteriores siguen más abajo.'
                : 'Al cambiar de rama se limpia este listado. Usá Escanear para leer el código actual.'}
            </p>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="empty">
            <h3>
              {fileFilter === 'gaps'
                ? 'Nada por debajo del umbral'
                : 'Ningún archivo coincide'}
            </h3>
            <p>
              {fileFilter === 'gaps'
                ? 'Todos los archivos visibles están al menos en el umbral. Podés ver el listado completo o escanear de nuevo.'
                : 'Probá con otro nombre o elegí otro repositorio.'}
            </p>
          </div>
        ) : (
          <>
            <p className="result-count">
              {fileCountLabel(filteredFiles.length, fileFilter === 'gaps')}
              {contextBranch ? ` en ${contextBranch}` : ''}
            </p>
            <ul className="file-list">
              {pageFiles.map((file) => {
                const key = `${file.repository}:${file.branch}:${file.filePath}`
                const busy = jobs.some(
                  (job) =>
                    job.owner === file.owner &&
                    job.name === file.name &&
                    job.filePath === file.filePath &&
                    job.branch === file.branch &&
                    isActiveJob(job.status),
                )
                const hold = generationHold(file, jobs, scans)
                const tone = coverageTone(file.percentage, threshold)
                return (
                  <li key={key}>
                    <div className="file-copy">
                      <strong>{fileName(file.filePath)}</strong>
                      <p>
                        {dirName(file.filePath) || 'raíz'}
                        {configuredRepos.length > 1 && !selected
                          ? ` · ${file.repository}`
                          : ''}
                      </p>
                    </div>
                    <div className="file-side">
                      <div className="meter" data-tone={tone}>
                        <div
                          className="meter-fill"
                          style={{
                            width: `${Math.min(100, Math.max(file.percentage, 2))}%`,
                          }}
                        />
                        <span>{file.percentage}%</span>
                      </div>
                      {busy ? (
                        <button type="button" disabled>
                          En cola…
                        </button>
                      ) : hold ? (
                        <span
                          className="hold-label"
                          data-kind={hold}
                          title={holdTitle(hold)}
                        >
                          {hold === 'open' ? 'PR abierto' : 'Desactualizado'}
                        </span>
                      ) : file.belowThreshold ? (
                        <button
                          type="button"
                          onClick={() => void onImprove(file)}
                          disabled={improvingKey === key}
                        >
                          {improvingKey === key ? 'En cola…' : 'Generar tests'}
                        </button>
                      ) : (
                        <span className="ok-label">En umbral</span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {pageCount > 1 ? (
              <nav className="pager" aria-label="Páginas de archivos">
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={currentPage === 1}
                >
                  Anterior
                </button>
                <span>
                  {currentPage} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPage((value) => Math.min(pageCount, value + 1))
                  }
                  disabled={currentPage === pageCount}
                >
                  Siguiente
                </button>
              </nav>
            ) : null}
          </>
        )}
      </section>

      <section aria-labelledby="jobs-heading">
        <div className="section-head">
          <div>
            <h2 id="jobs-heading">
              Mejoras
              {contextBranch && jobScope === 'current' ? (
                <BranchPill name={contextBranch} />
              ) : null}
            </h2>
            <p className="meta">
              {jobScope === 'current'
                ? 'Pedidos de tests y pull requests de la rama actual.'
                : 'Historial completo, incluidas otras ramas.'}
            </p>
          </div>
          {otherJobs.length > 0 ? (
            <fieldset className="scope-toggle">
              <legend className="sr-only">Filtrar mejoras por rama</legend>
              <label className="chip">
                <input
                  type="radio"
                  name="job-scope"
                  checked={jobScope === 'current'}
                  onChange={() => setJobScope('current')}
                />
                Esta rama
                <span className="count">{currentJobs.length}</span>
              </label>
              <label className="chip">
                <input
                  type="radio"
                  name="job-scope"
                  checked={jobScope === 'all'}
                  onChange={() => setJobScope('all')}
                />
                Todas
                <span className="count">{scopedJobs.length}</span>
              </label>
            </fieldset>
          ) : null}
        </div>
        {visibleJobs.length === 0 ? (
          <div className="empty">
            <h3>
              {jobs.length === 0
                ? 'Todavía no pediste tests'
                : `No hay mejoras en ${contextBranch ?? 'esta rama'}`}
            </h3>
            <p>
              {jobs.length === 0
                ? 'Cuando un archivo está bajo el umbral, «Generar tests» manda el trabajo a la IA y deja el enlace al pull request acá.'
                : `Hay ${otherJobs.length} ${otherJobs.length === 1 ? 'pedido' : 'pedidos'} de otras ramas.`}
            </p>
            {otherJobs.length > 0 ? (
              <button type="button" onClick={() => setJobScope('all')}>
                Ver otras ramas
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="job-list">
            {visibleJobs.map((job) => {
              const current = isCurrentBranchJob(job, configuredRepos)
              return (
                <li
                  key={job.id}
                  data-state={job.status}
                  data-scope={current ? 'current' : 'other'}
                >
                  <div className="job-copy">
                    <strong>{fileName(job.filePath)}</strong>
                    <p>
                      {job.repository}
                      {dirName(job.filePath)
                        ? ` · ${dirName(job.filePath)}`
                        : ''}
                    </p>
                    <div className="job-meta">
                      <BranchPill name={job.branch} muted={!current} />
                      <time dateTime={job.updatedAt} title={job.updatedAt}>
                        {formatJobDate(job.updatedAt)}
                      </time>
                    </div>
                  </div>
                  <span
                    className="badge"
                    data-state={job.pullRequestState ?? job.status}
                  >
                    {jobStatusLabel(job)}
                  </span>
                  {job.error ||
                  job.pullRequestUrl ||
                  job.status === 'queued' ||
                  isActiveJob(job.status) ||
                  canDismissJob(job) ? (
                    <div className="job-foot">
                      <div className="job-note">
                        {job.error ? (
                          <p>{friendlyJobError(job.error)}</p>
                        ) : null}
                        {job.pullRequestUrl ? (
                          <a
                            href={job.pullRequestUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Abrir pull request
                          </a>
                        ) : job.status === 'queued' ? (
                          <p>{queuedHint(job, scans)}</p>
                        ) : isActiveJob(job.status) ? (
                          <p>Esto puede tardar unos minutos.</p>
                        ) : null}
                      </div>
                      {canDismissJob(job) ? (
                        <button
                          type="button"
                          onClick={() => void onDismiss(job)}
                          disabled={dismissingId === job.id}
                        >
                          {dismissingId === job.id
                            ? 'Sacando…'
                            : dismissLabel(job)}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
        {failedCount > 0 ? (
          <p className="job-cleanup">
            {failedCount === 1
              ? 'Hay 1 pedido fallido.'
              : `Hay ${failedCount} pedidos fallidos.`}
            <button
              type="button"
              className="text"
              onClick={() => void onClearFailed()}
              disabled={clearingFailed}
            >
              {clearingFailed ? 'Limpiando…' : 'Limpiar fallidos'}
            </button>
          </p>
        ) : null}
      </section>
    </main>
  )
}

function WorkspaceCard({
  repo,
  draft,
  scan,
  saving,
  onDraft,
  onSave,
}: {
  repo: RepoSettings
  draft: string
  scan: Scan | undefined
  saving: boolean
  onDraft: (value: string) => void
  onSave: (event: FormEvent) => void
}) {
  const listed = repo.branches
  const isCustom = draft !== '' && !listed.includes(draft)
  const dirty = draft.trim() !== repo.branch
  const selectValue = isCustom || draft === '' ? OTHER_BRANCH : draft

  return (
    <li className="workspace-card">
      <div className="workspace-copy">
        <strong>{repo.repository}</strong>
        <p>
          Rama activa <BranchPill name={repo.branch} />
          {scan ? (
            <>
              {' '}
              · {scanLabel(scan.status)}
              {scan.branch && scan.branch !== repo.branch
                ? ` de ${scan.branch}`
                : ''}
            </>
          ) : (
            ' · sin escaneo todavía'
          )}
        </p>
        {scan?.error ? <p className="hint">{scan.error}</p> : null}
      </div>
      <form onSubmit={onSave}>
        <label>
          Cambiar a
          <select
            aria-label={`Rama de ${repo.repository}`}
            value={selectValue}
            onChange={(event) => {
              const value = event.target.value
              onDraft(value === OTHER_BRANCH ? (isCustom ? draft : '') : value)
            }}
          >
            {listed.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value={OTHER_BRANCH}>Otra rama…</option>
          </select>
        </label>
        {selectValue === OTHER_BRANCH ? (
          <input
            value={draft}
            placeholder="nombre-de-rama"
            aria-label={`Nombre de rama de ${repo.repository}`}
            onChange={(event) => onDraft(event.target.value)}
          />
        ) : null}
        <button type="submit" disabled={saving || !draft.trim() || !dirty}>
          {saving ? 'Guardando…' : 'Usar esta rama'}
        </button>
      </form>
      {dirty ? (
        <p className="hint workspace-warn">
          Si guardás, se limpia la cobertura de {repo.branch} y se escanea{' '}
          {draft.trim() || 'esa rama'}.
        </p>
      ) : null}
    </li>
  )
}

function BranchPill({ name, muted = false }: { name: string; muted?: boolean }) {
  if (!name) {
    return null
  }
  return (
    <span className="branch-pill" data-muted={muted ? 'true' : undefined}>
      {name}
    </span>
  )
}

function ContextCaption({ branch }: { branch: string | null }) {
  if (!branch) {
    return <small>rama seleccionada</small>
  }
  return <small>en {branch}</small>
}

function generationHold(
  file: CoverageFile,
  jobs: ImprovementJob[],
  scans: Scan[],
): 'open' | 'outdated' | null {
  const scannedAt = scans.find(
    (scan) =>
      scan.owner === file.owner &&
      scan.name === file.name &&
      scan.branch === file.branch,
  )?.scannedAt
  let outdated = false
  for (const job of jobs) {
    if (
      job.owner !== file.owner ||
      job.name !== file.name ||
      job.branch !== file.branch ||
      job.filePath !== file.filePath ||
      job.status !== 'completed' ||
      !job.pullRequestUrl ||
      job.pullRequestState === 'closed'
    ) {
      continue
    }
    if (job.pullRequestState === 'merged') {
      if (!scannedAt || scannedAt <= job.updatedAt) {
        outdated = true
      }
      continue
    }
    return 'open'
  }
  return outdated ? 'outdated' : null
}

function holdTitle(hold: 'open' | 'outdated'): string {
  return hold === 'open'
    ? 'Este archivo ya tiene un pull request abierto.'
    : 'Los tests ya se mergearon. Escaneá de nuevo para actualizar la cobertura.'
}

function isCurrentBranchJob(
  job: ImprovementJob,
  repos: RepoSettings[],
): boolean {
  const repo = repos.find(
    (item) => item.owner === job.owner && item.name === job.name,
  )
  return !repo || repo.branch === job.branch
}

function compareJobs(left: ImprovementJob, right: ImprovementJob): number {
  const byDate = (right.updatedAt ?? '').localeCompare(left.updatedAt ?? '')
  if (byDate !== 0) {
    return byDate
  }
  return right.id.localeCompare(left.id)
}

function formatJobDate(value: string | undefined): string {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '—'
  }
  return date.toLocaleString('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

function canDismissJob(job: ImprovementJob): boolean {
  return job.status === 'failed' || job.status === 'completed'
}

function willClosePullRequest(job: ImprovementJob): boolean {
  return (
    job.status === 'completed' &&
    Boolean(job.pullRequestUrl) &&
    job.pullRequestState !== 'merged' &&
    job.pullRequestState !== 'closed'
  )
}

function dismissLabel(job: ImprovementJob): string {
  return willClosePullRequest(job) ? 'Cerrar y descartar' : 'Descartar'
}

function jobStatusLabel(job: ImprovementJob): string {
  if (job.pullRequestState === 'merged') {
    return 'Merged'
  }
  if (job.pullRequestState === 'closed') {
    return 'PR cerrado'
  }
  return jobLabel(job.status)
}

function queuedHint(job: ImprovementJob, scans: Scan[]): string {
  const blocked = scans.some(
    (scan) =>
      scan.owner === job.owner &&
      scan.name === job.name &&
      scan.branch === job.branch &&
      isActiveScan(scan.status),
  )
  return blocked
    ? 'Esperando a que termine el escaneo de esta rama.'
    : 'A la espera del worker.'
}

function fileCountLabel(count: number, gapsOnly: boolean): string {
  const noun = count === 1 ? 'archivo' : 'archivos'
  const suffix = gapsOnly ? ' por mejorar' : ''
  return `${count} ${noun}${suffix}`
}

function friendlyError(message: string): string {
  if (message.includes('Failed to fetch') || message.includes('NetworkError')) {
    return 'No hay conexión con la API. Arrancá el backend y volvé a intentar.'
  }
  return message
}

function friendlyJobError(message: string): string {
  const missing = message.match(/spawn (\S+) ENOENT/)
  if (missing) {
    return `No se encontró la CLI «${missing[1]}» en este entorno. Instalá esa herramienta o cambiá AI_CLI en el .env.`
  }
  if (message === 'rama cambiada') {
    return 'Se canceló porque cambió la rama base. Escaneá de nuevo y volvé a pedir tests.'
  }
  return message
}
