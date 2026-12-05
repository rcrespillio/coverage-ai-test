import type { AppSettings } from '../config/app-settings';
import { resolveBaseBranch } from '../domain/settings/base-branch';
import type { SettingsRepository } from '../domain/settings/settings-repository';

export class ResolveBaseBranch {
  constructor(
    private readonly store: SettingsRepository,
    private readonly settings: AppSettings,
  ) {}

  forRepo(owner: string, name: string, detected: string): string {
    return resolveBaseBranch(
      this.store.getBaseBranch(owner, name),
      this.settings.defaultBranch,
      detected,
    );
  }

  current(owner: string, name: string): string {
    return this.forRepo(owner, name, 'main');
  }
}
