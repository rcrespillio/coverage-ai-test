export type CliProfile = {
  bin: string;
  args: (prompt: string, workspace: string) => string[];
  extraEnvKeys: string[];
};

export const CLI_PROFILES: Record<string, CliProfile> = {
  claude: {
    bin: 'claude',
    args: (prompt) => ['-p', '--dangerously-skip-permissions', prompt],
    extraEnvKeys: ['ANTHROPIC_API_KEY'],
  },
  codex: {
    bin: 'codex',
    args: (prompt) => ['exec', '--full-auto', prompt],
    extraEnvKeys: ['OPENAI_API_KEY'],
  },
  cursor: {
    bin: 'agent',
    args: (prompt, workspace) => [
      '--print',
      '--force',
      '--trust',
      // Docker cannot start Cursor's own sandbox. The container is the boundary.
      ...(process.env.AI_SANDBOX === 'disabled'
        ? ['--sandbox', 'disabled']
        : []),
      '--workspace',
      workspace,
      prompt,
    ],
    extraEnvKeys: ['CURSOR_API_KEY'],
  },
};

export function cliProfile(name: string): CliProfile {
  const profile = CLI_PROFILES[name];
  if (!profile) {
    throw new Error(
      `Unknown AI_CLI "${name}". Supported: ${Object.keys(CLI_PROFILES).join(', ')}`,
    );
  }
  return profile;
}
