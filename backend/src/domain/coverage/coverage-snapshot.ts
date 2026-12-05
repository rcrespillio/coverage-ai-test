import { SourceFileCoverage } from './source-file-coverage';

export class CoverageSnapshot {
  constructor(
    readonly id: string,
    readonly owner: string,
    readonly name: string,
    readonly branch: string,
    readonly scannedAt: Date,
    readonly files: readonly SourceFileCoverage[],
  ) {}
}
