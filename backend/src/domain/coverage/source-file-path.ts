const SOURCE_FILE = /\.(tsx?)$/;
const DECLARATION = /\.d\.ts$/;
const TEST_FILE = /\.(test|spec)\.tsx?$/;
const WORKTREE_COPY =
  /^jobs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/|$)/i;

export function isWorktreeCopy(filePath: string): boolean {
  return WORKTREE_COPY.test(filePath.replaceAll('\\', '/'));
}

export class SourceFilePath {
  private constructor(readonly value: string) {}

  static of(raw: string): SourceFilePath {
    const normalized = raw.replaceAll('\\', '/').replace(/^\.\//, '');
    if (
      !normalized ||
      normalized.startsWith('/') ||
      normalized.split('/').includes('..') ||
      isWorktreeCopy(normalized)
    ) {
      throw new Error('Invalid source file path');
    }
    if (!SOURCE_FILE.test(normalized) || DECLARATION.test(normalized)) {
      throw new Error('Path must be a TypeScript source file');
    }
    if (TEST_FILE.test(normalized)) {
      throw new Error('Test files cannot be improved');
    }
    return new SourceFilePath(normalized);
  }
}

export function isImprovingSourceFile(filePath: string): boolean {
  try {
    SourceFilePath.of(filePath);
    return true;
  } catch {
    return false;
  }
}
