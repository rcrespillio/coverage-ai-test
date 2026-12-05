import type { ImprovementJob } from '../domain/improvement/improvement-job';
import type { ImprovementJobRepository } from '../domain/improvement/improvement-job-repository';
import type { TestGenerator } from '../infrastructure/ai/test-generator';
import type { GitWorkspace } from '../infrastructure/git/git-workspace';
import type { GithubClient } from '../infrastructure/github/github-client';
import { errorMessage } from '../shared/error-message';
import { ResolveBaseBranch } from './resolve-base-branch';

export class RunImprovement {
  constructor(
    private readonly jobs: ImprovementJobRepository,
    private readonly git: GitWorkspace,
    private readonly generator: TestGenerator,
    private readonly github: GithubClient,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  async execute(job: ImprovementJob): Promise<void> {
    const repo = { owner: job.owner, name: job.name };
    try {
      const detected = await this.git.detectDefaultBranch(repo);
      const base =
        job.branch ||
        this.baseBranch.forRepo(job.owner, job.name, detected);
      const branch = await this.git.createBranch(
        repo,
        job.filePath,
        job.id,
        base,
      );
      const generating = job.markGenerating();
      this.jobs.save(generating);
      await this.generator.generate({
        workspace: branch.directory,
        filePath: job.filePath,
      });

      const tests = await this.git.commitTestChanges(
        branch.directory,
        `Add tests for ${job.filePath}`,
      );
      if (tests.length === 0) {
        throw new Error('The AI CLI did not produce any test file changes');
      }

      const opening = generating.markOpeningPr();
      this.jobs.save(opening);
      await this.git.push(branch.directory, repo, branch.branch);
      const pullRequest = await this.github.openPullRequest({
        owner: job.owner,
        repo: job.name,
        head: branch.branch,
        base: branch.base,
        title: `Improve coverage for ${job.filePath}`,
        body: [
          `Generated tests for \`${job.filePath}\`.`,
          '',
          `Files: ${tests.map((file) => `\`${file}\``).join(', ')}`,
        ].join('\n'),
      });
      this.jobs.save(opening.complete(pullRequest.url));
    } catch (error) {
      this.jobs.save(job.fail(errorMessage(error)));
    }
  }
}
