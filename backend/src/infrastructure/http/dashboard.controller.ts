import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { DiscardPreviousScans } from '../../application/discard-previous-scans';
import { DismissJob } from '../../application/dismiss-job';
import { GetDashboard } from '../../application/get-dashboard';
import type {
  CoverageView,
  ImprovementJobView,
} from '../../application/get-dashboard';
import { ListJobs } from '../../application/list-jobs';
import { ListRepos, type RepoView } from '../../application/list-repos';
import { RequestCoverageScan } from '../../application/request-coverage-scan';
import { RequestImprovement } from '../../application/request-improvement';
import { UpdateBaseBranch } from '../../application/update-base-branch';
import { UpdateCoverageThreshold } from '../../application/update-coverage-threshold';
import type { TargetRepo } from '../../config/target-repo';
import { errorMessage } from '../../shared/error-message';

@Controller('api')
export class DashboardController {
  constructor(
    private readonly dashboard: GetDashboard,
    private readonly requestScan: RequestCoverageScan,
    private readonly discardPrevious: DiscardPreviousScans,
    private readonly requestImprovement: RequestImprovement,
    private readonly updateThreshold: UpdateCoverageThreshold,
    private readonly listRepos: ListRepos,
    private readonly updateBranch: UpdateBaseBranch,
    private readonly listJobs: ListJobs,
    private readonly dismissJob: DismissJob,
  ) {}

  @Get('coverage')
  coverage(): CoverageView {
    return this.dashboard.coverageView();
  }

  @Patch('coverage/threshold')
  setThreshold(@Body() body: { threshold?: unknown }): CoverageView {
    try {
      this.updateThreshold.execute(body.threshold);
      return this.dashboard.coverageView();
    } catch (error) {
      throw new BadRequestException(errorMessage(error));
    }
  }

  @Delete('coverage/scans/previous')
  discardPreviousScans(
    @Query('owner') owner?: string,
    @Query('name') name?: string,
  ): {
    scans: number;
    snapshots: number;
    coverage: CoverageView;
  } {
    try {
      const removed = this.discardPrevious.execute(this.targetFrom(owner, name));
      return { ...removed, coverage: this.dashboard.coverageView() };
    } catch (error) {
      throw new BadRequestException(errorMessage(error));
    }
  }

  @Post('coverage/scans')
  scan(
    @Body() body: { owner?: string; name?: string } = {},
  ): { scans: { id: string; status: string; repository: string }[] } {
    try {
      return this.requestScan.execute(this.targetFrom(body.owner, body.name));
    } catch (error) {
      throw new BadRequestException(errorMessage(error));
    }
  }

  private targetFrom(owner?: string, name?: string): TargetRepo | undefined {
    if (!owner && !name) {
      return undefined;
    }
    if (!owner || !name) {
      throw new BadRequestException('owner and name are required');
    }
    return { owner, name };
  }

  @Get('repos')
  repos(): Promise<{ repos: RepoView[] }> {
    return this.listRepos.execute().then((repos) => ({ repos }));
  }

  @Patch('repos/branch')
  async setBranch(
    @Body() body: { owner?: string; name?: string; branch?: unknown },
  ): Promise<{ repos: RepoView[] }> {
    if (!body.owner || !body.name) {
      throw new BadRequestException('owner and name are required');
    }
    try {
      this.updateBranch.execute(body.owner, body.name, body.branch);
      return { repos: await this.listRepos.execute() };
    } catch (error) {
      throw new BadRequestException(errorMessage(error));
    }
  }

  @Get('jobs')
  async jobs(): Promise<{ jobs: ImprovementJobView[] }> {
    return { jobs: await this.listJobs.execute() };
  }

  @Delete('jobs/failed')
  async dismissFailed(): Promise<{
    removed: number;
    jobs: ImprovementJobView[];
  }> {
    const removed = this.dismissJob.executeFailed();
    return { removed, jobs: await this.listJobs.execute() };
  }

  @Delete('jobs/:id')
  async dismiss(
    @Param('id') id: string,
  ): Promise<{ jobs: ImprovementJobView[] }> {
    try {
      await this.dismissJob.execute(id);
      return { jobs: await this.listJobs.execute() };
    } catch (error) {
      const message = errorMessage(error);
      if (message.includes('was not found')) {
        throw new NotFoundException(message);
      }
      throw new BadRequestException(message);
    }
  }

  @Post('jobs')
  async createJob(
    @Body() body: { filePath?: string; owner?: string; name?: string },
  ): Promise<ImprovementJobView> {
    if (!body.filePath || !body.owner || !body.name) {
      throw new BadRequestException('filePath, owner and name are required');
    }
    try {
      return await this.requestImprovement.execute(
        body.filePath,
        body.owner,
        body.name,
      );
    } catch (error) {
      throw new BadRequestException(errorMessage(error));
    }
  }
}
