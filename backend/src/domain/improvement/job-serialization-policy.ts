export class JobSerializationPolicy {
  constructor(private readonly maxInProgress = 1) {}

  canStart(inProgressCount: number): boolean {
    return inProgressCount < this.maxInProgress;
  }
}
