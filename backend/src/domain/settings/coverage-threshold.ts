import { CoveragePercentage } from '../coverage/coverage-percentage';

export function parseCoverageThreshold(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) {
    throw new Error('Coverage threshold must be a number between 0 and 100');
  }
  return CoveragePercentage.of(Math.round(number)).value;
}

export function resolveCoverageThreshold(
  stored: number | null,
  fallback: number,
): number {
  return stored ?? fallback;
}
