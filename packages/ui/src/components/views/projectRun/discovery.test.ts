import { expect, test } from 'bun:test';
import type { FilesAPI } from '@/lib/api/types';
import { commandDirectory, discoverProject, findProjectCommand } from './discovery';

const root = 'C:/work/demo project';
const signal = new AbortController().signal;

function workspace(contents: Record<string, string>): Pick<FilesAPI, 'searchContents' | 'listDirectory' | 'readFile' | 'statFile'> {
  const relative = (path: string) => path.slice(root.length + 1);
  return {
    async searchContents({ directory, query }) {
      const pattern = new RegExp(query);
      const matches = Object.entries(contents).flatMap(([relativePath, content]) =>
        content.split('\n').flatMap((text, line) => pattern.test(text) ? [{
          path: directory + '/' + relativePath, relativePath, text, line, column: 0, ranges: [], cutStart: false,
        }] : [])
      );
      return { status: 'ok', stopped: null, matches };
    },
    async listDirectory(directory) {
      const entries = Object.keys(contents).filter((path) => path.slice(0, Math.max(0, path.lastIndexOf('/'))) === relative(directory));
      return { directory, entries: entries.map((path) => ({
        name: path.slice(path.lastIndexOf('/') + 1), path: root + '/' + path, isDirectory: false,
      })) };
    },
    async readFile(path) {
      return { path, content: contents[relative(path)] };
    },
    async statFile(path) {
      const content = contents[relative(path)];
      if (content === undefined) throw new Error('File not found');
      return { path, isFile: true, size: content.length };
    },
  };
}

test('Maven modules launch their own main class with the workspace wrapper and keep distinct test commands', async () => {
  const scan = await discoverProject(workspace({
    'mvnw.cmd': '@echo off',
    '.mvn/wrapper/maven-wrapper.properties': 'distributionUrl=https://example.org/apache-maven.zip',
    'pom.xml': '<project><packaging>pom</packaging></project>',
    'api/pom.xml': '<project\n  xmlns="http://maven.apache.org/POM/4.0.0">spring-boot</project>',
    'api/src/main/java/demo/WebApplication.java': '@SpringBootApplication\npublic static void main(String[] args) {}',
    'api/src/test/java/demo/Fixture.java': 'public static void main(String[] args) {}',
    'jobs/pom.xml': '<project></project>',
    'jobs/mvnw.cmd': '@echo off',
    'jobs/src/main/java/demo/Worker.java': 'public static void main(String[] args) {}',
  }), root, signal);
  expect(scan.types).toContain('Spring Boot');
  expect(scan.commands.filter((c) => c.kind === 'start').map((c) => [c.folder, c.command])).toEqual([
    ['api', '..\\mvnw.cmd spring-boot:run "-Dspring-boot.run.main-class=demo.WebApplication"'],
    ['jobs', '..\\mvnw.cmd compile exec:java "-Dexec.mainClass=demo.Worker"'],
  ]);
  expect(scan.commands.filter((c) => c.kind === 'test').map((c) => commandDirectory(root, c.folder)))
    .toEqual([root, root + '/api', root + '/jobs']);
  expect(scan.commands.some((c) => c.command === '.\\mvnw.cmd package')).toBe(true);
});

test('a stray Maven launcher cannot break Spring Boot, tests or packaging', async () => {
  const project = {
    'pom.xml': '<project>spring-boot</project>',
    'mvnw.cmd': '@echo off',
    'src/main/java/demo/Application.java': '@SpringBootApplication\npublic static void main(String[] args) {}',
  };
  for (const missing of [undefined, '', '#distributionUrl=old\nwrapperUrl=unused', 'distributionUrl=  ']) {
    const files = workspace(missing === undefined ? project : { ...project, '.mvn/wrapper/maven-wrapper.properties': missing });
    const steps: string[] = [];
    const scan = await discoverProject(files, root, signal, (event) => steps.push(event.skipped ?? event.file));
    expect(steps).toContain('.mvn/wrapper/maven-wrapper.properties');
    expect(steps).toContain('pom.xml');
    expect(scan.partial).toBe(false);
    expect(scan.commands.map(({ command }) => command)).toEqual([
      'mvn spring-boot:run "-Dspring-boot.run.main-class=demo.Application"', 'mvn test', 'mvn package',
    ]);
  }
});

test('a failed wrapper check leaves the module unresolved while other commands stay available', async () => {
  const files = workspace({ 'pom.xml': '<project/>', 'mvnw.cmd': '@echo off', 'main.py': '' });
  const scan = await discoverProject({
    ...files,
    statFile: async () => { throw new Error('connection interrupted'); },
  }, root, signal);
  expect(scan.partial).toBe(true);
  expect(scan.commands.map(({ command }) => command)).toEqual(['python main.py']);
});

test('a Gradle wrapper needs both its jar and a distribution, Maven script wrappers do not need a jar', async () => {
  const files = workspace({
    'gradlew.bat': '@echo off',
    'gradle/wrapper/gradle-wrapper.properties': 'distributionUrl=https\\://example.org/gradle.zip',
    'build.gradle': "plugins { id 'application' }",
    'api/pom.xml': '<project></project>',
    'api/mvnw.cmd': '@echo off',
    'api/.mvn/wrapper/maven-wrapper.properties': 'distributionUrl=https://example.org/maven.zip',
  });
  const scan = await discoverProject(files, root, signal);
  expect(scan.commands.map(({ command }) => command)).toEqual([
    'gradle run', 'gradle test', 'gradle build', '.\\mvnw.cmd test', '.\\mvnw.cmd package',
  ]);
});

test('a mixed workspace uses the declared package manager and discovers Python and Go launchers', async () => {
  const scan = await discoverProject(workspace({
    'package.json': JSON.stringify({ packageManager: 'pnpm@9', scripts: { build: 'compiler', 'dev & other': 'bad', postinstall: 'bad' } }),
    'web/package.json': JSON.stringify({ dependencies: { '@angular/core': '1' }, scripts: { 'dev:web': 'server', test: 'runner', release: 'bad' } }),
    'cli/go.mod': 'module demo',
    'cli/cmd/tools/main.go': 'func main() {}',
    'cli/cmd/tools/main_test.go': 'func main() {}',
    'py/pyproject.toml': '[project]\nname = "worker"',
    'py/server.py': 'if __name__ == "__main__": pass',
    'py/tests/test_cli.py': 'if __name__ == "__main__": pass',
    '../other/package.json': '{"scripts":{"start":"other"}}',
    'node_modules/lib/main.py': 'if __name__ == "__main__": pass',
  }), root, signal);
  expect(scan.partial).toBe(false);
  expect(scan.types).toContain('Angular');
  expect(scan.commands.map((c) => c.command).sort()).toEqual([
    'pnpm run build', 'pnpm run dev:web', 'pnpm run test',
    'go run ./cmd/tools', 'go test ./...', 'go build ./...',
    'python server.py', 'python -m pytest', 'python -m build',
  ].sort());
});

test('a broken manifest or limited search preserves independent runnable modules and reports partial results', async () => {
  const files = workspace({
    'package.json': '{"scripts":',
    'app/build.gradle.kts': 'plugins { id("org.springframework.boot") }',
    'app/gradlew.bat': '@echo off',
    'app/gradle/wrapper/gradle-wrapper.properties': 'distributionUrl=https\\://example.org/gradle.zip',
    'app/gradle/wrapper/gradle-wrapper.jar': 'jar',
  });
  const scan = await discoverProject(files, root, signal);
  expect(scan.partial).toBe(true);
  expect(scan.commands.map((c) => c.command)).toEqual(['.\\gradlew.bat bootRun', '.\\gradlew.bat test', '.\\gradlew.bat build']);
  const onlyRoot = await discoverProject({ ...workspace({ 'main.py': '' }), searchContents: async () => ({ status: 'unavailable' }) }, root, signal);
  expect(onlyRoot.partial).toBe(true);
  expect(onlyRoot.commands[0].command).toBe('python main.py');
});

test('a Gradle task never promises to start the first of several main classes', async () => {
  const scan = await discoverProject(workspace({
    'build.gradle': "plugins { id 'application' }\napplication { mainClass = 'demo.Server' }",
    'src/main/java/demo/Admin.java': 'public static void main(String[] args) {}',
    'src/main/java/demo/Server.java': 'public static void main(String[] args) {}',
  }), root, signal);
  expect(scan.commands.filter((c) => c.kind === 'start')).toEqual([
    { kind: 'start', folder: '', entry: 'build.gradle', command: 'gradle run' },
  ]);
});

test('a repaired Python command cannot resolve an unrelated module outside the project', async () => {
  const files = { 'http/server.py': 'if __name__ == "__main__": pass' };
  const scan = await discoverProject(workspace({ ...files, 'http/__init__.py': '' }), root, signal);
  const saved = { ...scan.commands[0], command: 'python -m http.server' };
  expect(findProjectCommand(scan, saved)?.command).toBe(saved.command);
  const changed = await discoverProject(workspace(files), root, signal);
  expect(findProjectCommand(changed, saved)).toBeUndefined();
  expect(changed.commands[0].command).toBe('python http/server.py');
});

test('Python CLI entries use only the declared module and callable in the scripts section', async () => {
  const scan = await discoverProject(workspace({
    'tools/pyproject.toml': [
      '[project.scripts]', 'launch-demo = "cli:launch"', 'broken = "cli:main(); other()"',
      '[project.urls]', 'docs = "cli:docs"',
    ].join('\n'),
  }), root, signal);
  expect(scan.commands.filter((c) => c.kind === 'start')).toEqual([
    { kind: 'start', folder: 'tools', entry: 'launch-demo', command: 'python -c "from cli import launch; raise SystemExit(launch())"' },
  ]);
});

test('a denied root or cancelled scan never reports an empty success', async () => {
  const files = workspace({});
  await expect(discoverProject({ ...files, listDirectory: async () => { throw new Error('denied'); } }, root, signal)).rejects.toThrow('denied');
  const controller = new AbortController();
  controller.abort();
  await expect(discoverProject(files, root, controller.signal)).rejects.toThrow();
});
