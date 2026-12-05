const VITEST_RUN = ['run', '--coverage', '--coverage.reporter=json-summary'];

/** Written into the clone only for the scan, then deleted. Not committed. */
export const BOOTSTRAP_VITEST_CONFIG = '.coverage-improver.vitest.config.mjs';

export function bootstrapVitestConfigSource(): string {
  return `import { defineConfig } from 'vitest/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: { '@': root },
  },
  test: {
    environment: 'node',
  },
})
`;
}

export type CoverageCommand = {
  /** Install a private Vitest when the repo has no test runner. */
  bootstrap: 'tools' | null;
  args: string[];
};

const NODE_TEST_IMPORT =
  /(?:import|export)\s[^;]*from\s*['"]node:test['"]|require\(\s*['"]node:test['"]\s*\)/;

export function importsNodeTest(source: string): boolean {
  return NODE_TEST_IMPORT.test(source);
}

export function coverageCommand(
  deps: Record<string, string | undefined>,
): CoverageCommand {
  if (deps.vitest) {
    return { bootstrap: null, args: ['vitest', ...VITEST_RUN] };
  }
  if (deps.jest) {
    return {
      bootstrap: null,
      args: ['jest', '--coverage', '--coverageReporters=json-summary'],
    };
  }
  return {
    bootstrap: 'tools',
    args: [
      ...VITEST_RUN,
      '--config',
      BOOTSTRAP_VITEST_CONFIG,
      '--passWithNoTests',
      '--coverage.all',
      '--coverage.include=app/**/*.{ts,tsx}',
      '--coverage.include=src/**/*.{ts,tsx}',
      '--coverage.include=lib/**/*.{ts,tsx}',
      '--coverage.exclude=**/*.{test,spec}.{ts,tsx}',
      '--coverage.exclude=**/*.d.ts',
      '--coverage.exclude=**/jobs/**',
      '--exclude=**/jobs/**',
    ],
  };
}
