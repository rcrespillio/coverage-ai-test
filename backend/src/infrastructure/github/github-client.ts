import type { PullRequestState } from '../../domain/github/pull-request-ref';

export type OpenPullRequestInput = {
  owner: string;
  repo: string;
  head: string;
  base: string;
  title: string;
  body: string;
};

export type OpenedPullRequest = {
  url: string;
  number: number;
};

export type PullRequestInfo = {
  number: number;
  url: string;
  open: boolean;
  merged: boolean;
  headRef: string | null;
};

export function pullRequestState(info: PullRequestInfo): PullRequestState {
  if (info.merged) {
    return 'merged';
  }
  return info.open ? 'open' : 'closed';
}

export interface GithubClient {
  openPullRequest(input: OpenPullRequestInput): Promise<OpenedPullRequest>;
  getPullRequest(
    owner: string,
    repo: string,
    number: number,
  ): Promise<PullRequestInfo>;
  closePullRequest(owner: string, repo: string, number: number): Promise<void>;
  deleteBranch(owner: string, repo: string, branch: string): Promise<void>;
}
