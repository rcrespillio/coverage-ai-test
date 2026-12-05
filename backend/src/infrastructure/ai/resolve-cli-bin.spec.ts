import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extraCliBinDirs, pathWithCliBins, resolveCliBin } from './resolve-cli-bin';

describe('resolveCliBin', () => {
  const home = join(tmpdir(), `cli-bin-${process.pid}`);
  const localBin = join(home, '.local', 'bin');

  beforeAll(() => {
    mkdirSync(localBin, { recursive: true });
    writeFileSync(join(localBin, 'agent'), '');
  });

  it('finds agent under ~/.local/bin when PATH is empty', () => {
    expect(resolveCliBin('agent', { PATH: '' }, home)).toBe(
      join(localBin, 'agent'),
    );
  });

  it('prefers AI_CLI_BIN', () => {
    const override = join(localBin, 'agent');
    expect(
      resolveCliBin('missing', { PATH: '', AI_CLI_BIN: override }, home),
    ).toBe(override);
  });

  it('prepends extra dirs to PATH', () => {
    const path = pathWithCliBins({ PATH: '/usr/bin' }, home);
    expect(path.startsWith(extraCliBinDirs(home)[0])).toBe(true);
  });
});
