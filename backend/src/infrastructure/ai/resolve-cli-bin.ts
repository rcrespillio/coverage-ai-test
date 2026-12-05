import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export function extraCliBinDirs(home = homedir()): string[] {
  return [
    join(home, '.local', 'bin'),
    join(home, 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ];
}

export function pathWithCliBins(
  env: NodeJS.ProcessEnv = process.env,
  home = homedir(),
): string {
  const current = env.PATH?.split(delimiter).filter(Boolean) ?? [];
  return [...extraCliBinDirs(home), ...current].join(delimiter);
}

export function resolveCliBin(
  bin: string,
  env: NodeJS.ProcessEnv = process.env,
  home = homedir(),
): string {
  const override = env.AI_CLI_BIN?.trim();
  if (override) {
    if (existsSync(override)) {
      return override;
    }
    throw new Error(`AI_CLI_BIN not found: ${override}`);
  }

  if (bin.includes('/') || bin.includes('\\')) {
    if (existsSync(bin)) {
      return bin;
    }
    throw new Error(`AI CLI not found: ${bin}`);
  }

  const dirs = [
    ...(env.PATH?.split(delimiter).filter(Boolean) ?? []),
    ...extraCliBinDirs(home),
  ];
  for (const dir of dirs) {
    const candidate = join(dir, bin);
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `No se encontró la CLI «${bin}». Cursor Agent suele quedar en ~/.local/bin; ese directorio no está en el PATH de este proceso. Instalalo o definí AI_CLI_BIN con la ruta absoluta.`,
  );
}
