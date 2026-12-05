import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CoveragePercentage } from '../../domain/coverage/coverage-percentage';
import {
  isImprovingSourceFile,
  isWorktreeCopy,
} from '../../domain/coverage/source-file-path';
import { SourceFileCoverage } from '../../domain/coverage/source-file-coverage';

const SKIP = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'coverage',
  'mobile',
]);

export function uncoveredSources(directory: string): SourceFileCoverage[] {
  const files: SourceFileCoverage[] = [];
  walk(directory, directory, files);
  return files.sort((left, right) =>
    left.filePath.localeCompare(right.filePath),
  );
}

function walk(
  root: string,
  current: string,
  files: SourceFileCoverage[],
): void {
  for (const entry of readdirSync(current)) {
    if (SKIP.has(entry)) {
      continue;
    }
    const full = join(current, entry);
    if (statSync(full).isDirectory()) {
      const relativeDir = relative(root, full).replaceAll('\\', '/');
      if (!isWorktreeCopy(relativeDir)) {
        walk(root, full, files);
      }
      continue;
    }
    const filePath = relative(root, full).replaceAll('\\', '/');
    if (isImprovingSourceFile(filePath)) {
      files.push(new SourceFileCoverage(filePath, CoveragePercentage.of(0)));
    }
  }
}
