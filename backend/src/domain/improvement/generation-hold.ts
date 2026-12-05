import type { PullRequestState } from '../github/pull-request-ref';

export type GenerationHold = 'open' | 'outdated';

export type HeldPullRequest = {
  state: PullRequestState | null;
  updatedAt: Date;
};

/** Open pull requests always block. A merged one blocks until a newer scan. */
export function generationHold(
  scannedAt: Date,
  pullRequests: readonly HeldPullRequest[],
): GenerationHold | null {
  let outdated = false;
  for (const pullRequest of pullRequests) {
    if (pullRequest.state === 'closed') {
      continue;
    }
    if (pullRequest.state === 'merged') {
      if (scannedAt.getTime() <= pullRequest.updatedAt.getTime()) {
        outdated = true;
      }
      continue;
    }
    return 'open';
  }
  return outdated ? 'outdated' : null;
}
