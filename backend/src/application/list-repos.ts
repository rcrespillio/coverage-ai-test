import { repositoryKey, type TargetRepo } from '../config/target-repo';
import type { AppSettings } from '../config/app-settings';
import type { GitWorkspace } from '../infrastructure/git/git-workspace';
import { ResolveBaseBranch } from './resolve-base-branch';

export type RepoView = {
  owner: string;
  name: string;
  repository: string;
  branch: string;
  branches: string[];
};

export class ListRepos {
  constructor(
    private readonly settings: AppSettings,
    private readonly git: GitWorkspace,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  async execute(): Promise<RepoView[]> {
    return Promise.all(this.settings.repos.map((repo) => this.view(repo)));
  }

  private async view(repo: TargetRepo): Promise<RepoView> {
    const detected = await this.git.detectDefaultBranch(repo);
    const branch = this.baseBranch.forRepo(repo.owner, repo.name, detected);
    const listed = await this.git.listRemoteBranches(repo);
    const branches = listed.includes(branch)
      ? listed
      : [branch, ...listed.filter((name) => name !== branch)];
    return {
      owner: repo.owner,
      name: repo.name,
      repository: repositoryKey(repo),
      branch,
      branches,
    };
  }
}
