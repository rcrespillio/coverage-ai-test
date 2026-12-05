const SCAN_LABELS: Record<string, string> = {
  queued: 'En cola',
  running: 'Escaneando',
  completed: 'Listo',
  failed: 'Falló',
}

const JOB_LABELS: Record<string, string> = {
  queued: 'En cola',
  preparing: 'Preparando el repositorio',
  generating: 'Generando tests',
  opening_pr: 'Abriendo pull request',
  completed: 'Pull request listo',
  failed: 'Falló',
}

export function scanLabel(status: string): string {
  return SCAN_LABELS[status] ?? status
}

export function jobLabel(status: string): string {
  return JOB_LABELS[status] ?? status
}

export function fileName(path: string): string {
  return path.split('/').pop() ?? path
}

export function dirName(path: string): string {
  const parts = path.split('/')
  return parts.length > 1 ? parts.slice(0, -1).join('/') : ''
}

export function coverageTone(percentage: number, threshold: number): 'ok' | 'warn' | 'bad' {
  if (percentage >= threshold) {
    return 'ok'
  }
  if (percentage >= threshold / 2) {
    return 'warn'
  }
  return 'bad'
}
