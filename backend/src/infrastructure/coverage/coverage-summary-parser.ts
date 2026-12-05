import { relative, resolve } from 'node:path';
import { CoveragePercentage } from '../../domain/coverage/coverage-percentage';
import { isImprovingSourceFile } from '../../domain/coverage/source-file-path';
import { SourceFileCoverage } from '../../domain/coverage/source-file-coverage';

type SummaryFile = {
  statements?: { pct?: number };
};

export function parseCoverageSummary(
  raw: unknown,
  workspace: string,
): SourceFileCoverage[] {
  if (!raw || typeof raw !== 'object') {
    throw new Error('coverage-summary.json is not an object');
  }

  const files: SourceFileCoverage[] = [];
  for (const [key, value] of Object.entries(
    raw as Record<string, SummaryFile>,
  )) {
    if (key === 'total' || !value || typeof value !== 'object') {
      continue;
    }
    const pct = value.statements?.pct;
    if (typeof pct !== 'number') {
      continue;
    }
    const absolute = key.startsWith('/') ? key : resolve(workspace, key);
    const filePath = relative(workspace, absolute).replaceAll('\\', '/');
    if (!isImprovingSourceFile(filePath)) {
      continue;
    }
    files.push(new SourceFileCoverage(filePath, CoveragePercentage.of(pct)));
  }

  return files.sort((left, right) =>
    left.filePath.localeCompare(right.filePath),
  );
}
