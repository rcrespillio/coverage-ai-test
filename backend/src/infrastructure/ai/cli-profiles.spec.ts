import { cliProfile } from './cli-profiles';

describe('cliProfile cursor', () => {
  const previous = process.env.AI_SANDBOX;

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.AI_SANDBOX;
    } else {
      process.env.AI_SANDBOX = previous;
    }
  });

  it('keeps the sandbox on outside Docker', () => {
    delete process.env.AI_SANDBOX;
    expect(cliProfile('cursor').args('hola', '/work')).not.toContain(
      '--sandbox',
    );
  });

  it('disables the sandbox when the container asks', () => {
    process.env.AI_SANDBOX = 'disabled';
    expect(cliProfile('cursor').args('hola', '/work')).toEqual(
      expect.arrayContaining(['--sandbox', 'disabled']),
    );
  });
});
