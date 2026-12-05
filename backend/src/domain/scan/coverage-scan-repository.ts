import { CoverageScan } from './coverage-scan';

export interface CoverageScanRepository {
  latest(): CoverageScan | null;
  latestFor(owner: string, name: string, branch: string): CoverageScan | null;
  latestByRepo(): CoverageScan[];
  save(scan: CoverageScan): void;
  countFor(owner: string, name: string, branch: string): number;
  deleteOlder(owner: string, name: string, branch: string): number;
  hasActive(owner: string, name: string, branch?: string): boolean;
  claimNext(owner: string, name: string): CoverageScan | null;
  failQueued(owner: string, name: string, message: string): void;
  failInterrupted(message: string): void;
}
