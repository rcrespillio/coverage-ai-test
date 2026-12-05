import { ImprovementJob } from './improvement-job';

describe('ImprovementJob', () => {
  const job = ImprovementJob.queued(
    'job-1',
    'acme',
    'widget',
    'src/widget.ts',
    'main',
  );

  it('starts queued', () => {
    expect(job.status).toBe('queued');
    expect(job.isInProgress()).toBe(false);
  });

  it('moves through preparing, generating and opening a pull request', () => {
    expect(job.markPreparing().status).toBe('preparing');
    expect(job.markGenerating().step).toBe('ai');
    expect(job.markOpeningPr().isInProgress()).toBe(true);
  });

  it('completes with a pull request url', () => {
    const completed = job.complete('https://github.com/acme/widget/pull/1');
    expect(completed.status).toBe('completed');
    expect(completed.pullRequestUrl).toBe(
      'https://github.com/acme/widget/pull/1',
    );
  });

  it('fails with an error message', () => {
    const failed = job.fail('cli missing');
    expect(failed.status).toBe('failed');
    expect(failed.error).toBe('cli missing');
  });

  it('can dismiss failed and completed jobs only', () => {
    expect(job.canDismiss()).toBe(false);
    expect(job.fail('nope').canDismiss()).toBe(true);
    expect(
      job.complete('https://github.com/acme/widget/pull/1').canDismiss(),
    ).toBe(true);
    expect(job.markPreparing().canDismiss()).toBe(false);
  });
});
