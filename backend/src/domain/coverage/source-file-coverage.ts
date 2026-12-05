import { CoveragePercentage } from './coverage-percentage';

export class SourceFileCoverage {
  constructor(
    readonly filePath: string,
    readonly percentage: CoveragePercentage,
  ) {}
}
