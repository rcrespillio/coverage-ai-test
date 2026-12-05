import { Injectable } from '@nestjs/common';
import { ImprovementJob } from '../../domain/improvement/improvement-job';
import type { ImprovementJobRepository } from '../../domain/improvement/improvement-job-repository';
import { JobSerializationPolicy } from '../../domain/improvement/job-serialization-policy';
import { isJobStatus } from '../../domain/improvement/job-status';
import {
  readNullableString,
  readNumber,
  readString,
  type SqliteRow,
} from './sqlite-row';
import { SqliteDatabase } from './sqlite-database';

@Injectable()
export class SqliteJobRepository implements ImprovementJobRepository {
  constructor(private readonly database: SqliteDatabase) {}

  list(): ImprovementJob[] {
    return this.database.connection
      .prepare(
        `SELECT id, owner, name, file_path, branch, status, step, pull_request_url, error, created_at, updated_at
         FROM improvement_jobs
         ORDER BY created_at DESC`,
      )
      .all()
      .map((row) => this.toJob(row));
  }

  findById(id: string): ImprovementJob | null {
    const row = this.database.connection
      .prepare(
        `SELECT id, owner, name, file_path, branch, status, step, pull_request_url, error, created_at, updated_at
         FROM improvement_jobs
         WHERE id = ?
         LIMIT 1`,
      )
      .get(id);
    return row ? this.toJob(row) : null;
  }

  findInProgress(owner: string, name: string): ImprovementJob | null {
    const row = this.database.connection
      .prepare(
        `SELECT id, owner, name, file_path, branch, status, step, pull_request_url, error, created_at, updated_at
         FROM improvement_jobs
         WHERE owner = ? AND name = ? AND status IN ('preparing', 'generating', 'opening_pr')
         LIMIT 1`,
      )
      .get(owner, name);
    return row ? this.toJob(row) : null;
  }

  countInProgress(owner: string, name: string): number {
    const row = this.database.connection
      .prepare(
        `SELECT COUNT(*) AS n
         FROM improvement_jobs
         WHERE owner = ? AND name = ? AND status IN ('preparing', 'generating', 'opening_pr')`,
      )
      .get(owner, name);
    if (!row) {
      return 0;
    }
    const value = (row as SqliteRow).n;
    if (typeof value === 'bigint') {
      return Number(value);
    }
    return readNumber(row as SqliteRow, 'n');
  }

  save(job: ImprovementJob): void {
    this.database.connection
      .prepare(
        `INSERT INTO improvement_jobs (
           id, owner, name, file_path, branch, status, step, pull_request_url, error, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           owner = excluded.owner,
           name = excluded.name,
           file_path = excluded.file_path,
           branch = excluded.branch,
           status = excluded.status,
           step = excluded.step,
           pull_request_url = excluded.pull_request_url,
           error = excluded.error,
           updated_at = excluded.updated_at`,
      )
      .run(
        job.id,
        job.owner,
        job.name,
        job.filePath,
        job.branch,
        job.status,
        job.step,
        job.pullRequestUrl,
        job.error,
        job.createdAt.toISOString(),
        job.updatedAt.toISOString(),
      );
  }

  claimNext(
    owner: string,
    name: string,
    maxInProgress = 1,
  ): ImprovementJob | null {
    const policy = new JobSerializationPolicy(maxInProgress);
    let claimed: ImprovementJob | null = null;
    this.database.transaction(() => {
      const busyScan = this.database.connection
        .prepare(
          `SELECT id FROM coverage_scans
           WHERE owner = ? AND name = ? AND status = 'running'
           LIMIT 1`,
        )
        .get(owner, name);
      if (busyScan) {
        return;
      }

      if (!policy.canStart(this.countInProgress(owner, name))) {
        return;
      }

      const row = this.database.connection
        .prepare(
          `SELECT id, owner, name, file_path, branch, status, step, pull_request_url, error, created_at, updated_at
           FROM improvement_jobs
           WHERE owner = ? AND name = ? AND status = 'queued'
           ORDER BY created_at
           LIMIT 1`,
        )
        .get(owner, name);
      if (!row) {
        return;
      }

      const job = this.toJob(row).markPreparing();
      this.save(job);
      claimed = job;
    });
    return claimed;
  }

  delete(id: string): void {
    this.database.connection
      .prepare(`DELETE FROM improvement_jobs WHERE id = ?`)
      .run(id);
  }

  deleteFailed(): number {
    const result = this.database.connection
      .prepare(`DELETE FROM improvement_jobs WHERE status = 'failed'`)
      .run();
    return Number(result.changes);
  }

  failInterrupted(message: string): void {
    this.database.connection
      .prepare(
        `UPDATE improvement_jobs
         SET status = 'failed', error = ?, updated_at = ?
         WHERE status IN ('preparing', 'generating', 'opening_pr')`,
      )
      .run(message, new Date().toISOString());
  }

  private toJob(row: SqliteRow): ImprovementJob {
    const status = readString(row, 'status');
    if (!isJobStatus(status)) {
      throw new Error(`Unknown job status: ${status}`);
    }

    return new ImprovementJob(
      readString(row, 'id'),
      readString(row, 'owner'),
      readString(row, 'name'),
      readString(row, 'file_path'),
      readString(row, 'branch') || 'main',
      status,
      readNullableString(row, 'step'),
      readNullableString(row, 'pull_request_url'),
      readNullableString(row, 'error'),
      new Date(readString(row, 'created_at')),
      new Date(readString(row, 'updated_at')),
    );
  }
}
