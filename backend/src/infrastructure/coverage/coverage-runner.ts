import { SourceFileCoverage } from '../../domain/coverage/source-file-coverage';

export interface CoverageRunner {
  run(directory: string): Promise<SourceFileCoverage[]>;
}
