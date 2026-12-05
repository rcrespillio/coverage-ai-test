import { ImprovementJob } from '../../domain/improvement/improvement-job';
import { SqliteDatabase } from './sqlite-database';
import { SqliteJobRepository } from './sqlite-job-repository';
import { SqliteScanRepository } from './sqlite-scan-repository';

describe('SqliteJobRepository.claimNext', () => {
  let database: SqliteDatabase;
  let jobs: SqliteJobRepository;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    database = new SqliteDatabase();
    jobs = new SqliteJobRepository(database);
    new SqliteScanRepository(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('claims the oldest queued job and blocks a second claim for the same repo', () => {
    const first = ImprovementJob.queued(
      'job-1',
      'acme',
      'widget',
      'src/a.ts',
      'main',
      new Date('2026-01-01T00:00:00.000Z'),
    );
    const second = ImprovementJob.queued(
      'job-2',
      'acme',
      'widget',
      'src/b.ts',
      'main',
      new Date('2026-01-01T00:01:00.000Z'),
    );
    jobs.save(first);
    jobs.save(second);

    const claimed = jobs.claimNext('acme', 'widget');
    expect(claimed?.id).toBe('job-1');
    expect(claimed?.status).toBe('preparing');
    expect(jobs.claimNext('acme', 'widget')).toBeNull();
  });

  it('allows up to MAX_WORKERS in-progress jobs for the same repo', () => {
    jobs.save(
      ImprovementJob.queued(
        'job-1',
        'acme',
        'widget',
        'src/a.ts',
        'main',
        new Date('2026-01-01T00:00:00.000Z'),
      ),
    );
    jobs.save(
      ImprovementJob.queued(
        'job-2',
        'acme',
        'widget',
        'src/b.ts',
        'main',
        new Date('2026-01-01T00:01:00.000Z'),
      ),
    );
    jobs.save(
      ImprovementJob.queued(
        'job-3',
        'acme',
        'widget',
        'src/c.ts',
        'main',
        new Date('2026-01-01T00:02:00.000Z'),
      ),
    );

    expect(jobs.claimNext('acme', 'widget', 2)?.id).toBe('job-1');
    expect(jobs.claimNext('acme', 'widget', 2)?.id).toBe('job-2');
    expect(jobs.claimNext('acme', 'widget', 2)).toBeNull();
  });

  it('deleteFailed removes only failed jobs', () => {
    jobs.save(
      ImprovementJob.queued('job-1', 'acme', 'widget', 'src/a.ts', 'main').fail(
        'boom',
      ),
    );
    jobs.save(
      ImprovementJob.queued(
        'job-2',
        'acme',
        'widget',
        'src/b.ts',
        'main',
      ).complete('https://github.com/acme/widget/pull/2'),
    );

    expect(jobs.deleteFailed()).toBe(1);
    expect(jobs.findById('job-1')).toBeNull();
    expect(jobs.findById('job-2')?.status).toBe('completed');
  });
});
