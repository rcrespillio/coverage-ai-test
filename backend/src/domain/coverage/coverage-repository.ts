import { CoverageSnapshot } from './coverage-snapshot';

export interface CoverageRepository {
  latest(): CoverageSnapshot | null;
  latestFor(owner: string, name: string, branch: string): CoverageSnapshot | null;
  latestByRepo(): CoverageSnapshot[];
  save(snapshot: CoverageSnapshot): void;
  deleteFor(owner: string, name: string): void;
  countFor(owner: string, name: string, branch: string): number;
  deleteOlder(owner: string, name: string, branch: string): number;
}
