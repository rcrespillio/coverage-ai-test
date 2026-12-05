export const JOB_STATUSES = [
  'queued',
  'preparing',
  'generating',
  'opening_pr',
  'completed',
  'failed',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

const IN_PROGRESS_STATUSES = new Set<JobStatus>([
  'preparing',
  'generating',
  'opening_pr',
]);

export function isJobStatus(value: string): value is JobStatus {
  return (JOB_STATUSES as readonly string[]).includes(value);
}

export function isInProgressStatus(status: JobStatus): boolean {
  return IN_PROGRESS_STATUSES.has(status);
}
