import { randomUUID } from 'node:crypto';
import type { AppSettings } from '../config/app-settings';
import { repositoryKey, type TargetRepo } from '../config/target-repo';
import type { CoverageScanRepository } from '../domain/scan/coverage-scan-repository';
import { CoverageScan } from '../domain/scan/coverage-scan';
import type { ResolveBaseBranch } from './resolve-base-branch';

export class RequestCoverageScan {
  constructor(
    private readonly scans: CoverageScanRepository,
    private readonly settings: AppSettings,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  execute(only?: TargetRepo): {
    scans: { id: string; status: string; repository: string; branch: string }[];
  } {
    const repos = only
      ? this.settings.repos.filter(
          (repo) => repo.owner === only.owner && repo.name === only.name,
        )
      : this.settings.repos;
    const queued = repos.map((repo) => {
      const branch = this.baseBranch.current(repo.owner, repo.name);
      const latest = this.scans.latestFor(repo.owner, repo.name, branch);
      if (latest?.isActive()) {
        return {
          id: latest.id,
          status: latest.status,
          repository: repositoryKey(repo),
          branch,
        };
      }
      const scan = CoverageScan.queued(
        randomUUID(),
        repo.owner,
        repo.name,
        branch,
      );
      this.scans.save(scan);
      return {
        id: scan.id,
        status: scan.status,
        repository: repositoryKey(repo),
        branch,
      };
    });
    return { scans: queued };
  }
}
