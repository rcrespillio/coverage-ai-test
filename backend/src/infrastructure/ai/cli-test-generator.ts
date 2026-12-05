import { Injectable } from '@nestjs/common';
import { AppSettings } from '../../config/app-settings';
import { runCommand } from '../../shared/run-command';
import { cliProfile } from './cli-profiles';
import { pathWithCliBins, resolveCliBin } from './resolve-cli-bin';
import type { GenerateTestsInput, TestGenerator } from './test-generator';

const ALLOWED_ENV = ['PATH', 'HOME', 'USER', 'LANG', 'TMPDIR', 'TERM'];

@Injectable()
export class CliTestGenerator implements TestGenerator {
  constructor(private readonly settings: AppSettings) {}

  async generate(input: GenerateTestsInput): Promise<void> {
    const profile = cliProfile(this.settings.aiCli);
    const command = resolveCliBin(profile.bin);
    const env: NodeJS.ProcessEnv = {};
    for (const key of ALLOWED_ENV) {
      const value = process.env[key];
      if (value) {
        env[key] = value;
      }
    }
    env.PATH = pathWithCliBins(process.env);
    for (const key of profile.extraEnvKeys) {
      const value = process.env[key];
      if (value) {
        env[key] = value;
      }
    }

    const prompt = [
      `Add or improve unit tests for ${input.filePath}.`,
      'Write or update only *.test.ts or *.spec.ts files.',
      'Do not modify the source file under test.',
      'Keep the existing test runner and style of the repository.',
    ].join(' ');

    await runCommand({
      command,
      args: profile.args(prompt, input.workspace),
      cwd: input.workspace,
      env,
      timeoutMs: this.settings.aiTimeoutMs,
    });
  }
}
