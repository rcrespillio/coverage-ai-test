import type { TargetRepo } from '../../config/target-repo';

export type BranchResult = {
  directory: string;
  branch: string;
  base: string;
};

export interface GitWorkspace {
  sync(repo: TargetRepo, base: string): Promise<string>;
  createBranch(
    repo: TargetRepo,
    filePath: string,
    jobId: string,
    base: string,
  ): Promise<BranchResult>;
  commitTestChanges(directory: string, message: string): Promise<string[]>;
  push(directory: string, repo: TargetRepo, branch: string): Promise<void>;
  listRemoteBranches(repo: TargetRepo): Promise<string[]>;
  detectDefaultBranch(repo: TargetRepo): Promise<string>;
}
