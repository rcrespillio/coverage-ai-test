import { generationHold } from './generation-hold';

const scan = new Date('2026-12-05T02:00:00.000Z');
const beforeScan = new Date('2026-12-05T01:00:00.000Z');
const afterScan = new Date('2026-12-05T03:00:00.000Z');

describe('generationHold', () => {
  it('blocks an open pull request until it is no longer open', () => {
    expect(
      generationHold(scan, [{ state: 'open', updatedAt: beforeScan }]),
    ).toBe('open');
    expect(
      generationHold(scan, [{ state: null, updatedAt: beforeScan }]),
    ).toBe('open');
  });

  it('marks a merged pull request outdated until a newer scan', () => {
    expect(
      generationHold(scan, [{ state: 'merged', updatedAt: afterScan }]),
    ).toBe('outdated');
    expect(
      generationHold(scan, [{ state: 'merged', updatedAt: beforeScan }]),
    ).toBeNull();
  });

  it('lets a closed pull request be requested again', () => {
    expect(
      generationHold(scan, [{ state: 'closed', updatedAt: afterScan }]),
    ).toBeNull();
  });

  it('prefers an open pull request over an outdated merge', () => {
    expect(
      generationHold(scan, [
        { state: 'merged', updatedAt: afterScan },
        { state: 'open', updatedAt: beforeScan },
      ]),
    ).toBe('open');
  });
});