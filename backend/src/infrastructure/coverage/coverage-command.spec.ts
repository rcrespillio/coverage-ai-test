import {
  BOOTSTRAP_VITEST_CONFIG,
  bootstrapVitestConfigSource,
  coverageCommand,
  importsNodeTest,
} from './coverage-command';

describe('coverageCommand', () => {
  it('uses the repo Vitest or Jest when present', () => {
    expect(coverageCommand({ vitest: '^3' }).bootstrap).toBeNull();
    expect(coverageCommand({ jest: '^30' }).args[0]).toBe('jest');
  });

  it('runs a private Vitest when the repo has no runner', () => {
    const command = coverageCommand({});
    expect(command.bootstrap).toBe('tools');
    expect(command.args[0]).toBe('run');
    expect(command.args).toEqual(
      expect.arrayContaining([
        '--passWithNoTests',
        '--coverage.all',
        '--config',
        BOOTSTRAP_VITEST_CONFIG,
        '--coverage.include=src/**/*.{ts,tsx}',
        '--exclude=**/jobs/**',
      ]),
    );
    expect(command.args.join(' ')).not.toContain('--exclude=**/*.{test,spec}');
    expect(bootstrapVitestConfigSource()).toContain("alias: { '@': root }");
  });

  it('detects node:test files that Vitest cannot collect', () => {
    expect(
      importsNodeTest("import { describe, it } from 'node:test';"),
    ).toBe(true);
    expect(importsNodeTest("import { describe, it } from 'vitest';")).toBe(
      false,
    );
  });
});
