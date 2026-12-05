import { parseTargetRepos } from './target-repo';

describe('parseTargetRepos', () => {
  it('splits comma-separated names under GITHUB_OWNER', () => {
    expect(parseTargetRepos('acme', 'widget, other')).toEqual([
      { owner: 'acme', name: 'widget' },
      { owner: 'acme', name: 'other' },
    ]);
  });

  it('accepts owner/name entries', () => {
    expect(parseTargetRepos(undefined, 'acme/widget, other/app')).toEqual([
      { owner: 'acme', name: 'widget' },
      { owner: 'other', name: 'app' },
    ]);
  });

  it('rejects URLs', () => {
    expect(() =>
      parseTargetRepos('acme', 'https://github.com/acme/widget'),
    ).toThrow('not a URL');
  });
});
