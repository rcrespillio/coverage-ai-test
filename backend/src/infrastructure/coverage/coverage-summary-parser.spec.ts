import { parseCoverageSummary } from './coverage-summary-parser';

describe('parseCoverageSummary', () => {
  it('keeps TypeScript sources with statement coverage', () => {
    const files = parseCoverageSummary(
      {
        total: { statements: { pct: 40 } },
        '/repo/src/widget.ts': { statements: { pct: 12.5 } },
        '/repo/src/widget.test.ts': { statements: { pct: 100 } },
        '/repo/src/types.d.ts': { statements: { pct: 0 } },
      },
      '/repo',
    );
    expect(files).toHaveLength(1);
    expect(files[0].filePath).toBe('src/widget.ts');
    expect(files[0].percentage.value).toBe(12.5);
  });
});
