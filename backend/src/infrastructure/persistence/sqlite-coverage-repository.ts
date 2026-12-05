import { Injectable } from '@nestjs/common';
import { CoveragePercentage } from '../../domain/coverage/coverage-percentage';
import { CoverageSnapshot } from '../../domain/coverage/coverage-snapshot';
import type { CoverageRepository } from '../../domain/coverage/coverage-repository';
import { SourceFileCoverage } from '../../domain/coverage/source-file-coverage';
import { readNumber, readString, type SqliteRow } from './sqlite-row';
import { SqliteDatabase } from './sqlite-database';

@Injectable()
export class SqliteCoverageRepository implements CoverageRepository {
  constructor(private readonly database: SqliteDatabase) {}

  latest(): CoverageSnapshot | null {
    const row = this.database.connection
      .prepare(
        `SELECT id, owner, name, branch, scanned_at
         FROM coverage_snapshots
         ORDER BY scanned_at DESC
         LIMIT 1`,
      )
      .get();
    return row ? this.toSnapshot(row) : null;
  }

  latestFor(
    owner: string,
    name: string,
    branch: string,
  ): CoverageSnapshot | null {
    const row = this.database.connection
      .prepare(
        `SELECT id, owner, name, branch, scanned_at
         FROM coverage_snapshots
         WHERE owner = ? AND name = ? AND branch = ?
         ORDER BY scanned_at DESC
         LIMIT 1`,
      )
      .get(owner, name, branch);
    return row ? this.toSnapshot(row) : null;
  }

  latestByRepo(): CoverageSnapshot[] {
    return this.database.connection
      .prepare(
        `SELECT s.id, s.owner, s.name, s.branch, s.scanned_at
         FROM coverage_snapshots s
         INNER JOIN (
           SELECT owner, name, MAX(scanned_at) AS scanned_at
           FROM coverage_snapshots
           GROUP BY owner, name
         ) latest
           ON s.owner = latest.owner
          AND s.name = latest.name
          AND s.scanned_at = latest.scanned_at
         ORDER BY s.owner, s.name`,
      )
      .all()
      .map((row) => this.toSnapshot(row));
  }

  save(snapshot: CoverageSnapshot): void {
    const upsert = this.database.connection.prepare(
      `INSERT INTO coverage_snapshots (id, owner, name, branch, scanned_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         owner = excluded.owner,
         name = excluded.name,
         branch = excluded.branch,
         scanned_at = excluded.scanned_at`,
    );
    const deleteFiles = this.database.connection.prepare(
      `DELETE FROM source_file_coverages WHERE snapshot_id = ?`,
    );
    const insertFile = this.database.connection.prepare(
      `INSERT INTO source_file_coverages (snapshot_id, file_path, percentage)
       VALUES (?, ?, ?)`,
    );

    this.database.transaction(() => {
      upsert.run(
        snapshot.id,
        snapshot.owner,
        snapshot.name,
        snapshot.branch,
        snapshot.scannedAt.toISOString(),
      );
      deleteFiles.run(snapshot.id);
      for (const file of snapshot.files) {
        insertFile.run(snapshot.id, file.filePath, file.percentage.value);
      }
    });
  }

  countFor(owner: string, name: string, branch: string): number {
    const row = this.database.connection
      .prepare(
        `SELECT COUNT(*) AS total
         FROM coverage_snapshots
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
        `SELECT id FROM coverage_snapshots
         WHERE owner = ? AND name = ? AND branch = ? AND id != ?`,
      )
      .all(owner, name, branch, latest.id)
      .map((row) => readString(row, 'id'));
    if (ids.length === 0) {
      return 0;
    }
    const deleteFiles = this.database.connection.prepare(
      `DELETE FROM source_file_coverages WHERE snapshot_id = ?`,
    );
    const deleteSnapshot = this.database.connection.prepare(
      `DELETE FROM coverage_snapshots WHERE id = ?`,
    );
    this.database.transaction(() => {
      for (const id of ids) {
        deleteFiles.run(id);
        deleteSnapshot.run(id);
      }
    });
    return ids.length;
  }

  deleteFor(owner: string, name: string): void {
    this.database.transaction(() => {
      this.database.connection
        .prepare(
          `DELETE FROM source_file_coverages
           WHERE snapshot_id IN (
             SELECT id FROM coverage_snapshots WHERE owner = ? AND name = ?
           )`,
        )
        .run(owner, name);
      this.database.connection
        .prepare(
          `DELETE FROM coverage_snapshots WHERE owner = ? AND name = ?`,
        )
        .run(owner, name);
    });
  }

  private toSnapshot(row: SqliteRow): CoverageSnapshot {
    const id = readString(row, 'id');
    const files = this.database.connection
      .prepare(
        `SELECT file_path, percentage
         FROM source_file_coverages
         WHERE snapshot_id = ?
         ORDER BY file_path`,
      )
      .all(id)
      .map(
        (file) =>
          new SourceFileCoverage(
            readString(file, 'file_path'),
            CoveragePercentage.of(readNumber(file, 'percentage')),
          ),
      );

    return new CoverageSnapshot(
      id,
      readString(row, 'owner'),
      readString(row, 'name'),
      readString(row, 'branch') || 'main',
      new Date(readString(row, 'scanned_at')),
      files,
    );
  }
}
