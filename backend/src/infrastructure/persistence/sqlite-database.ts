import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA } from './schema';

@Injectable()
export class SqliteDatabase implements OnModuleDestroy {
  readonly connection: DatabaseSync;

  constructor() {
    const file =
      process.env.SQLITE_PATH ?? join(process.cwd(), 'data', 'app.sqlite');
    if (file !== ':memory:') {
      mkdirSync(dirname(file), { recursive: true });
    }
    this.connection = new DatabaseSync(file);
    this.connection.exec('PRAGMA foreign_keys = ON');
    this.connection.exec(SCHEMA);
    this.migrate();
  }

  private migrate(): void {
    this.ensureColumn('coverage_snapshots', 'branch', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('coverage_scans', 'branch', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('improvement_jobs', 'branch', "TEXT NOT NULL DEFAULT ''");
    this.connection.exec(
      `UPDATE coverage_snapshots SET branch = 'main' WHERE branch = '';
       UPDATE coverage_scans SET branch = 'main' WHERE branch = '';
       UPDATE improvement_jobs SET branch = 'main' WHERE branch = '';`,
    );
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const rows = this.connection.prepare(`PRAGMA table_info(${table})`).all();
    const exists = rows.some((row) => {
      const name = (row as { name?: unknown }).name;
      return name === column;
    });
    if (!exists) {
      this.connection.exec(
        `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
      );
    }
  }

  transaction(work: () => void): void {
    this.connection.exec('BEGIN');
    try {
      work();
      this.connection.exec('COMMIT');
    } catch (error) {
      this.connection.exec('ROLLBACK');
      throw error;
    }
  }

  onModuleDestroy(): void {
    this.connection.close();
  }
}
