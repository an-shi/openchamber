import { z } from 'zod';
import { isFileMissingError } from '@/lib/api/files-errors';
import type { FilesAPI } from '@/lib/api/types';
import { normalizePath } from '@/lib/pathNormalization';

type ScanFiles = Pick<FilesAPI, 'searchContents' | 'listDirectory' | 'readFile' | 'statFile'>;

export type ProjectCommand = {
  folder: string;
  entry: string;
  command: string;
  kind: 'start' | 'test' | 'build' | 'other';
  packageScript?: boolean;
};

export type ProjectScan = {
  types: string[];
  commands: ProjectCommand[];
  partial: boolean;
  skippedWrappers?: string[];
};

export type ScanEvent = { file: string; skipped?: string };

const packageSchema = z.object({
  packageManager: z.string().optional(),
  scripts: z.record(z.string(), z.string()).optional(),
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
});
const frameworks = { '@angular/core': 'Angular', next: 'Next.js', nuxt: 'Nuxt', react: 'React', vue: 'Vue', svelte: 'Svelte', '@nestjs/core': 'NestJS' };

const javaMain = /\bstatic\s+void\s+main\s*\(/;
const goMain = /^func\s+main\s*\(/;
const pythonMain = /^\s*if\s+__name__\s*==\s*["']__main__["']/;
const entryPattern = [
  javaMain.source, '@SpringBootApplication', goMain.source, pythonMain.source,
  '"scripts"\\s*:', '<project\\b', '^\\s*(?:plugins\\b|apply\\s+plugin:)', '^module\\s+', '^\\s*\\[project(?:\\.scripts)?\\]',
].join('|');
const manifests = new Set(['package.json', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'go.mod', 'pyproject.toml']);
const maxFolders = 20;
export const maxCommands = 120;

export const isProjectPath = (path: string) => /^[\p{L}\p{N}_.@ /-]+$/u.test(path)
  && path.split('/').every((part) => part && !part.startsWith('.') && part.trim() === part);

export const commandKey = (item: ProjectCommand) => item.folder + '\n' + item.command;

export function systemRunner(item: ProjectCommand): ProjectCommand | undefined {
  const launcher = /^(?:\.{1,2}[/\\])+(mvnw(?:\.cmd)?|gradlew(?:\.bat)?) /.exec(item.command);
  if (!launcher) return;
  const tool = launcher[1].startsWith('mvnw') ? 'mvn' : 'gradle';
  return { ...item, command: tool + ' ' + item.command.slice(launcher[0].length) };
}

export function pythonModule(item: ProjectCommand): ProjectCommand | undefined {
  if (!item.packageScript) return;
  const match = /^(python3?) ((?:[a-zA-Z_]\w*\/)+[a-zA-Z_]\w*)\.py$/.exec(item.command);
  if (!match) return;
  return { ...item, command: match[1] + ' -m ' + match[2].replaceAll('/', '.') };
}

export function findProjectCommand(scan: ProjectScan, saved: ProjectCommand) {
  for (const item of scan.commands) {
    if (item.folder !== saved.folder || item.entry !== saved.entry) continue;
    if (item.command === saved.command) return item;
    const alternative = systemRunner(item) ?? pythonModule(item);
    if (alternative?.command === saved.command) return alternative;
  }
}

function scriptKind(name: string): ProjectCommand['kind'] {
  if (/^(start|dev|develop|serve|preview|watch|run)($|[:_-])/i.test(name)) return 'start';
  if (/^(test|spec|e2e|unit)($|[:_-])/i.test(name)) return 'test';
  if (/^(build|bundle|compile|package|pack|dist)($|[:_-])/i.test(name)) return 'build';
  return 'other';
}

function packageManager(names: Set<string>, declared: string | undefined, inherited: string) {
  return /^(npm|pnpm|yarn|bun)@/.exec(declared ?? '')?.[1]
    ?? (names.has('bun.lock') || names.has('bun.lockb') ? 'bun'
      : names.has('pnpm-lock.yaml') ? 'pnpm'
      : names.has('yarn.lock') ? 'yarn'
      : names.has('package-lock.json') ? 'npm' : inherited);
}

export const commandDirectory = (root: string, folder: string) => folder ? root.replace(/\/$/, '') + '/' + folder : root;

function pythonScripts(manifest: string) {
  const scripts = [];
  let inScripts = false;
  for (const line of manifest.split(/\r?\n/)) {
    if (line.trimStart().startsWith('[')) {
      inScripts = /^\s*\[project\.scripts\]\s*(?:#.*)?$/.test(line);
    } else if (inScripts) {
      const match = /^\s*["']?([\w.-]+)["']?\s*=\s*["']([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*):([A-Za-z_]\w*)["']\s*(?:#.*)?$/.exec(line);
      if (match) scripts.push({ name: match[1], module: match[2], callable: match[3] });
    }
  }
  return scripts;
}

async function findModules(files: ScanFiles, root: string, signal: AbortSignal) {
  const folders = new Set(['']);
  const entries = new Set<string>();
  const springEntries = new Set<string>();
  const search = await files.searchContents?.({ directory: root, query: entryPattern, regex: true, respectGitignore: true, limit: 500, signal })
    .catch(() => null);
  signal.throwIfAborted();
  if (search?.status === 'ok') {
    for (const match of search.matches) {
      const path = match.relativePath.replace(/\\/g, '/');
      if (!isProjectPath(path)) continue;
      if (/(^|\/)(node_modules|vendor|dist|target|build|venv|__pycache__|src\/test)\//.test(path)) continue;
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (manifests.has(name)) {
        folders.add(path.slice(0, Math.max(0, path.lastIndexOf('/'))));
      } else if (name.endsWith('.java')) {
        if (/^\s*(?:\/\/|\/\*|\*)/.test(match.text)) continue;
        if (match.text.includes('@SpringBootApplication')) springEntries.add(path);
        if (javaMain.test(match.text)) entries.add(path);
      } else if (name.endsWith('.go') && !name.endsWith('_test.go') && goMain.test(match.text)) {
        entries.add(path);
      } else if (name.endsWith('.py') && pythonMain.test(match.text)) {
        entries.add(path);
      }
    }
  }
  const roots = [...folders].sort((a, b) => a.length - b.length);
  const partial = search?.status !== 'ok' || Boolean(search.stopped) || roots.length > maxFolders;
  return { roots, entries, springEntries, partial };
}

export async function discoverProject(files: ScanFiles, directory: string, signal: AbortSignal, report?: (event: ScanEvent) => void): Promise<ProjectScan> {
  const root = normalizePath(directory);
  if (!root) throw new Error('Missing project directory');
  signal.throwIfAborted();
  const windows = /^(?:[A-Z]:|\/\/)/i.test(root);
  const python = windows ? 'python' : 'python3';
  const types = new Set<string>();
  const commands: ProjectCommand[] = [];
  const modules = await findModules(files, root, signal);
  const deepestFirst = [...modules.roots].reverse();
  let partial = modules.partial;
  let manager = 'npm';
  const mavenScript = windows ? 'mvnw.cmd' : 'mvnw';
  const gradleScript = windows ? 'gradlew.bat' : 'gradlew';
  const wrappers: { script: string; folder: string; ready: boolean }[] = [];
  const skippedWrappers: string[] = [];
  for (const folder of modules.roots.slice(0, maxFolders)) {
    signal.throwIfAborted();
    const cwd = commandDirectory(root, folder);
    let listing;
    try {
      listing = await files.listDirectory(cwd, { respectGitignore: true });
    } catch (error) {
      if (!folder) throw error;
      partial = true;
      continue;
    }
    signal.throwIfAborted();
    const names = new Set(listing.entries.filter((e) => !e.isDirectory).map((e) => e.name));
    if (!folder) manager = packageManager(names, undefined, manager);
    const relative = (name: string) => folder ? folder + '/' + name : name;
    const add = (kind: ProjectCommand['kind'], entry: string, command: string) => {
      if (commands.some((item) => item.folder === folder && item.command === command)) return;
      if (commands.length === maxCommands) { partial = true; return; }
      const item: ProjectCommand = { folder, entry, command, kind };
      commands.push(item);
      return item;
    };
    const read = async (name: string) => {
      signal.throwIfAborted();
      const path = commandDirectory(cwd, name);
      if (!files.readFile) throw new Error('File reading unavailable');
      const stat = await files.statFile?.(path, { directory: root, fresh: true });
      if (stat && (!stat.isFile || stat.size > 256 * 1024)) throw new Error('Invalid project manifest');
      signal.throwIfAborted();
      const { content } = await files.readFile(path, { directory: root, fresh: true });
      signal.throwIfAborted();
      report?.({ file: relative(name) });
      return content;
    };
    for (const script of [mavenScript, gradleScript]) {
      if (!names.has(script)) continue;
      const maven = script === mavenScript;
      const base = maven ? '.mvn/wrapper/maven-wrapper' : 'gradle/wrapper/gradle-wrapper';
      let required = base + '.properties';
      const verify = async () => {
        const properties = await read(required);
        if (!/^[ \t]*distributionUrl[ \t]*[=:][ \t]*[^\s#!]/m.test(properties)) return false;
        required = script;
        const launcher = await read(script);
        if (!launcher.trim()) return false;
        if (maven && (!launcher.includes('MavenWrapperMain') || /DownloadFile|Invoke-WebRequest|wget|curl/i.test(launcher))) return true;
        required = base + '.jar';
        const jar = await files.statFile?.(commandDirectory(cwd, required), { directory: root, fresh: true });
        return jar?.isFile && jar.size > 0;
      };
      const usable = await verify().catch((error) => {
        if (!isFileMissingError(error)) {
          partial = true;
          wrappers.unshift({ script, folder, ready: false });
        }
        return false;
      });
      signal.throwIfAborted();
      if (usable) wrappers.unshift({ script, folder, ready: true });
      else {
        skippedWrappers.push(relative(required));
        report?.({ file: relative(script), skipped: relative(required) });
      }
    }
    const localEntries = [...modules.entries].filter((path) =>
      deepestFirst.find((base) => !base || path.startsWith(base + '/')) === folder
    ).map((path) => folder ? path.slice(folder.length + 1) : path);

    if (names.has('package.json')) {
      types.add('Node.js');
      try {
        const pkg = packageSchema.parse(JSON.parse(await read('package.json')));
        for (const [name, type] of Object.entries(frameworks)) {
          if (pkg.dependencies?.[name] || pkg.devDependencies?.[name]) types.add(type);
        }
        const runner = packageManager(names, pkg.packageManager, manager);
        if (!folder) manager = runner;
        for (const [name, value] of Object.entries(pkg.scripts ?? {})) {
          if (!/^[\w][\w:.-]{0,79}$/.test(name) || !value.trim()) continue;
          if (/(^|[:._-])(?:pre|post)?(?:install|uninstall|publish|deploy|release|prepare|version|clean)($|[:._-])/i.test(name)) continue;
          if (/^(?:pre|post)/.test(name) && Object.hasOwn(pkg.scripts ?? {}, name.replace(/^(?:pre|post)/, ''))) continue;
          add(scriptKind(name), name, `${runner} run ${name}`);
        }
      } catch { partial = true; }
    }
    if (!names.has('package.json') || !commands.some((c) => c.folder === folder && c.kind === 'start')) {
      for (const name of ['server.js', 'index.js', 'main.js', 'index.mjs']) {
        if (names.has(name)) { types.add('Node.js'); add('start', name, 'node ' + name); }
      }
    }

    const maven = names.has('pom.xml');
    const gradle = names.has('build.gradle') || names.has('build.gradle.kts');
    const javaEntries = localEntries.filter((path) => path.endsWith('.java'));
    const wrapper = maven ? mavenScript : gradle ? gradleScript : undefined;
    const nearest = wrappers.find((item) => item.script === wrapper
      && (!item.folder || item.folder === folder || folder.startsWith(item.folder + '/')));
    if ((wrapper || javaEntries.length) && nearest?.ready !== false) {
      const base = nearest?.folder;
      const runner = base === undefined ? (maven ? 'mvn' : 'gradle')
        : base === folder ? (windows ? '.\\' : './') + wrapper
        : (windows ? '..\\' : '../').repeat(folder.slice(base ? base.length + 1 : 0).split('/').length) + wrapper;
      const buildFile = maven ? 'pom.xml' : names.has('build.gradle.kts') ? 'build.gradle.kts' : 'build.gradle';
      types.add('Java');
      if (maven || gradle) types.add(maven ? 'Maven' : 'Gradle');
      const config = maven || gradle ? await read(buildFile).catch(() => { partial = true; return ''; }) : '';
      const isSpringEntry = (path: string) => modules.springEntries.has(folder ? folder + '/' + path : path);
      const spring = /spring-boot|org\.springframework\.boot/.test(config.replace(/<!--[\s\S]*?-->/g, '')) || javaEntries.some(isSpringEntry);
      if (spring) types.add('Spring Boot');
      for (const path of javaEntries) {
        const entry = path.split('/').pop() ?? path;
        const main = path.replace(/^src\/main\/java\//, '').replace(/\.java$/, '').replaceAll('/', '.');
        if (!/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(main)) continue;
        const boot = isSpringEntry(path) || (spring && javaEntries.length === 1);
        if (maven) add('start', entry, boot
          ? `${runner} spring-boot:run "-Dspring-boot.run.main-class=${main}"`
          : `${runner} compile exec:java "-Dexec.mainClass=${main}"`);
        else if (!gradle) add('start', entry, 'java ' + path);
      }
      if (maven || gradle) {
        if (gradle && !maven && (spring || /\bapplication\b/.test(config))) {
          add('start', buildFile, runner + (spring ? ' bootRun' : ' run'));
        }
        if (maven && spring && !javaEntries.length && !/<packaging>\s*pom\s*<\/packaging>/.test(config)) add('start', buildFile, runner + ' spring-boot:run');
        add('test', buildFile, runner + ' test');
        add('build', buildFile, runner + (maven ? ' package' : ' build'));
      }
    }

    const scripts = new Set(localEntries.filter((path) => path.endsWith('.py')));
    for (const name of ['main.py', 'app.py', 'manage.py', '__main__.py']) if (names.has(name)) scripts.add(name);
    if (scripts.size || names.has('pyproject.toml') || names.has('requirements.txt') || names.has('setup.py')) {
      types.add('Python');
      if (names.has('pyproject.toml')) {
        const manifest = await read('pyproject.toml').catch(() => { partial = true; return ''; });
        for (const { name, module, callable } of pythonScripts(manifest)) {
          add('start', name, `${python} -c "from ${module} import ${callable}; raise SystemExit(${callable}())"`);
        }
      }
      const packages = new Map<string, boolean>();
      for (const path of scripts) {
        if (/^[\w][\w./-]*$/.test(path) && !/(^|\/)(test_|setup\.py|tests\/)/.test(path)) {
          const item = add('start', path, python + ' ' + path + (path === 'manage.py' ? ' runserver' : ''));
          if (!item || !path.includes('/') || !files.statFile) continue;
          let parent = cwd;
          for (const segment of path.split('/').slice(0, -1)) {
            parent = commandDirectory(parent, segment);
            if (!packages.has(parent)) {
              const init = await files.statFile(parent + '/__init__.py', { directory: root, fresh: true }).catch(() => null);
              signal.throwIfAborted();
              packages.set(parent, !!init?.isFile);
            }
            item.packageScript = packages.get(parent);
            if (!item.packageScript) break;
          }
        }
      }
      if (names.has('pyproject.toml') || names.has('setup.py')) add('build', 'Python', python + ' -m build');
      if (names.has('pytest.ini') || names.has('pyproject.toml') || listing.entries.some((e) => e.name === 'tests' || /^test_.*\.py$/.test(e.name))) {
        add('test', 'Python', python + ' -m pytest');
      }
    }

    const go = localEntries.filter((path) => path.endsWith('.go'));
    if (names.has('go.mod') || go.length || names.has('main.go')) {
      types.add('Go');
      if (!go.length && names.has('main.go')) go.push('main.go');
      for (const path of go) {
        if (!/^[\w][\w./-]*$/.test(path)) continue;
        const target = path.includes('/') ? './' + path.slice(0, path.lastIndexOf('/')) : '.';
        add('start', path, 'go run ' + (names.has('go.mod') ? target : path));
      }
      if (names.has('go.mod')) {
        add('test', 'go.mod', 'go test ./...');
        add('build', 'go.mod', 'go build ./...');
      }
    }
  }
  signal.throwIfAborted();
  return { types: [...types], commands, partial, skippedWrappers };
}
