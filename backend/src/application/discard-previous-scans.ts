import type { AppSettings } from '../config/app-settings';
import type { TargetRepo } from '../config/target-repo';
import type { CoverageRepository } from '../domain/coverage/coverage-repository';
import type { CoverageScanRepository } from '../domain/scan/coverage-scan-repository';
import type { ResolveBaseBranch } from './resolve-base-branch';

export type DiscardedScans = {
  scans: number;
  snapshots: number;
};

export class DiscardPreviousScans {
  constructor(
    private readonly coverage: CoverageRepository,
    private readonly scans: CoverageScanRepository,
    private readonly settings: AppSettings,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  execute(only?: TargetRepo): DiscardedScans {
    const repos = only
      ? this.settings.repos.filter(
          (repo) => repo.owner === only.owner && repo.name === only.name,
        )
      : this.settings.repos;
    if (only && repos.length === 0) {
      throw new Error('Repository is not configured');
    }
    let scans = 0;
    let snapshots = 0;
    for (const repo of repos) {
      const branch = this.baseBranch.current(repo.owner, repo.name);
      if (this.scans.hasActive(repo.owner, repo.name, branch)) {
        throw new Error(
          'Esperá a que termine el escaneo para borrar los anteriores',
        );
      }
      const latest = this.scans.latestFor(repo.owner, repo.name, branch);
      if (!latest || latest.status !== 'completed') {
        continue;
      }
      scans += this.scans.deleteOlder(repo.owner, repo.name, branch);
      snapshots += this.coverage.deleteOlder(repo.owner, repo.name, branch);
    }
    return { scans, snapshots };
  }
}
