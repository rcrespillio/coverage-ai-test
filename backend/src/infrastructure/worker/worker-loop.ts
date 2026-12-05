import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppSettings } from '../../config/app-settings';
import { RunCoverageScan } from '../../application/run-coverage-scan';
import { RunImprovement } from '../../application/run-improvement';
import { CoverageScan } from '../../domain/scan/coverage-scan';
import { ResolveBaseBranch } from '../../application/resolve-base-branch';
import { SqliteCoverageRepository } from '../persistence/sqlite-coverage-repository';
import { SqliteJobRepository } from '../persistence/sqlite-job-repository';
import { SqliteScanRepository } from '../persistence/sqlite-scan-repository';
import { SqliteSettingsRepository } from '../persistence/sqlite-settings-repository';
import { PackageCoverageRunner } from '../coverage/package-coverage-runner';
import { SimpleGitWorkspace } from '../git/simple-git-workspace';
import { HttpGithubClient } from '../github/http-github-client';
import type { TestGenerator } from '../ai/test-generator';
import { TEST_GENERATOR } from '../ai/tokens';

const POLL_MS = 1000;
const INTERRUPTED = 'proceso interrumpido';

@Injectable()
export class WorkerLoop implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerLoop.name);
  private running = false;
  private readonly inflight = new Set<Promise<void>>();

  constructor(
    private readonly settings: AppSettings,
    private readonly scans: SqliteScanRepository,
    private readonly jobs: SqliteJobRepository,
    private readonly coverage: SqliteCoverageRepository,
    private readonly store: SqliteSettingsRepository,
    private readonly git: SimpleGitWorkspace,
    private readonly runner: PackageCoverageRunner,
    @Inject(TEST_GENERATOR) private readonly generator: TestGenerator,
    private readonly github: HttpGithubClient,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || !this.settings.configured) {
      return;
    }
    this.jobs.failInterrupted(INTERRUPTED);
    this.scans.failInterrupted(INTERRUPTED);
    this.enqueueMissingScans();
    this.running = true;
    void this.loop();
  }

  onModuleDestroy(): void {
    this.running = false;
  }

  private async loop(): Promise<void> {
    const baseBranch = new ResolveBaseBranch(this.store, this.settings);
    const runScan = new RunCoverageScan(
      this.scans,
      this.coverage,
      this.git,
      this.runner,
      baseBranch,
    );
    const runImprovement = new RunImprovement(
      this.jobs,
      this.git,
      this.generator,
      this.github,
      baseBranch,
    );

    while (this.running) {
      try {
        let started = 0;
        for (const repo of this.settings.repos) {
          const job = this.jobs.claimNext(
            repo.owner,
            repo.name,
            this.settings.maxWorkers,
          );
          if (job) {
            this.logger.log(`Job ${job.id} ${job.filePath}`);
            this.track(runImprovement.execute(job));
            started += 1;
          }
        }
        if (started === 0) {
          for (const repo of this.settings.repos) {
            const scan = this.scans.claimNext(repo.owner, repo.name);
            if (scan) {
              this.logger.log(`Scan ${scan.id} ${scan.owner}/${scan.name}`);
              this.track(runScan.execute(scan));
              started += 1;
            }
          }
        }
        if (started > 0) {
          continue;
        }
      } catch (error) {
        this.logger.error(error);
      }
      if (this.inflight.size === 0) {
        await sleep(POLL_MS);
      } else {
        await Promise.race(this.inflight);
      }
    }
  }

  private track(work: Promise<void>): void {
    const task = work.catch((error: unknown) => {
      this.logger.error(error);
    });
    this.inflight.add(task);
    void task.finally(() => {
      this.inflight.delete(task);
    });
  }

  private enqueueMissingScans(): void {
    const baseBranch = new ResolveBaseBranch(this.store, this.settings);
    for (const repo of this.settings.repos) {
      const branch = baseBranch.current(repo.owner, repo.name);
      if (this.coverage.latestFor(repo.owner, repo.name, branch)) {
        continue;
      }
      const latest = this.scans.latestFor(repo.owner, repo.name, branch);
      if (latest?.isActive()) {
        continue;
      }
      this.scans.save(
        CoverageScan.queued(randomUUID(), repo.owner, repo.name, branch),
      );
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
