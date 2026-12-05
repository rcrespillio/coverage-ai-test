import { Injectable } from '@nestjs/common';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { SourceFileCoverage } from '../../domain/coverage/source-file-coverage';
import { isWorktreeCopy } from '../../domain/coverage/source-file-path';
import { runCommand } from '../../shared/run-command';
import {
  BOOTSTRAP_VITEST_CONFIG,
  bootstrapVitestConfigSource,
  coverageCommand,
  importsNodeTest,
} from './coverage-command';
import type { CoverageRunner } from './coverage-runner';
import { parseCoverageSummary } from './coverage-summary-parser';
import { uncoveredSources } from './uncovered-sources';

const INSTALL_TIMEOUT_MS = 10 * 60 * 1000;
const COVERAGE_TIMEOUT_MS = 10 * 60 * 1000;

@Injectable()
export class PackageCoverageRunner implements CoverageRunner {
  async run(directory: string): Promise<SourceFileCoverage[]> {
    const runner = coverageCommand(readDependencies(directory));
    if (runner.bootstrap === 'tools') {
      return runWithPrivateVitest(directory, runner.args);
    }

    await runCommand({
      command: 'npm',
      args: ['install'],
      cwd: directory,
      timeoutMs: INSTALL_TIMEOUT_MS,
    });
    await runCommand({
      command: 'npx',
      args: runner.args,
      cwd: directory,
      timeoutMs: COVERAGE_TIMEOUT_MS,
    });
    const parsed = readSummary(directory);
    if (!parsed) {
      throw new Error(
        `Coverage summary not found at ${join(directory, 'coverage', 'coverage-summary.json')}. The repository must emit Istanbul json-summary.`,
      );
    }
    return parsed;
  }
}

function readSummary(directory: string): SourceFileCoverage[] | null {
  const summaryPath = join(directory, 'coverage', 'coverage-summary.json');
  if (!existsSync(summaryPath)) {
    return null;
  }
  const files = parseCoverageSummary(
    JSON.parse(readFileSync(summaryPath, 'utf8')) as unknown,
    directory,
  );
  return files.length > 0 ? files : null;
}

function readDependencies(
  directory: string,
): Record<string, string | undefined> {
  const pkg = JSON.parse(
    readFileSync(join(directory, 'package.json'), 'utf8'),
  ) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  return { ...pkg.dependencies, ...pkg.devDependencies };
}

async function installProjectDependencies(directory: string): Promise<void> {
  if (existsSync(join(directory, 'node_modules', '.package-lock.json'))) {
    return;
  }
  const args = existsSync(join(directory, 'package-lock.json'))
    ? ['ci', '--ignore-scripts']
    : ['install', '--ignore-scripts'];
  await runCommand({
    command: 'npm',
    args,
    cwd: directory,
    timeoutMs: INSTALL_TIMEOUT_MS,
  });
}

const TOOL_PACKAGES = ['vitest', '@vitest'] as const;
const SKIP_WALK = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'coverage',
  'mobile',
  'jobs',
]);

async function runWithPrivateVitest(
  directory: string,
  args: string[],
): Promise<SourceFileCoverage[]> {
  const toolsDir = join(process.cwd(), 'data', 'coverage-tools');
  const vitestBin = join(toolsDir, 'node_modules', 'vitest', 'vitest.mjs');
  if (!existsSync(vitestBin)) {
    mkdirSync(toolsDir, { recursive: true });
    // A package.json keeps npm from installing into the backend itself.
    writeFileSync(
      join(toolsDir, 'package.json'),
      JSON.stringify({ name: 'coverage-tools', private: true }),
    );
    await runCommand({
      command: 'npm',
      args: [
        'install',
        'vitest@3',
        '@vitest/coverage-v8@3',
        '--no-package-lock',
      ],
      cwd: toolsDir,
      timeoutMs: INSTALL_TIMEOUT_MS,
    });
  }

  await installProjectDependencies(directory);
  rmSync(join(directory, 'coverage', 'coverage-summary.json'), { force: true });
  const nodeModules = join(directory, 'node_modules');
  mkdirSync(nodeModules, { recursive: true });
  const links: string[] = [];
  const configPath = join(directory, BOOTSTRAP_VITEST_CONFIG);
  try {
    for (const name of TOOL_PACKAGES) {
      const dest = join(nodeModules, name);
      rmSync(dest, { recursive: true, force: true });
      symlinkSync(join(toolsDir, 'node_modules', name), dest, 'dir');
      links.push(dest);
    }
    writeFileSync(configPath, bootstrapVitestConfigSource());
    const excludes = nodeTestFiles(directory).map(
      (file) => `--exclude=${file}`,
    );
    try {
      await runCommand({
        command: process.execPath,
        args: [vitestBin, ...args, ...excludes],
        cwd: directory,
        timeoutMs: COVERAGE_TIMEOUT_MS,
      });
    } catch (error) {
      if (!readSummary(directory)) {
        throw error;
      }
    }
  } finally {
    rmSync(configPath, { force: true });
    for (const link of links) {
      rmSync(link, { recursive: true, force: true });
    }
  }

  const measured = readSummary(directory);
  if (!measured) {
    throw new Error(
      `Coverage summary not found at ${join(directory, 'coverage', 'coverage-summary.json')}.`,
    );
  }
  return mergeCoverage(measured, uncoveredSources(directory));
}

function mergeCoverage(
  measured: SourceFileCoverage[],
  baseline: SourceFileCoverage[],
): SourceFileCoverage[] {
  const byPath = new Map<string, SourceFileCoverage>();
  for (const file of baseline) {
    byPath.set(file.filePath, file);
  }
  for (const file of measured) {
    byPath.set(file.filePath, file);
  }
  return [...byPath.values()].sort((left, right) =>
    left.filePath.localeCompare(right.filePath),
  );
}

function nodeTestFiles(directory: string): string[] {
  const files: string[] = [];
  collectNodeTests(directory, directory, files);
  return files;
}

function collectNodeTests(
  root: string,
  current: string,
  files: string[],
): void {
  for (const entry of readdirSync(current)) {
    if (SKIP_WALK.has(entry)) {
      continue;
    }
    const full = join(current, entry);
    if (statSync(full).isDirectory()) {
      const relativeDir = relative(root, full).replaceAll('\\', '/');
      if (!isWorktreeCopy(relativeDir)) {
        collectNodeTests(root, full, files);
      }
      continue;
    }
    if (!/\.(test|spec)\.tsx?$/.test(entry)) {
      continue;
    }
    if (importsNodeTest(readFileSync(full, 'utf8'))) {
      files.push(relative(root, full).replaceAll('\\', '/'));
    }
  }
}
