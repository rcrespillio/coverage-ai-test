import { randomUUID } from 'node:crypto';
import type { AppSettings } from '../config/app-settings';
import type { CoverageRepository } from '../domain/coverage/coverage-repository';
import { parseBaseBranch } from '../domain/settings/base-branch';
import type { CoverageScanRepository } from '../domain/scan/coverage-scan-repository';
import { CoverageScan } from '../domain/scan/coverage-scan';
import type { SettingsRepository } from '../domain/settings/settings-repository';
import type { ResolveBaseBranch } from './resolve-base-branch';

export class UpdateBaseBranch {
  constructor(
    private readonly store: SettingsRepository,
    private readonly settings: AppSettings,
    private readonly coverage: CoverageRepository,
    private readonly scans: CoverageScanRepository,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  execute(owner: string, name: string, branch: unknown): string {
    const allowed = this.settings.repos.some(
      (repo) => repo.owner === owner && repo.name === name,
    );
    if (!allowed) {
      throw new Error(`Repository ${owner}/${name} is not configured`);
    }
    const value = parseBaseBranch(branch);
    const previous = this.baseBranch.current(owner, name);
    this.store.saveBaseBranch(owner, name, value);
    if (previous !== value) {
      this.coverage.deleteFor(owner, name);
      this.scans.failQueued(owner, name, 'rama cambiada');
      this.scans.save(
        CoverageScan.queued(randomUUID(), owner, name, value),
      );
    }
    return value;
  }
}
