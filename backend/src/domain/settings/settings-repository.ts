export interface SettingsRepository {
  getCoverageThreshold(): number | null;
  saveCoverageThreshold(value: number): void;
  getBaseBranch(owner: string, name: string): string | null;
  saveBaseBranch(owner: string, name: string, branch: string): void;
}
