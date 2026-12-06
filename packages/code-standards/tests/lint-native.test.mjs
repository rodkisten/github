import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(
  new URL('../bin/rod-standards.mjs', import.meta.url),
);

function fixture(t, rules) {
  const cwd = mkdtempSync(join(tmpdir(), 'rod-lint-'));

  t.after(() => rmSync(cwd, {
    recursive: true,
    force: true,
  }));

  writeFileSync(
    join(cwd, '.oxlintrc.json'),
    JSON.stringify({ rules }),
  );

  writeFileSync(
    join(cwd, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: 'ES2022',
      },
    }),
  );

  return {
    cwd,
    write(name, source) {
      writeFileSync(join(cwd, name), source);
    },
    run(...args) {
      return spawnSync(
        process.execPath,
        [cli, 'lint', ...args],
        { cwd, encoding: 'utf8' },
      );
    },
  };
}

test('type-aware works outside the package directory', t => {
  const f = fixture(t, {
    'typescript/no-floating-promises': 'error',
  });

  f.write('test.ts', 'async function save() {}\nsave();\n');

  const result = f.run('--type-aware', '--json');

  assert.equal(result.status, 1, result.stderr);

  const report = JSON.parse(result.stdout);

  assert.ok(report.diagnostics.some(
    d => d.code.includes('no-floating-promises'),
  ));
});

test('safe autofix reports remaining violations', t => {
  const f = fixture(t, { eqeqeq: 'error' });

  f.write('test.js', 'console.log("a" == "b");\n');

  const result = f.run('--fix', '--json');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).summary.introduced, 0);

  assert.match(
    readFileSync(join(f.cwd, 'test.js'), 'utf8'),
    /===/,
  );
});

test('autofix cannot create or update baseline', t => {
  const f = fixture(t, { eqeqeq: 'error' });

  for (const mode of ['--write-baseline', '--update-baseline']) {
    assert.notEqual(f.run('--fix', mode).status, 0);
  }

  assert.equal(
    existsSync(join(f.cwd, '.oxlint-baseline.json')),
    false,
  );
});

test('conflicting fix modes are rejected', t => {
  const f = fixture(t, {});

  assert.notEqual(
    f.run('--fix', '--fix-dangerously').status,
    0,
  );
});
