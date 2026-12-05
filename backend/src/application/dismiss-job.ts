import { parsePullRequestUrl } from '../domain/github/pull-request-ref';
import type { ImprovementJobRepository } from '../domain/improvement/improvement-job-repository';
import type { GithubClient } from '../infrastructure/github/github-client';

export class DismissJob {
  constructor(
    private readonly jobs: ImprovementJobRepository,
    private readonly github: GithubClient,
  ) {}

  async execute(id: string): Promise<void> {
    const job = this.jobs.findById(id);
    if (!job) {
      throw new Error(`Job ${id} was not found`);
    }
    if (!job.canDismiss()) {
      throw new Error('Only failed or finished jobs can be dismissed');
    }

    if (job.status === 'completed' && job.pullRequestUrl) {
      const ref = parsePullRequestUrl(job.pullRequestUrl);
      const info = await this.github.getPullRequest(
        ref.owner,
        ref.repo,
        ref.number,
      );
      if (info.open) {
        await this.github.closePullRequest(ref.owner, ref.repo, ref.number);
      }
      if (info.headRef && !info.merged) {
        await this.github.deleteBranch(ref.owner, ref.repo, info.headRef);
      }
    }

    this.jobs.delete(job.id);
  }

  executeFailed(): number {
    return this.jobs.deleteFailed();
  }
}
