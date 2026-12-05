import { ImprovementJob } from '../domain/improvement/improvement-job';
import type { GithubClient, PullRequestInfo } from '../infrastructure/github/github-client';
import { SqliteDatabase } from '../infrastructure/persistence/sqlite-database';
import { SqliteJobRepository } from '../infrastructure/persistence/sqlite-job-repository';
import { DismissJob } from './dismiss-job';

class FakeGithub implements GithubClient {
  closed: number[] = [];
  deleted: string[] = [];
  pr: PullRequestInfo = {
    number: 1,
    url: 'https://github.com/acme/widget/pull/1',
    open: true,
    merged: false,
    headRef: 'coverage/src-a',
  };

  openPullRequest(): never {
    throw new Error('not used');
  }

  async getPullRequest(): Promise<PullRequestInfo> {
    return this.pr;
  }

  async closePullRequest(
    _owner: string,
    _repo: string,
    number: number,
  ): Promise<void> {
    this.closed.push(number);
    this.pr = { ...this.pr, open: false };
  }

  async deleteBranch(
    _owner: string,
    _repo: string,
    branch: string,
  ): Promise<void> {
    this.deleted.push(branch);
  }
}

describe('DismissJob', () => {
  let database: SqliteDatabase;
  let jobs: SqliteJobRepository;
  let github: FakeGithub;
  let useCase: DismissJob;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    database = new SqliteDatabase();
    jobs = new SqliteJobRepository(database);
    github = new FakeGithub();
    useCase = new DismissJob(jobs, github);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('deletes a failed job without talking to GitHub', async () => {
    jobs.save(
      ImprovementJob.queued('job-1', 'acme', 'widget', 'src/a.ts', 'main').fail(
        'boom',
      ),
    );
    await useCase.execute('job-1');
    expect(jobs.findById('job-1')).toBeNull();
    expect(github.closed).toEqual([]);
  });

  it('closes an open pull request and deletes the job', async () => {
    jobs.save(
      ImprovementJob.queued(
        'job-1',
        'acme',
        'widget',
        'src/a.ts',
        'main',
      ).complete('https://github.com/acme/widget/pull/1'),
    );
    await useCase.execute('job-1');
    expect(jobs.findById('job-1')).toBeNull();
    expect(github.closed).toEqual([1]);
    expect(github.deleted).toEqual(['coverage/src-a']);
  });

  it('discards a merged pull request without closing it', async () => {
    github.pr = { ...github.pr, open: false, merged: true };
    jobs.save(
      ImprovementJob.queued(
        'job-1',
        'acme',
        'widget',
        'src/a.ts',
        'main',
      ).complete('https://github.com/acme/widget/pull/1'),
    );
    await useCase.execute('job-1');
    expect(jobs.findById('job-1')).toBeNull();
    expect(github.closed).toEqual([]);
    expect(github.deleted).toEqual([]);
  });

  it('rejects jobs that are still running', async () => {
    jobs.save(
      ImprovementJob.queued(
        'job-1',
        'acme',
        'widget',
        'src/a.ts',
        'main',
      ).markPreparing(),
    );
    await expect(useCase.execute('job-1')).rejects.toThrow(
      'Only failed or finished jobs can be dismissed',
    );
    expect(jobs.findById('job-1')?.status).toBe('preparing');
  });

  it('clears every failed job and leaves the rest', () => {
    jobs.save(
      ImprovementJob.queued('job-1', 'acme', 'widget', 'src/a.ts', 'main').fail(
        'boom',
      ),
    );
    jobs.save(
      ImprovementJob.queued('job-2', 'acme', 'widget', 'src/b.ts', 'main').fail(
        'nope',
      ),
    );
    jobs.save(
      ImprovementJob.queued(
        'job-3',
        'acme',
        'widget',
        'src/c.ts',
        'main',
      ).complete('https://github.com/acme/widget/pull/3'),
    );

    expect(useCase.executeFailed()).toBe(2);
    expect(jobs.findById('job-1')).toBeNull();
    expect(jobs.findById('job-2')).toBeNull();
    expect(jobs.findById('job-3')?.status).toBe('completed');
  });
});
