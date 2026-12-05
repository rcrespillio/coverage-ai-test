import { Injectable } from '@nestjs/common';
import { AppSettings } from '../../config/app-settings';
import type {
  GithubClient,
  OpenedPullRequest,
  OpenPullRequestInput,
  PullRequestInfo,
} from './github-client';

const PR_CACHE_MS = 30_000;

@Injectable()
export class HttpGithubClient implements GithubClient {
  private readonly prCache = new Map<
    string,
    { value: PullRequestInfo; at: number }
  >();

  constructor(private readonly settings: AppSettings) {}

  async openPullRequest(
    input: OpenPullRequestInput,
  ): Promise<OpenedPullRequest> {
    const payload = await this.request<{
      html_url?: string;
      number?: number;
      message?: string;
    }>(`/repos/${input.owner}/${input.repo}/pulls`, {
      method: 'POST',
      body: JSON.stringify({
        title: input.title,
        head: input.head,
        base: input.base,
        body: input.body,
      }),
    });
    if (!payload.html_url || payload.number === undefined) {
      throw new Error(payload.message ?? 'GitHub pull request failed');
    }
    return { url: payload.html_url, number: payload.number };
  }

  async getPullRequest(
    owner: string,
    repo: string,
    number: number,
  ): Promise<PullRequestInfo> {
    const key = cacheKey(owner, repo, number);
    const cached = this.prCache.get(key);
    if (cached && Date.now() - cached.at < PR_CACHE_MS) {
      return cached.value;
    }
    const payload = await this.request<{
      html_url?: string;
      number?: number;
      state?: string;
      merged?: boolean;
      head?: { ref?: string };
      message?: string;
    }>(`/repos/${owner}/${repo}/pulls/${number}`);
    if (!payload.html_url || payload.number === undefined) {
      throw new Error(payload.message ?? 'GitHub pull request lookup failed');
    }
    const value: PullRequestInfo = {
      number: payload.number,
      url: payload.html_url,
      open: payload.state === 'open',
      merged: payload.merged === true,
      headRef: payload.head?.ref ?? null,
    };
    this.prCache.set(key, { value, at: Date.now() });
    return value;
  }

  async closePullRequest(
    owner: string,
    repo: string,
    number: number,
  ): Promise<void> {
    await this.request(`/repos/${owner}/${repo}/pulls/${number}`, {
      method: 'PATCH',
      body: JSON.stringify({ state: 'closed' }),
    });
    this.prCache.delete(cacheKey(owner, repo, number));
  }

  async deleteBranch(
    owner: string,
    repo: string,
    branch: string,
  ): Promise<void> {
    const encoded = branch
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');
    await this.request(
      `/repos/${owner}/${repo}/git/refs/heads/${encoded}`,
      { method: 'DELETE' },
      [204, 404],
    );
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    ok: number[] = [200, 201],
  ): Promise<T> {
    const response = await fetch(`https://api.github.com${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.settings.githubToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...init.headers,
      },
    });
    if (response.status === 204) {
      if (!ok.includes(204)) {
        throw new Error(`GitHub request failed (${response.status})`);
      }
      return undefined as T;
    }
    const payload = (await response.json()) as T & { message?: string };
    if (!ok.includes(response.status) && !response.ok) {
      throw new Error(
        payload.message ?? `GitHub request failed (${response.status})`,
      );
    }
    if (!ok.includes(response.status)) {
      throw new Error(
        payload.message ?? `GitHub request failed (${response.status})`,
      );
    }
    return payload;
  }
}

function cacheKey(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}
