import { Injectable } from '@nestjs/common';
import { join } from 'node:path';
import { parseBaseBranch } from '../domain/settings/base-branch';
import { parseTargetRepos, type TargetRepo } from './target-repo';

@Injectable()
export class AppSettings {
  get repos(): TargetRepo[] {
    return parseTargetRepos(process.env.GITHUB_OWNER, process.env.GITHUB_REPO);
  }

  get githubToken(): string {
    return required('GITHUB_TOKEN');
  }

  /** Default until the dashboard saves a per-repo branch in SQLite. */
  get defaultBranch(): string | null {
    const raw = process.env.GITHUB_BRANCH?.trim();
    return raw ? parseBaseBranch(raw) : null;
  }

  /** Default until the dashboard saves a value in SQLite. */
  get threshold(): number {
    const raw = process.env.COVERAGE_THRESHOLD ?? '80';
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error('COVERAGE_THRESHOLD must be between 0 and 100');
    }
    return value;
  }

  get aiCli(): string {
    return process.env.AI_CLI ?? 'claude';
  }

  get maxWorkers(): number {
    const raw = process.env.MAX_WORKERS ?? '1';
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1) {
      throw new Error('MAX_WORKERS must be an integer >= 1');
    }
    return value;
  }

  get aiTimeoutMs(): number {
    const raw = process.env.AI_TIMEOUT_MS ?? '600000';
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 1000) {
      throw new Error('AI_TIMEOUT_MS must be at least 1000');
    }
    return value;
  }

  get workspacesDir(): string {
    return join(process.cwd(), 'data', 'workspaces');
  }

  workspaceDir(repo: TargetRepo): string {
    return join(this.workspacesDir, `${repo.owner}-${repo.name}`);
  }

  cloneUrl(repo: TargetRepo): string {
    return `https://github.com/${repo.owner}/${repo.name}.git`;
  }

  get configured(): boolean {
    return this.repos.length > 0;
  }
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}
