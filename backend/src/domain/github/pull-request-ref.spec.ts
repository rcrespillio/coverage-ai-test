import { parsePullRequestUrl } from './pull-request-ref';

describe('parsePullRequestUrl', () => {
  it('reads owner, repo and number', () => {
    expect(
      parsePullRequestUrl('https://github.com/acme/widget/pull/12'),
    ).toEqual({ owner: 'acme', repo: 'widget', number: 12 });
  });

  it('rejects a non GitHub pull request url', () => {
    expect(() => parsePullRequestUrl('https://example.com/pr/1')).toThrow(
      'Invalid pull request URL',
    );
  });
});
