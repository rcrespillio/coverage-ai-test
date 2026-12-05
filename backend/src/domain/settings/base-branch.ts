export function parseBaseBranch(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Branch name is required');
  }
  const branch = value.trim();
  if (
    branch.includes('..') ||
    branch.startsWith('-') ||
    branch.startsWith('/') ||
    !/^[A-Za-z0-9._/\-]+$/.test(branch)
  ) {
    throw new Error('Branch name is invalid');
  }
  return branch;
}

export function resolveBaseBranch(
  stored: string | null,
  fallback: string | null,
  detected: string,
): string {
  return stored ?? fallback ?? detected;
}
