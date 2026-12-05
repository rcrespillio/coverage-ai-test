import { SqliteDatabase } from './sqlite-database';
import { SqliteSettingsRepository } from './sqlite-settings-repository';

describe('SqliteSettingsRepository', () => {
  let database: SqliteDatabase;
  let settings: SqliteSettingsRepository;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    database = new SqliteDatabase();
    settings = new SqliteSettingsRepository(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('returns null until a threshold is saved', () => {
    expect(settings.getCoverageThreshold()).toBeNull();
  });

  it('persists and overwrites the coverage threshold', () => {
    settings.saveCoverageThreshold(80);
    expect(settings.getCoverageThreshold()).toBe(80);
    settings.saveCoverageThreshold(65);
    expect(settings.getCoverageThreshold()).toBe(65);
  });

  it('persists a base branch per repository', () => {
    expect(settings.getBaseBranch('acme', 'widget')).toBeNull();
    settings.saveBaseBranch('acme', 'widget', 'develop');
    expect(settings.getBaseBranch('acme', 'widget')).toBe('develop');
    expect(settings.getBaseBranch('acme', 'other')).toBeNull();
  });
});
