import { AppSettings } from '../config/app-settings';
import { CoveragePercentage } from '../domain/coverage/coverage-percentage';
import { CoverageSnapshot } from '../domain/coverage/coverage-snapshot';
import { SourceFileCoverage } from '../domain/coverage/source-file-coverage';
import { CoverageScan } from '../domain/scan/coverage-scan';
import { SqliteCoverageRepository } from '../infrastructure/persistence/sqlite-coverage-repository';
import { SqliteDatabase } from '../infrastructure/persistence/sqlite-database';
import { SqliteScanRepository } from '../infrastructure/persistence/sqlite-scan-repository';
import { SqliteSettingsRepository } from '../infrastructure/persistence/sqlite-settings-repository';
import { DiscardPreviousScans } from './discard-previous-scans';
import { ResolveBaseBranch } from './resolve-base-branch';

describe('DiscardPreviousScans', () => {
  let database: SqliteDatabase;
  let coverage: SqliteCoverageRepository;
  let scans: SqliteScanRepository;
  let useCase: DiscardPreviousScans;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    process.env.GITHUB_OWNER = 'acme';
    process.env.GITHUB_REPO = 'widget';
    process.env.GITHUB_BRANCH = 'main';
    database = new SqliteDatabase();
    coverage = new SqliteCoverageRepository(database);
    scans = new SqliteScanRepository(database);
    const store = new SqliteSettingsRepository(database);
    const settings = new AppSettings();
    useCase = new DiscardPreviousScans(
      coverage,
      scans,
      settings,
      new ResolveBaseBranch(store, settings),
    );
  });

  afterEach(() => {
    database.onModuleDestroy();
    delete process.env.GITHUB_OWNER;
    delete process.env.GITHUB_REPO;
    delete process.env.GITHUB_BRANCH;
  });

  it('keeps the finished scan and deletes earlier ones on that branch', () => {
    saveSnapshot(coverage, 'old', '2026-01-01T00:00:00.000Z');
    saveSnapshot(coverage, 'new', '2026-01-02T00:00:00.000Z');
    saveSnapshot(coverage, 'other-branch', '2026-01-03T00:00:00.000Z', 'develop');
    scans.save(
      CoverageScan.queued(
        'scan-old',
        'acme',
        'widget',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
      ).complete(),
    );
    scans.save(
      CoverageScan.queued(
        'scan-new',
        'acme',
        'widget',
        'main',
        new Date('2026-01-02T00:00:00.000Z'),
      ).complete(),
    );

    expect(useCase.execute()).toEqual({ scans: 1, snapshots: 1 });
    expect(coverage.latestFor('acme', 'widget', 'main')?.id).toBe('new');
    expect(coverage.latestFor('acme', 'widget', 'develop')?.id).toBe(
      'other-branch',
    );
    expect(scans.latestFor('acme', 'widget', 'main')?.id).toBe('scan-new');
    expect(scans.countFor('acme', 'widget', 'main')).toBe(1);
  });

  it('refuses while the latest scan is still running', () => {
    scans.save(
      CoverageScan.queued(
        'scan-old',
        'acme',
        'widget',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
      ).complete(),
    );
    scans.save(
      CoverageScan.queued(
        'scan-new',
        'acme',
        'widget',
        'main',
        new Date('2026-01-02T00:00:00.000Z'),
      ).markRunning(),
    );

    expect(() => useCase.execute()).toThrow(
      'Esperá a que termine el escaneo para borrar los anteriores',
    );
    expect(scans.countFor('acme', 'widget', 'main')).toBe(2);
  });

  it('deletes previous scans only for the selected repository', () => {
    process.env.GITHUB_REPO = 'widget,other';
    saveSnapshot(coverage, 'widget-old', '2026-01-01T00:00:00.000Z');
    saveSnapshot(coverage, 'widget-new', '2026-01-02T00:00:00.000Z');
    coverage.save(
      new CoverageSnapshot(
        'other-old',
        'acme',
        'other',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
        [new SourceFileCoverage('src/a.ts', CoveragePercentage.of(10))],
      ),
    );
    coverage.save(
      new CoverageSnapshot(
        'other-new',
        'acme',
        'other',
        'main',
        new Date('2026-01-02T00:00:00.000Z'),
        [new SourceFileCoverage('src/a.ts', CoveragePercentage.of(10))],
      ),
    );
    scans.save(
      CoverageScan.queued(
        'widget-scan-old',
        'acme',
        'widget',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
      ).complete(),
    );
    scans.save(
      CoverageScan.queued(
        'widget-scan-new',
        'acme',
        'widget',
        'main',
        new Date('2026-01-02T00:00:00.000Z'),
      ).complete(),
    );
    scans.save(
      CoverageScan.queued(
        'other-scan-old',
        'acme',
        'other',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
      ).complete(),
    );
    scans.save(
      CoverageScan.queued(
        'other-scan-new',
        'acme',
        'other',
        'main',
        new Date('2026-01-02T00:00:00.000Z'),
      ).complete(),
    );

    expect(useCase.execute({ owner: 'acme', name: 'widget' })).toEqual({
      scans: 1,
      snapshots: 1,
    });
    expect(scans.countFor('acme', 'widget', 'main')).toBe(1);
    expect(scans.countFor('acme', 'other', 'main')).toBe(2);
    expect(coverage.latestFor('acme', 'other', 'main')?.id).toBe('other-new');
  });
});

function saveSnapshot(
  coverage: SqliteCoverageRepository,
  id: string,
  scannedAt: string,
  branch = 'main',
): void {
  coverage.save(
    new CoverageSnapshot(id, 'acme', 'widget', branch, new Date(scannedAt), [
      new SourceFileCoverage('src/a.ts', CoveragePercentage.of(10)),
    ]),
  );
}
