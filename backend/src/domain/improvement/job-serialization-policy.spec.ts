import { JobSerializationPolicy } from './job-serialization-policy';

describe('JobSerializationPolicy', () => {
  it('allows a start when under the per-repo cap', () => {
    expect(new JobSerializationPolicy(1).canStart(0)).toBe(true);
    expect(new JobSerializationPolicy(2).canStart(1)).toBe(true);
  });

  it('blocks a start at the per-repo cap', () => {
    expect(new JobSerializationPolicy(1).canStart(1)).toBe(false);
    expect(new JobSerializationPolicy(2).canStart(2)).toBe(false);
  });
});
