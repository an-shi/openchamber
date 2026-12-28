import { getRelativeFilePath, isFilePathWithinDirectory } from '@/lib/path-utils';

const isHiddenRepository = (root: string, repository: string): boolean =>
  getRelativeFilePath(repository, root).split('/').some((segment) => segment.startsWith('.'));

export const chooseAutoNestedRepo = (
  root: string,
  repositories: readonly string[] | null | undefined,
): string | null => {
  if (!Array.isArray(repositories) || repositories.length === 0) return null;
  const visible = repositories.find((repository) => !isHiddenRepository(root, repository));
  return visible ?? null;
};

export const awaitsAutoNestedRepo = (answer: {
  root: string | null | undefined;
  rootIsGitRepo: boolean | null;
  nestedRepos: readonly string[] | string | null | undefined;
  nestedRepoSelection: string | null | undefined;
  excluded: ReadonlySet<string> | null | undefined;
}): boolean => {
  const { root, rootIsGitRepo, nestedRepos, nestedRepoSelection, excluded } = answer;
  if (!root || rootIsGitRepo !== false || nestedRepoSelection || !Array.isArray(nestedRepos)) return false;
  return chooseAutoNestedRepo(root, nestedRepos.filter((repository) => !excluded?.has(repository))) !== null;
};

export const findFileRepository = (file: string, repositories: readonly string[]): string | null => {
  let found: string | null = null;
  for (const repository of repositories) {
    if (!isFilePathWithinDirectory(file, repository)) continue;
    if (found === null || repository.length > found.length) found = repository;
  }
  return found;
};

export const discoversNestedRepos = (root: string, homeDirectory: string | null | undefined): boolean => {
  return !homeDirectory || getRelativeFilePath(root, homeDirectory) !== '.';
};

export const repositoryLabel = (repository: string, root: string): string => {
  const relative = getRelativeFilePath(repository, root);
  return relative === '.' ? root.split(/[\\/]/).filter(Boolean).pop() ?? root : relative;
};
