import { CoveragePercentage } from '../../domain/coverage/coverage-percentage';
import { CoverageSnapshot } from '../../domain/coverage/coverage-snapshot';
import { SourceFileCoverage } from '../../domain/coverage/source-file-coverage';
import { SqliteCoverageRepository } from './sqlite-coverage-repository';
import { SqliteDatabase } from './sqlite-database';

describe('SqliteCoverageRepository', () => {
  let database: SqliteDatabase;
  let coverage: SqliteCoverageRepository;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    database = new SqliteDatabase();
    coverage = new SqliteCoverageRepository(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('keeps snapshots per branch and deletes them by repo', () => {
    coverage.save(
      new CoverageSnapshot(
        'snap-main',
        'acme',
        'widget',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
        [new SourceFileCoverage('src/a.ts', CoveragePercentage.of(10))],
      ),
    );
    coverage.save(
      new CoverageSnapshot(
        'snap-dev',
        'acme',
        'widget',
        'develop',
        new Date('2026-01-02T00:00:00.000Z'),
        [new SourceFileCoverage('src/b.ts', CoveragePercentage.of(20))],
      ),
    );

    expect(coverage.latestFor('acme', 'widget', 'main')?.id).toBe('snap-main');
    expect(coverage.latestFor('acme', 'widget', 'develop')?.files[0].filePath).toBe(
      'src/b.ts',
    );

    coverage.deleteFor('acme', 'widget');
    expect(coverage.latestFor('acme', 'widget', 'main')).toBeNull();
    expect(coverage.latestFor('acme', 'widget', 'develop')).toBeNull();
  });
});
