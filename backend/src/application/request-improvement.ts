import { randomUUID } from 'node:crypto';
import type { AppSettings } from '../config/app-settings';
import type { CoverageRepository } from '../domain/coverage/coverage-repository';
import { SourceFilePath } from '../domain/coverage/source-file-path';
import { parsePullRequestUrl } from '../domain/github/pull-request-ref';
import {
  generationHold,
  type HeldPullRequest,
} from '../domain/improvement/generation-hold';
import { ImprovementJob } from '../domain/improvement/improvement-job';
import type { ImprovementJobRepository } from '../domain/improvement/improvement-job-repository';
import { resolveCoverageThreshold } from '../domain/settings/coverage-threshold';
import type { SettingsRepository } from '../domain/settings/settings-repository';
import {
  pullRequestState,
  type GithubClient,
} from '../infrastructure/github/github-client';
import { toJobView, type ImprovementJobView } from './get-dashboard';
import type { ResolveBaseBranch } from './resolve-base-branch';

export class RequestImprovement {
  constructor(
    private readonly coverage: CoverageRepository,
    private readonly jobs: ImprovementJobRepository,
    private readonly settings: AppSettings,
    private readonly settingsStore: SettingsRepository,
    private readonly baseBranch: ResolveBaseBranch,
    private readonly github: GithubClient,
  ) {}

  async execute(
    filePath: string,
    owner: string,
    name: string,
  ): Promise<ImprovementJobView> {
    const allowed = this.settings.repos.some(
      (repo) => repo.owner === owner && repo.name === name,
    );
    if (!allowed) {
      throw new Error(`Repository ${owner}/${name} is not configured`);
    }

    const path = SourceFilePath.of(filePath);
    const branch = this.baseBranch.current(owner, name);
    const snapshot = this.coverage.latestFor(owner, name, branch);
    if (!snapshot) {
      throw new Error('Scan coverage before requesting an improvement');
    }

    const file = snapshot.files.find((entry) => entry.filePath === path.value);
    if (!file) {
      throw new Error(
        `File ${path.value} is not in the latest coverage snapshot`,
      );
    }
    const threshold = resolveCoverageThreshold(
      this.settingsStore.getCoverageThreshold(),
      this.settings.threshold,
    );
    if (!file.percentage.isBelow(threshold)) {
      throw new Error(
        `${path.value} is already at ${file.percentage.value}% (threshold ${threshold}%)`,
      );
    }

    const related = this.jobs
      .list()
      .filter(
        (job) =>
          job.owner === owner &&
          job.name === name &&
          job.branch === branch &&
          job.filePath === path.value,
      );
    if (related.some((job) => job.isInProgress())) {
      throw new Error('Tests for this file are already in progress');
    }
    const pullRequests: HeldPullRequest[] = [];
    for (const job of related) {
      if (job.status !== 'completed' || !job.pullRequestUrl) {
        continue;
      }
      pullRequests.push({
        state: await this.pullRequestStateOf(job.pullRequestUrl),
        updatedAt: job.updatedAt,
      });
    }
    const hold = generationHold(snapshot.scannedAt, pullRequests);
    if (hold === 'open') {
      throw new Error('This file already has an open pull request');
    }
    if (hold === 'outdated') {
      throw new Error(
        'Coverage for this file is outdated. Scan again before generating more tests',
      );
    }

    const job = ImprovementJob.queued(
      randomUUID(),
      owner,
      name,
      path.value,
      branch,
    );
    this.jobs.save(job);
    return toJobView(job);
  }

  private async pullRequestStateOf(url: string) {
    try {
      const ref = parsePullRequestUrl(url);
      const info = await this.github.getPullRequest(
        ref.owner,
        ref.repo,
        ref.number,
      );
      return pullRequestState(info);
    } catch {
      return null;
    }
  }
}
