export class CoveragePercentage {
  private constructor(readonly value: number) {}

  static of(value: number): CoveragePercentage {
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error('Coverage percentage must be between 0 and 100');
    }
    return new CoveragePercentage(value);
  }

  isBelow(threshold: number): boolean {
    return this.value < threshold;
  }
}
