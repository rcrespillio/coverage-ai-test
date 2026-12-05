import { Injectable } from '@nestjs/common';
import { CoverageScan, isScanStatus } from '../../domain/scan/coverage-scan';
import type { CoverageScanRepository } from '../../domain/scan/coverage-scan-repository';
import {
  readNullableString,
  readNumber,
  readString,
  type SqliteRow,
} from './sqlite-row';
import { SqliteDatabase } from './sqlite-database';

const SCAN_COLUMNS =
  'id, owner, name, branch, status, error, created_at, updated_at';

@Injectable()
export class SqliteScanRepository implements CoverageScanRepository {
  constructor(private readonly database: SqliteDatabase) {}

  latest(): CoverageScan | null {
    const row = this.database.connection
      .prepare(
        `SELECT ${SCAN_COLUMNS}
         FROM coverage_scans
         ORDER BY created_at DESC
         LIMIT 1`,
      )
      .get();
    return row ? this.toScan(row) : null;
  }

  latestFor(owner: string, name: string, branch: string): CoverageScan | null {
    const row = this.database.connection
      .prepare(
        `SELECT ${SCAN_COLUMNS}
         FROM coverage_scans
         WHERE owner = ? AND name = ? AND branch = ?
         ORDER BY created_at DESC
         LIMIT 1`,
      )
      .get(owner, name, branch);
    return row ? this.toScan(row) : null;
  }

  latestByRepo(): CoverageScan[] {
    return this.database.connection
      .prepare(
        `SELECT s.id, s.owner, s.name, s.branch, s.status, s.error, s.created_at, s.updated_at
         FROM coverage_scans s
         INNER JOIN (
           SELECT owner, name, MAX(created_at) AS created_at
           FROM coverage_scans
           GROUP BY owner, name
         ) latest
           ON s.owner = latest.owner
          AND s.name = latest.name
          AND s.created_at = latest.created_at
         ORDER BY s.owner, s.name`,
      )
      .all()
      .map((row) => this.toScan(row));
  }

  countFor(owner: string, name: string, branch: string): number {
    const row = this.database.connection
      .prepare(
        `SELECT COUNT(*) AS total
         FROM coverage_scans
         WHERE owner = ? AND name = ? AND branch = ?`,
      )
      .get(owner, name, branch);
    return readNumber(row as SqliteRow, 'total');
  }

  deleteOlder(owner: string, name: string, branch: string): number {
    const latest = this.latestFor(owner, name, branch);
    if (!latest) {
      return 0;
    }
    const ids = this.database.connection
      .prepare(
        `SELECT id FROM coverage_scans
         WHERE owner = ? AND name = ? AND branch = ? AND id != ?`,
      )
      .all(owner, name, branch, latest.id)
      .map((row) => readString(row, 'id'));
    if (ids.length === 0) {
      return 0;
    }
    const remove = this.database.connection.prepare(
      `DELETE FROM coverage_scans WHERE id = ?`,
    );
    this.database.transaction(() => {
      for (const id of ids) {
        remove.run(id);
      }
    });
    return ids.length;
  }

  save(scan: CoverageScan): void {
    this.database.connection
      .prepare(
        `INSERT INTO coverage_scans (id, owner, name, branch, status, error, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           owner = excluded.owner,
           name = excluded.name,
           branch = excluded.branch,
           status = excluded.status,
           error = excluded.error,
           updated_at = excluded.updated_at`,
      )
      .run(
        scan.id,
        scan.owner,
        scan.name,
        scan.branch,
        scan.status,
        scan.error,
        scan.createdAt.toISOString(),
        scan.updatedAt.toISOString(),
      );
  }

  hasActive(owner: string, name: string, branch?: string): boolean {
    const row = branch
      ? this.database.connection
          .prepare(
            `SELECT id FROM coverage_scans
             WHERE owner = ? AND name = ? AND branch = ?
               AND status IN ('queued', 'running')
             LIMIT 1`,
          )
          .get(owner, name, branch)
      : this.database.connection
          .prepare(
            `SELECT id FROM coverage_scans
             WHERE owner = ? AND name = ? AND status IN ('queued', 'running')
             LIMIT 1`,
          )
          .get(owner, name);
    return Boolean(row);
  }

  claimNext(owner: string, name: string): CoverageScan | null {
    let claimed: CoverageScan | null = null;
    this.database.transaction(() => {
      const busyJob = this.database.connection
        .prepare(
          `SELECT id FROM improvement_jobs
           WHERE owner = ? AND name = ?
             AND status IN ('preparing', 'generating', 'opening_pr')
           LIMIT 1`,
        )
        .get(owner, name);
      if (busyJob) {
        return;
      }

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

      const row = this.database.connection
        .prepare(
          `SELECT ${SCAN_COLUMNS}
           FROM coverage_scans
           WHERE owner = ? AND name = ? AND status = 'queued'
           ORDER BY created_at
           LIMIT 1`,
        )
        .get(owner, name);
      if (!row) {
        return;
      }

      const scan = this.toScan(row).markRunning();
      this.save(scan);
      claimed = scan;
    });
    return claimed;
  }

  failQueued(owner: string, name: string, message: string): void {
    this.database.connection
      .prepare(
        `UPDATE coverage_scans
         SET status = 'failed', error = ?, updated_at = ?
         WHERE owner = ? AND name = ? AND status = 'queued'`,
      )
      .run(message, new Date().toISOString(), owner, name);
  }

  failInterrupted(message: string): void {
    this.database.connection
      .prepare(
        `UPDATE coverage_scans
         SET status = 'failed', error = ?, updated_at = ?
         WHERE status = 'running'`,
      )
      .run(message, new Date().toISOString());
  }

  private toScan(row: SqliteRow): CoverageScan {
    const status = readString(row, 'status');
    if (!isScanStatus(status)) {
      throw new Error(`Unknown scan status: ${status}`);
    }
    return new CoverageScan(
      readString(row, 'id'),
      readString(row, 'owner'),
      readString(row, 'name'),
      readString(row, 'branch') || 'main',
      status,
      readNullableString(row, 'error'),
      new Date(readString(row, 'created_at')),
      new Date(readString(row, 'updated_at')),
    );
  }
}
