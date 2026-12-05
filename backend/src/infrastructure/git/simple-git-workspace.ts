import { Injectable } from '@nestjs/common';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { AppSettings } from '../../config/app-settings';
import { repositoryKey, type TargetRepo } from '../../config/target-repo';
import type { BranchResult, GitWorkspace } from './git-workspace';

const TEST_FILE = /\.(test|spec)\.tsx?$/;

@Injectable()
export class SimpleGitWorkspace implements GitWorkspace {
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(private readonly settings: AppSettings) {}

  async sync(repo: TargetRepo, base: string): Promise<string> {
    return this.withRepoLock(repo, async () => {
      const git = await this.readyClone(repo);
      await git.reset(['--hard']);
      await git.clean('f', ['-d']);
      await git.checkout(['-B', base, `origin/${base}`]);
      await git.reset(['--hard', `origin/${base}`]);
      return this.settings.workspaceDir(repo);
    });
  }

  async createBranch(
    repo: TargetRepo,
    filePath: string,
    jobId: string,
    base: string,
  ): Promise<BranchResult> {
    return this.withRepoLock(repo, async () => {
      const git = await this.readyClone(repo);
      const branch = branchName(filePath, jobId);
      const worktree = join(this.settings.workspaceDir(repo), 'jobs', jobId);
      mkdirSync(join(this.settings.workspaceDir(repo), 'jobs'), {
        recursive: true,
      });
      if (existsSync(worktree)) {
        await git.raw(['worktree', 'remove', '--force', worktree]).catch(() => {
          /* leftover dir */
        });
      }
      await git.raw(['worktree', 'add', '-B', branch, worktree, `origin/${base}`]);
      return { directory: worktree, branch, base };
    });
  }

  async commitTestChanges(
    directory: string,
    message: string,
  ): Promise<string[]> {
    const git = simpleGit(directory);
    const status = await git.status();
    const changed = [
      ...status.not_added,
      ...status.created,
      ...status.modified,
      ...status.renamed.map((file) => file.to),
    ].map((file) => file.replaceAll('\\', '/'));
    const tests = [...new Set(changed.filter((file) => TEST_FILE.test(file)))];
    if (tests.length === 0) {
      return [];
    }

    await git.addConfig('user.email', 'coverage@local', false, 'local');
    await git.addConfig('user.name', 'Coverage Improver', false, 'local');
    await git.add(tests);
    await git.commit(message);
    return tests;
  }

  async push(
    directory: string,
    repo: TargetRepo,
    branch: string,
  ): Promise<void> {
    const git = simpleGit(directory);
    await this.withAuthenticatedOrigin(repo, git, () =>
      git.push('origin', branch, ['-u']),
    );
  }

  async listRemoteBranches(repo: TargetRepo): Promise<string[]> {
    const directory = this.settings.workspaceDir(repo);
    if (!existsSync(join(directory, '.git'))) {
      return [];
    }
    return this.withRepoLock(repo, async () => {
      const git = this.git(repo);
      const raw = await git.raw([
        'for-each-ref',
        '--format=%(refname:short)',
        'refs/remotes/origin',
      ]);
      return [
        ...new Set(
          raw
            .split('\n')
            .map((line) => line.trim().replace(/^origin\//, ''))
            .filter(
              (name) =>
                name.length > 0 && name !== 'HEAD' && name !== 'origin',
            ),
        ),
      ].sort();
    });
  }

  async detectDefaultBranch(repo: TargetRepo): Promise<string> {
    const directory = this.settings.workspaceDir(repo);
    if (!existsSync(join(directory, '.git'))) {
      return 'main';
    }
    return this.withRepoLock(repo, async () => this.readOriginHead(this.git(repo)));
  }

  private withRepoLock<T>(
    repo: TargetRepo,
    work: () => Promise<T>,
  ): Promise<T> {
    const key = repositoryKey(repo);
    const previous = this.locks.get(key) ?? Promise.resolve();
    const next = previous.then(work, work);
    this.locks.set(
      key,
      next.then(
        () => undefined,
        () => undefined,
      ),
    );
    return next;
  }

  private async readyClone(repo: TargetRepo): Promise<SimpleGit> {
    const directory = this.settings.workspaceDir(repo);
    mkdirSync(this.settings.workspacesDir, { recursive: true });
    if (!existsSync(join(directory, '.git'))) {
      await simpleGit().clone(this.authenticatedUrl(repo), directory);
      await this.git(repo).remote([
        'set-url',
        'origin',
        this.settings.cloneUrl(repo),
      ]);
    }
    const git = this.git(repo);
    await this.withAuthenticatedOrigin(repo, git, () => git.fetch());
    return git;
  }

  private async readOriginHead(git: SimpleGit): Promise<string> {
    try {
      const name = (await git.revparse(['--abbrev-ref', 'origin/HEAD'])).trim();
      return name.replace(/^origin\//, '') || 'main';
    } catch {
      await git.raw(['remote', 'set-head', 'origin', '-a']);
      const name = (await git.revparse(['--abbrev-ref', 'origin/HEAD'])).trim();
      return name.replace(/^origin\//, '') || 'main';
    }
  }

  private git(repo: TargetRepo): SimpleGit {
    return simpleGit(this.settings.workspaceDir(repo));
  }

  private authenticatedUrl(repo: TargetRepo): string {
    return `https://x-access-token:${this.settings.githubToken}@github.com/${repo.owner}/${repo.name}.git`;
  }

  private async withAuthenticatedOrigin(
    repo: TargetRepo,
    git: SimpleGit,
    work: () => Promise<unknown>,
  ): Promise<void> {
    await git.remote(['set-url', 'origin', this.authenticatedUrl(repo)]);
    try {
      await work();
    } finally {
      await git.remote(['set-url', 'origin', this.settings.cloneUrl(repo)]);
    }
  }
}

function branchName(filePath: string, jobId: string): string {
  const slug = filePath
    .replace(/\.(tsx?)$/, '')
    .replaceAll(/[^\w]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 40);
  return `coverage/${slug}-${jobId.slice(0, 8)}`;
}
