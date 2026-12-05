import { Module } from '@nestjs/common';
import { DiscardPreviousScans } from '../../application/discard-previous-scans';
import { DismissJob } from '../../application/dismiss-job';
import { GetDashboard } from '../../application/get-dashboard';
import { ListJobs } from '../../application/list-jobs';
import { ListRepos } from '../../application/list-repos';
import { RequestCoverageScan } from '../../application/request-coverage-scan';
import { RequestImprovement } from '../../application/request-improvement';
import { ResolveBaseBranch } from '../../application/resolve-base-branch';
import { UpdateBaseBranch } from '../../application/update-base-branch';
import { UpdateCoverageThreshold } from '../../application/update-coverage-threshold';
import { AppSettings } from '../../config/app-settings';
import { SimpleGitWorkspace } from '../git/simple-git-workspace';
import { HttpGithubClient } from '../github/http-github-client';
import { IntegrationsModule } from '../integrations.module';
import { PersistenceModule } from '../persistence/persistence.module';
import { SqliteCoverageRepository } from '../persistence/sqlite-coverage-repository';
import { SqliteJobRepository } from '../persistence/sqlite-job-repository';
import { SqliteScanRepository } from '../persistence/sqlite-scan-repository';
import { SqliteSettingsRepository } from '../persistence/sqlite-settings-repository';
import { DashboardController } from './dashboard.controller';
import { HealthController } from './health.controller';

@Module({
  imports: [PersistenceModule, IntegrationsModule],
  controllers: [HealthController, DashboardController],
  providers: [
    {
      provide: GetDashboard,
      useFactory: (
        coverage: SqliteCoverageRepository,
        jobs: SqliteJobRepository,
        scans: SqliteScanRepository,
        store: SqliteSettingsRepository,
        settings: AppSettings,
        baseBranch: ResolveBaseBranch,
      ) =>
        new GetDashboard(
          coverage,
          jobs,
          scans,
          store,
          settings,
          baseBranch,
        ),
      inject: [
        SqliteCoverageRepository,
        SqliteJobRepository,
        SqliteScanRepository,
        SqliteSettingsRepository,
        AppSettings,
        ResolveBaseBranch,
      ],
    },
    {
      provide: RequestCoverageScan,
      useFactory: (
        scans: SqliteScanRepository,
        settings: AppSettings,
        baseBranch: ResolveBaseBranch,
      ) => new RequestCoverageScan(scans, settings, baseBranch),
      inject: [SqliteScanRepository, AppSettings, ResolveBaseBranch],
    },
    {
      provide: RequestImprovement,
      useFactory: (
        coverage: SqliteCoverageRepository,
        jobs: SqliteJobRepository,
        settings: AppSettings,
        store: SqliteSettingsRepository,
        baseBranch: ResolveBaseBranch,
        github: HttpGithubClient,
      ) =>
        new RequestImprovement(
          coverage,
          jobs,
          settings,
          store,
          baseBranch,
          github,
        ),
      inject: [
        SqliteCoverageRepository,
        SqliteJobRepository,
        AppSettings,
        SqliteSettingsRepository,
        ResolveBaseBranch,
        HttpGithubClient,
      ],
    },
    {
      provide: UpdateCoverageThreshold,
      useFactory: (store: SqliteSettingsRepository) =>
        new UpdateCoverageThreshold(store),
      inject: [SqliteSettingsRepository],
    },
    {
      provide: ResolveBaseBranch,
      useFactory: (store: SqliteSettingsRepository, settings: AppSettings) =>
        new ResolveBaseBranch(store, settings),
      inject: [SqliteSettingsRepository, AppSettings],
    },
    {
      provide: ListRepos,
      useFactory: (
        settings: AppSettings,
        git: SimpleGitWorkspace,
        baseBranch: ResolveBaseBranch,
      ) => new ListRepos(settings, git, baseBranch),
      inject: [AppSettings, SimpleGitWorkspace, ResolveBaseBranch],
    },
    {
      provide: UpdateBaseBranch,
      useFactory: (
        store: SqliteSettingsRepository,
        settings: AppSettings,
        coverage: SqliteCoverageRepository,
        scans: SqliteScanRepository,
        baseBranch: ResolveBaseBranch,
      ) =>
        new UpdateBaseBranch(store, settings, coverage, scans, baseBranch),
      inject: [
        SqliteSettingsRepository,
        AppSettings,
        SqliteCoverageRepository,
        SqliteScanRepository,
        ResolveBaseBranch,
      ],
    },
    {
      provide: ListJobs,
      useFactory: (jobs: SqliteJobRepository, github: HttpGithubClient) =>
        new ListJobs(jobs, github),
      inject: [SqliteJobRepository, HttpGithubClient],
    },
    {
      provide: DiscardPreviousScans,
      useFactory: (
        coverage: SqliteCoverageRepository,
        scans: SqliteScanRepository,
        settings: AppSettings,
        baseBranch: ResolveBaseBranch,
      ) => new DiscardPreviousScans(coverage, scans, settings, baseBranch),
      inject: [
        SqliteCoverageRepository,
        SqliteScanRepository,
        AppSettings,
        ResolveBaseBranch,
      ],
    },
    {
      provide: DismissJob,
      useFactory: (jobs: SqliteJobRepository, github: HttpGithubClient) =>
        new DismissJob(jobs, github),
      inject: [SqliteJobRepository, HttpGithubClient],
    },
  ],
})
export class ApiModule {}
