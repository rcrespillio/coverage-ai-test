import { parseCoverageThreshold } from '../domain/settings/coverage-threshold';
import type { SettingsRepository } from '../domain/settings/settings-repository';

export class UpdateCoverageThreshold {
  constructor(private readonly settings: SettingsRepository) {}

  execute(value: unknown): number {
    const threshold = parseCoverageThreshold(value);
    this.settings.saveCoverageThreshold(threshold);
    return threshold;
  }
}
