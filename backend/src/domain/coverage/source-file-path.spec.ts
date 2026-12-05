import { isImprovingSourceFile, SourceFilePath } from './source-file-path';

describe('SourceFilePath', () => {
  it('accepts a relative TypeScript file', () => {
    expect(SourceFilePath.of('src/widget.ts').value).toBe('src/widget.ts');
  });

  it('rejects traversal, tests and declarations', () => {
    expect(() => SourceFilePath.of('../secret.ts')).toThrow(
      'Invalid source file path',
    );
    expect(() => SourceFilePath.of('src/widget.test.ts')).toThrow(
      'Test files cannot be improved',
    );
    expect(() => SourceFilePath.of('src/widget.d.ts')).toThrow(
      'Path must be a TypeScript source file',
    );
  });

  it('identifies files that can be improved', () => {
    expect(isImprovingSourceFile('src/widget.tsx')).toBe(true);
    expect(isImprovingSourceFile('src/widget.spec.ts')).toBe(false);
  });

  it('rejects copies stored in a job worktree', () => {
    const copy =
      'jobs/13375950-40ed-4106-bfb1-faa21253f119/app/(estrellados)/g/[groupId]/page.tsx';
    expect(() => SourceFilePath.of(copy)).toThrow('Invalid source file path');
    expect(isImprovingSourceFile(copy)).toBe(false);
    expect(isImprovingSourceFile('app/(estrellados)/g/[groupId]/page.tsx')).toBe(
      true,
    );
  });
});
