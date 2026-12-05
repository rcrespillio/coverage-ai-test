import type { SQLOutputValue } from 'node:sqlite';

export type SqliteRow = Record<string, SQLOutputValue>;

export function readString(row: SqliteRow, key: string): string {
  const value = row[key];
  if (typeof value !== 'string') {
    throw new Error(`Expected string column ${key}`);
  }
  return value;
}

export function readNumber(row: SqliteRow, key: string): number {
  const value = row[key];
  if (typeof value !== 'number') {
    throw new Error(`Expected number column ${key}`);
  }
  return value;
}

export function readNullableString(row: SqliteRow, key: string): string | null {
  const value = row[key];
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`Expected string column ${key}`);
  }
  return value;
}
