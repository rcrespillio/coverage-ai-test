export type TargetRepo = {
  owner: string;
  name: string;
};

export function repositoryKey(repo: TargetRepo): string {
  return `${repo.owner}/${repo.name}`;
}

export function parseTargetRepos(
  ownerEnv: string | undefined,
  repoEnv: string | undefined,
): TargetRepo[] {
  if (!repoEnv?.trim()) {
    return [];
  }

  const defaultOwner = ownerEnv?.trim() || undefined;
  const seen = new Set<string>();
  const repos: TargetRepo[] = [];

  for (const token of repoEnv.split(',')) {
    const value = token.trim();
    if (!value) {
      continue;
    }
    if (value.startsWith('http://') || value.startsWith('https://')) {
      throw new Error(
        'GITHUB_REPO must be names or owner/name, not a URL. Example: rodrigo-web,other-app',
      );
    }

    const repo = parseOne(value, defaultOwner);
    const key = repositoryKey(repo);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    repos.push(repo);
  }

  return repos;
}

function parseOne(value: string, defaultOwner: string | undefined): TargetRepo {
  if (value.includes('/')) {
    const parts = value.split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new Error(`Invalid repository "${value}". Use owner/name`);
    }
    return { owner: parts[0], name: parts[1] };
  }
  if (!defaultOwner) {
    throw new Error(
      'GITHUB_OWNER is required when GITHUB_REPO is a name without owner/',
    );
  }
  return { owner: defaultOwner, name: value };
}
