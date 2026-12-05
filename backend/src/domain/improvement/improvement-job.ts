import { isInProgressStatus, type JobStatus } from './job-status';

export class ImprovementJob {
  constructor(
    readonly id: string,
    readonly owner: string,
    readonly name: string,
    readonly filePath: string,
    readonly branch: string,
    readonly status: JobStatus,
    readonly step: string | null,
    readonly pullRequestUrl: string | null,
    readonly error: string | null,
    readonly createdAt: Date,
    readonly updatedAt: Date,
  ) {}

  static queued(
    id: string,
    owner: string,
    name: string,
    filePath: string,
    branch: string,
    now = new Date(),
  ): ImprovementJob {
    return new ImprovementJob(
      id,
      owner,
      name,
      filePath,
      branch,
      'queued',
      null,
      null,
      null,
      now,
      now,
    );
  }

  isInProgress(): boolean {
    return isInProgressStatus(this.status);
  }

  markPreparing(): ImprovementJob {
    return this.with({ status: 'preparing', step: 'clone', error: null });
  }

  markGenerating(): ImprovementJob {
    return this.with({ status: 'generating', step: 'ai', error: null });
  }

  markOpeningPr(): ImprovementJob {
    return this.with({
      status: 'opening_pr',
      step: 'pull-request',
      error: null,
    });
  }

  complete(url: string): ImprovementJob {
    return this.with({
      status: 'completed',
      step: null,
      pullRequestUrl: url,
      error: null,
    });
  }

  fail(message: string): ImprovementJob {
    return this.with({ status: 'failed', error: message });
  }

  canDismiss(): boolean {
    return this.status === 'failed' || this.status === 'completed';
  }

  private with(
    overrides: Partial<
      Pick<ImprovementJob, 'status' | 'step' | 'pullRequestUrl' | 'error'>
    >,
  ): ImprovementJob {
    return new ImprovementJob(
      this.id,
      this.owner,
      this.name,
      this.filePath,
      this.branch,
      overrides.status ?? this.status,
      overrides.step === undefined ? this.step : overrides.step,
      overrides.pullRequestUrl === undefined
        ? this.pullRequestUrl
        : overrides.pullRequestUrl,
      overrides.error === undefined ? this.error : overrides.error,
      this.createdAt,
      new Date(),
    );
  }
}
