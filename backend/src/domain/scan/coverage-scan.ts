export const SCAN_STATUSES = [
  'queued',
  'running',
  'completed',
  'failed',
] as const;

export type ScanStatus = (typeof SCAN_STATUSES)[number];

export function isScanStatus(value: string): value is ScanStatus {
  return (SCAN_STATUSES as readonly string[]).includes(value);
}

export class CoverageScan {
  constructor(
    readonly id: string,
    readonly owner: string,
    readonly name: string,
    readonly branch: string,
    readonly status: ScanStatus,
    readonly error: string | null,
    readonly createdAt: Date,
    readonly updatedAt: Date,
  ) {}

  static queued(
    id: string,
    owner: string,
    name: string,
    branch: string,
    now = new Date(),
  ): CoverageScan {
    return new CoverageScan(
      id,
      owner,
      name,
      branch,
      'queued',
      null,
      now,
      now,
    );
  }

  markRunning(): CoverageScan {
    return this.with({ status: 'running', error: null });
  }

  complete(): CoverageScan {
    return this.with({ status: 'completed', error: null });
  }

  fail(message: string): CoverageScan {
    return this.with({ status: 'failed', error: message });
  }

  isActive(): boolean {
    return this.status === 'queued' || this.status === 'running';
  }

  private with(
    overrides: Partial<Pick<CoverageScan, 'status' | 'error'>>,
  ): CoverageScan {
    return new CoverageScan(
      this.id,
      this.owner,
      this.name,
      this.branch,
      overrides.status ?? this.status,
      overrides.error === undefined ? this.error : overrides.error,
      this.createdAt,
      new Date(),
    );
  }
}
