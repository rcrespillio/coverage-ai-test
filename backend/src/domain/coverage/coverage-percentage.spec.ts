import { CoveragePercentage } from './coverage-percentage';

describe('CoveragePercentage', () => {
  it('accepts a value inside 0 and 100', () => {
    expect(CoveragePercentage.of(80).value).toBe(80);
  });

  it('rejects values outside 0 and 100', () => {
    expect(() => CoveragePercentage.of(-1)).toThrow(
      'Coverage percentage must be between 0 and 100',
    );
    expect(() => CoveragePercentage.of(101)).toThrow(
      'Coverage percentage must be between 0 and 100',
    );
  });

  it('treats the threshold as exclusive', () => {
    expect(CoveragePercentage.of(79.9).isBelow(80)).toBe(true);
    expect(CoveragePercentage.of(80).isBelow(80)).toBe(false);
  });
});
