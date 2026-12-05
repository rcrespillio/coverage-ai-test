import { Module } from '@nestjs/common';
import { AppSettings } from '../config/app-settings';
import { CliTestGenerator } from './ai/cli-test-generator';
import { TEST_GENERATOR } from './ai/tokens';
import { PackageCoverageRunner } from './coverage/package-coverage-runner';
import { SimpleGitWorkspace } from './git/simple-git-workspace';
import { HttpGithubClient } from './github/http-github-client';

@Module({
  providers: [
    AppSettings,
    SimpleGitWorkspace,
    PackageCoverageRunner,
    HttpGithubClient,
    { provide: TEST_GENERATOR, useClass: CliTestGenerator },
  ],
  exports: [
    AppSettings,
    SimpleGitWorkspace,
    PackageCoverageRunner,
    HttpGithubClient,
    TEST_GENERATOR,
  ],
})
export class IntegrationsModule {}
