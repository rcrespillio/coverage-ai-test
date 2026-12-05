import type { AppSettings } from '../config/app-settings';
import { repositoryKey } from '../config/target-repo';
import type { PullRequestState } from '../domain/github/pull-request-ref';
import type { CoverageRepository } from '../domain/coverage/coverage-repository';
import type { ImprovementJob } from '../domain/improvement/improvement-job';
import type { ImprovementJobRepository } from '../domain/improvement/improvement-job-repository';
import type { JobStatus } from '../domain/improvement/job-status';
import type { CoverageScanRepository } from '../domain/scan/coverage-scan-repository';
import type { ScanStatus } from '../domain/scan/coverage-scan';
import { isImprovingSourceFile } from '../domain/coverage/source-file-path';
import { resolveCoverageThreshold } from '../domain/settings/coverage-threshold';
import type { SettingsRepository } from '../domain/settings/settings-repository';
import type { ResolveBaseBranch } from './resolve-base-branch';

export type CoverageFileView = {
  repository: string;
  owner: string;
  name: string;
  branch: string;
  filePath: string;
  percentage: number;
  belowThreshold: boolean;
};

export type ScanView = {
  id: string;
  repository: string;
  owner: string;
  name: string;
  branch: string;
  status: ScanStatus;
  error: string | null;
  previousCount: number;
  scannedAt: string | null;
};

export type CoverageView = {
  threshold: number;
  scans: ScanView[];
  files: CoverageFileView[];
};

export type ImprovementJobView = {
  id: string;
  repository: string;
  owner: string;
  name: string;
  branch: string;
  filePath: string;
  status: JobStatus;
  step: string | null;
  pullRequestUrl: string | null;
  pullRequestState: PullRequestState | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toJobView(job: ImprovementJob): ImprovementJobView {
  return {
    id: job.id,
    repository: repositoryKey(job),
    owner: job.owner,
    name: job.name,
    branch: job.branch,
    filePath: job.filePath,
    status: job.status,
    step: job.step,
    pullRequestUrl: job.pullRequestUrl,
    pullRequestState: null,
    error: job.error,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

export class GetDashboard {
  constructor(
    private readonly coverage: CoverageRepository,
    private readonly jobs: ImprovementJobRepository,
    private readonly scans: CoverageScanRepository,
    private readonly settingsStore: SettingsRepository,
    private readonly settings: AppSettings,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  coverageView(): CoverageView {
    const threshold = resolveCoverageThreshold(
      this.settingsStore.getCoverageThreshold(),
      this.settings.threshold,
    );
    const scans: ScanView[] = [];
    const files: CoverageFileView[] = [];
    for (const repo of this.settings.repos) {
      const branch = this.baseBranch.current(repo.owner, repo.name);
      const scan = this.scans.latestFor(repo.owner, repo.name, branch);
      const snapshot = this.coverage.latestFor(repo.owner, repo.name, branch);
      if (scan) {
        const stored = Math.max(
          this.scans.countFor(repo.owner, repo.name, branch),
          this.coverage.countFor(repo.owner, repo.name, branch),
        );
        scans.push({
          id: scan.id,
          repository: repositoryKey(scan),
          owner: scan.owner,
          name: scan.name,
          branch: scan.branch,
          status: scan.status,
          error: scan.error,
          previousCount:
            scan.status === 'completed' ? Math.max(0, stored - 1) : 0,
          scannedAt: snapshot?.scannedAt.toISOString() ?? null,
        });
      }
      if (!snapshot) {
        continue;
      }
      for (const file of snapshot.files) {
        if (!isImprovingSourceFile(file.filePath)) {
          continue;
        }
        files.push({
          repository: repositoryKey(snapshot),
          owner: snapshot.owner,
          name: snapshot.name,
          branch: snapshot.branch,
          filePath: file.filePath,
          percentage: file.percentage.value,
          belowThreshold: file.percentage.isBelow(threshold),
        });
      }
    }
    return { threshold, scans, files };
  }

  listJobs(): ImprovementJobView[] {
    return this.jobs
      .list()
      .map(toJobView)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }
}
