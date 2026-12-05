import { randomUUID } from 'node:crypto';
import { CoverageSnapshot } from '../domain/coverage/coverage-snapshot';
import type { CoverageRepository } from '../domain/coverage/coverage-repository';
import type { CoverageScan } from '../domain/scan/coverage-scan';
import type { CoverageScanRepository } from '../domain/scan/coverage-scan-repository';
import type { CoverageRunner } from '../infrastructure/coverage/coverage-runner';
import type { GitWorkspace } from '../infrastructure/git/git-workspace';
import { errorMessage } from '../shared/error-message';
import { ResolveBaseBranch } from './resolve-base-branch';

export class RunCoverageScan {
  constructor(
    private readonly scans: CoverageScanRepository,
    private readonly coverage: CoverageRepository,
    private readonly git: GitWorkspace,
    private readonly runner: CoverageRunner,
    private readonly baseBranch: ResolveBaseBranch,
  ) {}

  async execute(scan: CoverageScan): Promise<void> {
    try {
      const repo = { owner: scan.owner, name: scan.name };
      const detected = await this.git.detectDefaultBranch(repo);
      const base =
        scan.branch ||
        this.baseBranch.forRepo(scan.owner, scan.name, detected);
      const directory = await this.git.sync(repo, base);
      const files = await this.runner.run(directory);
      this.coverage.save(
        new CoverageSnapshot(
          randomUUID(),
          scan.owner,
          scan.name,
          base,
          new Date(),
          files,
        ),
      );
      this.scans.save(scan.complete());
    } catch (error) {
      this.scans.save(scan.fail(errorMessage(error)));
    }
  }
}
