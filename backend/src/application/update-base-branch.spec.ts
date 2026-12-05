import { AppSettings } from '../config/app-settings';
import { CoveragePercentage } from '../domain/coverage/coverage-percentage';
import { CoverageSnapshot } from '../domain/coverage/coverage-snapshot';
import { SourceFileCoverage } from '../domain/coverage/source-file-coverage';
import { CoverageScan } from '../domain/scan/coverage-scan';
import { SqliteCoverageRepository } from '../infrastructure/persistence/sqlite-coverage-repository';
import { SqliteDatabase } from '../infrastructure/persistence/sqlite-database';
import { SqliteScanRepository } from '../infrastructure/persistence/sqlite-scan-repository';
import { SqliteSettingsRepository } from '../infrastructure/persistence/sqlite-settings-repository';
import { ResolveBaseBranch } from './resolve-base-branch';
import { UpdateBaseBranch } from './update-base-branch';

describe('UpdateBaseBranch', () => {
  let database: SqliteDatabase;
  let coverage: SqliteCoverageRepository;
  let scans: SqliteScanRepository;
  let useCase: UpdateBaseBranch;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    process.env.GITHUB_OWNER = 'acme';
    process.env.GITHUB_REPO = 'widget';
    process.env.GITHUB_BRANCH = 'main';
    database = new SqliteDatabase();
    const store = new SqliteSettingsRepository(database);
    coverage = new SqliteCoverageRepository(database);
    scans = new SqliteScanRepository(database);
    const settings = new AppSettings();
    useCase = new UpdateBaseBranch(
      store,
      settings,
      coverage,
      scans,
      new ResolveBaseBranch(store, settings),
    );
  });

  afterEach(() => {
    database.onModuleDestroy();
    delete process.env.GITHUB_OWNER;
    delete process.env.GITHUB_REPO;
    delete process.env.GITHUB_BRANCH;
  });

  it('clears coverage and queues a scan when the branch changes', () => {
    coverage.save(
      new CoverageSnapshot(
        'snap-1',
        'acme',
        'widget',
        'main',
        new Date(),
        [new SourceFileCoverage('src/a.ts', CoveragePercentage.of(12))],
      ),
    );
    scans.save(CoverageScan.queued('scan-old', 'acme', 'widget', 'main'));

    expect(useCase.execute('acme', 'widget', 'develop')).toBe('develop');
    expect(coverage.latestFor('acme', 'widget', 'main')).toBeNull();
    expect(scans.latestFor('acme', 'widget', 'main')?.status).toBe('failed');
    expect(scans.latestFor('acme', 'widget', 'develop')?.status).toBe('queued');
  });

  it('does not reset when the same branch is saved again', () => {
    coverage.save(
      new CoverageSnapshot(
        'snap-1',
        'acme',
        'widget',
        'main',
        new Date(),
        [new SourceFileCoverage('src/a.ts', CoveragePercentage.of(12))],
      ),
    );

    useCase.execute('acme', 'widget', 'main');
    expect(coverage.latestFor('acme', 'widget', 'main')?.id).toBe('snap-1');
    expect(scans.latestFor('acme', 'widget', 'main')).toBeNull();
  });
});
