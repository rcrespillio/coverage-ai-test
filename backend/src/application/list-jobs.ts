import type { ImprovementJobRepository } from '../domain/improvement/improvement-job-repository';
import { parsePullRequestUrl } from '../domain/github/pull-request-ref';
import {
  pullRequestState,
  type GithubClient,
} from '../infrastructure/github/github-client';
import { toJobView, type ImprovementJobView } from './get-dashboard';

export class ListJobs {
  constructor(
    private readonly jobs: ImprovementJobRepository,
    private readonly github: GithubClient,
  ) {}

  async execute(): Promise<ImprovementJobView[]> {
    const views = await Promise.all(
      this.jobs.list().map(async (job) => {
        const view = toJobView(job);
        if (job.status !== 'completed' || !job.pullRequestUrl) {
          return view;
        }
        try {
          const ref = parsePullRequestUrl(job.pullRequestUrl);
          const info = await this.github.getPullRequest(
            ref.owner,
            ref.repo,
            ref.number,
          );
          return { ...view, pullRequestState: pullRequestState(info) };
        } catch {
          return view;
        }
      }),
    );
    return views.sort((left, right) =>
      right.updatedAt.localeCompare(left.updatedAt),
    );
  }
}
