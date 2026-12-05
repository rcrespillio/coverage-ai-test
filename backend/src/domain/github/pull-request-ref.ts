export type PullRequestRef = {
  owner: string;
  repo: string;
  number: number;
};

export type PullRequestState = 'open' | 'merged' | 'closed';

export function parsePullRequestUrl(url: string): PullRequestRef {
  const match = url.trim().match(
    /github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i,
  );
  if (!match) {
    throw new Error('Invalid pull request URL');
  }
  return {
    owner: match[1],
    repo: match[2],
    number: Number(match[3]),
  };
}
