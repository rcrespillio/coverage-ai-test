import { Module } from '@nestjs/common';
import { SqliteCoverageRepository } from './sqlite-coverage-repository';
import { SqliteDatabase } from './sqlite-database';
import { SqliteJobRepository } from './sqlite-job-repository';
import { SqliteScanRepository } from './sqlite-scan-repository';
import { SqliteSettingsRepository } from './sqlite-settings-repository';

@Module({
  providers: [
    SqliteDatabase,
    SqliteCoverageRepository,
    SqliteJobRepository,
    SqliteScanRepository,
    SqliteSettingsRepository,
  ],
  exports: [
    SqliteCoverageRepository,
    SqliteJobRepository,
    SqliteScanRepository,
    SqliteSettingsRepository,
  ],
})
export class PersistenceModule {}
