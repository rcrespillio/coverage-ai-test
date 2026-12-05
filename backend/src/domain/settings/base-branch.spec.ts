import { parseBaseBranch, resolveBaseBranch } from './base-branch';

describe('parseBaseBranch', () => {
  it('accepts typical branch names', () => {
    expect(parseBaseBranch('main')).toBe('main');
    expect(parseBaseBranch('feature/foo-bar')).toBe('feature/foo-bar');
  });

  it('rejects empty or unsafe names', () => {
    expect(() => parseBaseBranch('')).toThrow('required');
    expect(() => parseBaseBranch('../etc')).toThrow('invalid');
  });
});

describe('resolveBaseBranch', () => {
  it('prefers the stored dashboard value', () => {
    expect(resolveBaseBranch('develop', 'main', 'master')).toBe('develop');
  });

  it('falls back to env then git default', () => {
    expect(resolveBaseBranch(null, 'main', 'master')).toBe('main');
    expect(resolveBaseBranch(null, null, 'master')).toBe('master');
  });
});
