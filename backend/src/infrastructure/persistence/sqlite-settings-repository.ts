import { Injectable } from '@nestjs/common';
import { parseBaseBranch } from '../../domain/settings/base-branch';
import { parseCoverageThreshold } from '../../domain/settings/coverage-threshold';
import type { SettingsRepository } from '../../domain/settings/settings-repository';
import { readString, type SqliteRow } from './sqlite-row';
import { SqliteDatabase } from './sqlite-database';

const THRESHOLD_KEY = 'coverage_threshold';

function baseBranchKey(owner: string, name: string): string {
  return `base_branch:${owner}/${name}`;
}

@Injectable()
export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly database: SqliteDatabase) {}

  getCoverageThreshold(): number | null {
    const row = this.database.connection
      .prepare(`SELECT value FROM app_settings WHERE key = ?`)
      .get(THRESHOLD_KEY);
    if (!row) {
      return null;
    }
    return parseCoverageThreshold(readString(row as SqliteRow, 'value'));
  }

  saveCoverageThreshold(value: number): void {
    const threshold = parseCoverageThreshold(value);
    this.database.connection
      .prepare(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(THRESHOLD_KEY, String(threshold));
  }

  getBaseBranch(owner: string, name: string): string | null {
    const row = this.database.connection
      .prepare(`SELECT value FROM app_settings WHERE key = ?`)
      .get(baseBranchKey(owner, name));
    if (!row) {
      return null;
    }
    return parseBaseBranch(readString(row as SqliteRow, 'value'));
  }

  saveBaseBranch(owner: string, name: string, branch: string): void {
    const value = parseBaseBranch(branch);
    this.database.connection
      .prepare(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(baseBranchKey(owner, name), value);
  }
}
